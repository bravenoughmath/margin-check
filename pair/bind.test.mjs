// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {compare} from './pair.mjs';
import {fillReport,resolveClaims} from './bind.mjs';
const read=f=>readFileSync(new URL(f,import.meta.url),'utf8');
const pair=compare(read('bulletin.csv'),read('appendix.csv'),{sameTable:true});
const {records}=JSON.parse(read('../evidence/manifest.json'));
const cell={r:1,c:2};
const claims=[{source:'bulletin',rule:'varied'},{source:'appendix',rule:'varied'},
  {source:'together',rule:'bridge'}];
const slot=claim=>({t:'Span',c:[['',['knolo'],Object.entries(claim)],[]]});
const report=tags=>({blocks:[{t:'Para',c:tags.map(slot)}]});
test('the synthetic report obtains each range from its own view',()=>{
  const source=report(claims);
  const {doc,rows}=fillReport(source,pair,records,cell);
  assert.deepEqual(source,report(claims));
  assert.deepEqual(doc.blocks[0].c.map(v=>v.c[1][0].c[0].c),['0–8','0–15','2']);
  assert.deepEqual(doc.blocks[0].c.map(v=>v.c[0][2][0][1]),rows.map(v=>v.receiptId));
  assert.equal(rows[0].receiptId,rows[1].receiptId);
  assert.notEqual(rows[0].receiptId,rows[2].receiptId);
});
test('refuse a valid rule for a different view before producing output',()=>{
  const v=report(claims);
  v.blocks[0].c[2].c[0][2][1][1]='varied';
  assert.throws(()=>fillReport(v,pair,records,cell),/wrong-rule/);
  assert.equal(v.blocks[0].c[0].c[1].length,0);
});
test('missing, repeated and prefilled cells cannot silently survive the template',()=>{
  for(const tags of [claims.slice(1),[claims[1],claims[1],claims[2]]])
    assert.throws(()=>fillReport(report(tags),pair,records,cell));
  const v=report(claims);
  v.blocks[0].c[1].c[1].push({t:'Str',c:'999'});
  assert.throws(()=>fillReport(v,pair,records,cell),/invalid-knolo-slot/);
  assert.throws(()=>resolveClaims(pair,records,{r:0,c:2},claims),/hidden-in-both/);
});
test('all 216 possible triples of six records, exactly one fits the ranges',()=>{
  let hits=0;
  for(const x of records)for(const y of records)for(const z of records) {
    const tags=claims.map(({source},i)=>({source,rule:[x,y,z][i].rule}));
    try{resolveClaims(pair,records,cell,tags);}
    catch(e){assert.match(e.message,/wrong-rule/);continue;}
    assert.deepEqual(tags,claims);
    hits++;
  }
  assert.equal(hits,1);
});
