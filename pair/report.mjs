// SPDX-License-Identifier: Apache-2.0
// Only two fixed synthetic CSVs are ever rendered. From the project root:
// node pair/report.mjs [--pandoc]   (the optional renderer needs Pandoc 3)
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {compare} from './pair.mjs';
import {fillReport,resolveClaims} from './bind.mjs';

const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const json=f=>JSON.parse(read('../evidence/'+f+'.json'));
const here=fileURLToPath(new URL('..',import.meta.url));
const args=process.argv.slice(2);
if(args.length>1 || (args.length && args[0]!=='--pandoc'))
  throw new Error('Expected no arguments or --pandoc. Only synthetic data may be printed.');
const result=compare(read('bulletin.csv'),read('appendix.csv'),{sameTable:true});
const d=result.views[0].draft;
const cell={r:d.rows.indexOf('East'),c:d.cols.indexOf('Wood')};

// Reuse the actual read-only MCP and CLI replay tests. This checks all six
// saved receipt/citation pairs and the manifest before we use the references.
execFileSync(process.execPath,['scripts/knolo.mjs','verify'],{
  cwd:here,windowsHide:true,timeout:120000,stdio:['ignore','pipe','inherit']
});
const {records}=json('manifest');
function pandoc(from,to,input) {
  return execFileSync('pandoc',['--from',from,'--to',to,'--wrap=none'],{
    cwd:here,windowsHide:true,encoding:'utf8',input,timeout:30000
  });
}
const claims=[{source:'bulletin',rule:'varied'},{source:'appendix',rule:'varied'},
  {source:'together',rule:'bridge'}];
let rows,article;
if(args.length) {
  const ast=JSON.parse(pandoc('markdown-raw_html-raw_tex','json',read('note.md')));
  const rendered=fillReport(ast,result,records,cell);
  rows=rendered.rows;
  article=pandoc('json','plain',JSON.stringify(rendered.doc));
} else {
  rows=resolveClaims(result,records,cell,claims);
  article=['East / Wood, synthetic counts',...rows.map(row=>
    row.source+'  '+row.lo+'..'+row.hi+'  ['+row.rule+']')].join('\n');
}
const proof=result.views[2].lookup[cell.r][cell.c].proof;
if(!proof)throw new Error('Expected a bridge in the synthetic example');
const pins=json('pin');
const refs=[...new Set(rows.map(r=>r.rule))].map(rule=>{
  const citation=json(rule+'.cite');
  const row=rows.find(r=>r.rule===rule);
  return rule+'  '+row.receiptId+'  '+citation.bundleSha256;
});
console.log([article.trim(),'',
  'Unprinted across the selected rows     '+proof.rowSum+' - '+proof.printedRows+' = '+(proof.rowSum-proof.printedRows),
  'Unprinted across the selected columns  '+proof.colSum+' - '+proof.printedCols+' = '+(proof.colSum-proof.printedCols),
  'East / Wood  '+(proof.rowSum-proof.printedRows)+' - '+(proof.colSum-proof.printedCols)+' = '+proof.value,
  '','Retrieval references · replayed locally','image  '+pins.sha256,'root   '+pins.stateRoot,...refs,
  'The receipts concern retrieval. The intervals and the prose require separate checks.'
].join('\n'));
