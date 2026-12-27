// SPDX-License-Identifier: Apache-2.0
// Build from a hard-coded allowlist of six public cards. No table, chat,
// transcript or home directory is offered to the knowledge image builder.
import {execFileSync} from 'node:child_process';
import {mkdirSync,readFileSync,writeFileSync,copyFileSync,mkdtempSync,existsSync,realpathSync,rmSync,lstatSync} from 'node:fs';
import {dirname,join,resolve,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {withClient,scopedEnv} from './client.mjs';
import {ruleBook,diagnose,checkBinding} from '../src/rules.mjs';
import {examples} from '../src/examples.mjs';
import {mark} from '../src/core.mjs';
import {parseCSV} from '../src/csv.mjs';

const root=realpathSync(fileURLToPath(new URL('..',import.meta.url)));
const imageName='margin-check.v5', rules=Object.keys(ruleBook);
const mode=process.argv[2]??'verify';
assert.ok(['build','verify','rebuild','review'].includes(mode),'Expected build, verify, rebuild or review');
const temp=mkdtempSync(join(root,'.scratch-'));
const read=p=>readFileSync(p,'utf8');
const parse=p=>JSON.parse(read(p));
const save=(p,v)=>writeFileSync(p,JSON.stringify(v,null,2)+'\n',{flag:'wx'});
const sha=b=>createHash('sha256').update(b).digest('hex');
const box=join(root,'node_modules/@knolo/box/bin/knolo-box.mjs');
const cli=join(root,'node_modules/@knolo/cli/bin/knolo.mjs');
const site=join(root,'evidence');
const dest=mode==='build'||mode==='rebuild'?join(temp,'candidate'):site;
const image=join(dest,imageName);
const config=join(temp,'reader.json');
const raw=join(temp,'logs');
const text=key=>read(join(root,'cards',key+'.md')).replaceAll('\r\n','\n').trim();
const run=(bin,...args)=>execFileSync(process.execPath,[bin,...args],{
  cwd:temp,env:scopedEnv(temp),windowsHide:true,encoding:'utf8',timeout:30000
}).trim();
const runJSON=(...args)=>JSON.parse(run(...args));

function build() {
  const cards=join(temp,'cards'), output=join(temp,'output'), exported=join(temp,'export');
  mkdirSync(cards); mkdirSync(dest);
  for (const key of rules) {
    const name=key+'.md';
    assert.ok(lstatSync(join(root,'cards',name)).isFile());
    writeFileSync(join(cards,name),text(key)+'\n',{flag:'wx'});
  }
  const bc=join(temp,'builder.json');
  save(bc,{grokHome:temp,output,agents:['reviewer'],agentId:'reviewer',
    scopes:{files:{roots:[cards]},memory:{roots:[]},transcripts:{roots:[]},skills:{roots:[]}}});
  const status=runJSON(box,'build','--config',bc);
  assert.deepEqual(status.map(x=>x.id),['files']);
  assert.equal(status[0].pinMatches,true);
  assert.equal(status[0].stale,false);
  const report=runJSON(box,'export','--config',bc,'--out',exported,'--license','Apache-2.0');
  assert.equal(report.ok,true);
  assert.deepEqual(report.findings,[]); assert.deepEqual(report.overrides,[]);
  assert.equal(report.images.length,1);
  const {scope,sha256,stateRoot,chunks,bytes}=report.images[0];
  assert.equal(scope,'files'); assert.equal(chunks,rules.length);
  copyFileSync(join(exported,'files.v5'),image);
  copyFileSync(join(output,'policy.json'),join(dest,'policy.json'));
  save(join(dest,'pin.json'),{image:imageName,sha256,stateRoot,chunks,bytes,license:'Apache-2.0'});
}
function mount() {
  const pin=parse(join(dest,'pin.json'));
  const file=readFileSync(image);
  assert.equal(pin.image,imageName);
  assert.equal(pin.sha256,sha(file));
  assert.equal(pin.bytes,file.length);
  assert.equal(pin.chunks,rules.length);
  assert.equal(pin.license,'Apache-2.0');
  save(config,{agentId:'reviewer',auditDir:raw,mounts:[{
    id:'files',path:image,sha256:pin.sha256,stateRoot:pin.stateRoot,
    policyPath:join(dest,'policy.json'),agents:['reviewer'],principal:'box:reader'
  }]});
  return pin;
}
async function retrieve(tool,key,pin) {
  const query=ruleBook[key];
  const live=await tool('knolo_search',{query,imageIds:['files']});
  assert.equal(live.hits.length,1,'unique hit for '+key);
  const hit=live.hits[0];
  assert.equal(hit.match,'all');
  assert.equal(hit.stateRoot,pin.stateRoot);
  assert.equal(hit.imageId,'files');
  assert.match(hit.receiptId,/^qr_[a-f0-9]{24}$/);
  const got=await tool('knolo_get',{imageId:'files',objectId:hit.objectId,stateRoot:hit.stateRoot});
  const header=got.content.match(/^source: cards\/([a-z]+\.md)\nlocator: lines \d+-\d+\n\n/);
  assert.ok(header,'missing document header');
  const card=header[1];
  assert.equal(card,key+'.md');
  assert.equal(got.content.slice(header[0].length).trim(),text(key),'card text differs from the mounted entry');
  assert.equal(live.receipts[0].receiptId,hit.receiptId);
  return {rule:key,query,card,hitCount:live.hits.length,objectId:hit.objectId,receiptId:hit.receiptId};
}
function replay(hit,pin,building,dir=dest) {
  const key=hit.rule;
  const path=join(dir,key+'.receipt.json');
  if (building) {
    const report=runJSON(cli,'receipt','export',hit.receiptId,'--config',config,'--out',path,'--redact');
    assert.equal(report.ok,true);
  }
  const v=runJSON(cli,'receipt','verify',path,'--pack',image);
  const c=runJSON(cli,'receipt','cite',path,'--pack',image);
  assert.equal(v.ok,true);
  assert.equal(v.integrity,'record-and-replay');
  assert.equal(v.decision,'allow');
  assert.equal(v.redactedCaller,true);
  assert.equal(v.byteSha256,pin.sha256);
  assert.equal(v.stateRoot,pin.stateRoot);
  assert.equal(c.pack.byteSha256,pin.sha256);
  assert.equal(c.pack.stateRoot,pin.stateRoot);
  assert.equal(c.bundleSha256,'sha256-'+sha(readFileSync(path)));
  const bundle=parse(path), r=bundle.receipt;
  assert.equal(r.query,hit.query);
  assert.equal(r.receiptId,v.receiptId);
  assert.equal(r.imageId,'files');
  assert.deepEqual(r.queryResult.hits,[{objectId:hit.objectId,kind:'chunk'}]);
  assert.deepEqual(r.authorization.allowedHits,r.queryResult.hits);
  assert.deepEqual(r.returned.map(h=>h.objectId),[hit.objectId]);
  assert.equal(r.hitCount,1);assert.equal(r.match,'all');
  assert.deepEqual(r.queryResult.plan.textQuery.terms.map(x=>x.text),hit.query.split(' '));
  if(building)assert.equal(v.receiptId,hit.receiptId);
  const verification=join(dir,key+'.verify.json'),citation=join(dir,key+'.cite.json');
  if (building) {save(verification,v);save(citation,c);}
  else {assert.deepEqual(parse(verification),v);assert.deepEqual(parse(citation),c);}
  return {...hit,receiptId:v.receiptId};
}
function exercise(records) {
  const zeroPlusOne=structuredClone(examples[1]); zeroPlusOne.values[0][1]=1;
  const cases=[
    [examples[0],'bridge'],[examples[1],'zero'],[examples[2],'bridge'],
    [examples[3],'ceiling'],[zeroPlusOne,'narrow'],
    [mark(examples[0],[[0,2]],'x'),'varied'],[mark(examples[0],[[1,2]],'.'),'unmarked']
  ];
  let accepted=0, refused=0;
  for (const [t,rule] of cases) {
    const d=diagnose(t,t.k);
    for (const {r,c,rule:chosen} of d.decisions) {
      assert.equal(chosen,rule);
      for (const opt of records) {
        if (opt.rule===rule) {checkBinding(t,t.k,opt,[r,c]); ++accepted;}
        else {assert.throws(()=>checkBinding(t,t.k,opt,[r,c]),/wrong-rule/); ++refused;}
      }
    }
  }
  console.log('Local decisions bound:',accepted,' / mismatched, valid receipts rejected:',refused);
  return {accepted,refused};
}

async function main() {
  const building=mode==='build'||mode==='rebuild';
  if(mode==='build' && existsSync(join(site,'pin.json')))
    throw new Error('Evidence already exists. Use npm run verify or npm run rebuild. No files replaced.');
  if (building) build();
  const pin=mount();
  console.log('Image SHA-256',pin.sha256);
  console.log('State root',pin.stateRoot);
  await withClient(config,temp,async tool=>{
    const {mounts}=await tool('knolo_status');
    assert.equal(mounts.length,1);
    assert.equal(mounts[0].stateRoot,pin.stateRoot); assert.equal(mounts[0].status,'ready');
    const valid=await tool('knolo_verify',{imageIds:['files']});
    assert.equal(valid.results[0].stateRoot,pin.stateRoot);
    if (mode==='review') {
      const path=process.argv[3], k=Number(process.argv[4]??3);
      if(!path) throw new Error('Expected the path of a UTF-8 CSV');
      const meta=lstatSync(resolve(path));
      if(!meta.isFile()||meta.size>65536) throw new Error('Choose a regular CSV file up to 64 KiB');
      const bytes=readFileSync(resolve(path));
      const t=parseCSV(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
      const a=diagnose(t,k);
      const used=new Map();
      for (const d of a.decisions) {
        if (!used.has(d.rule)) {
          const fetched=await retrieve(tool,d.rule,pin);
          const reference=replay(fetched,pin,false);
          const current=replay(fetched,pin,true,temp);
          used.set(d.rule,{...current,referenceId:reference.receiptId});
        }
        checkBinding(t,k,used.get(d.rule),[d.r,d.c]);
      }
      console.log('Owner review:',a.outcome,'| positions:',a.results.length,'| below threshold:',a.failures.length);
      for (const [key,entry] of used) console.log('\n'+text(key)+'\nLive replay: '+entry.receiptId+'\nPortable reference: '+entry.referenceId);
      return;
    }
    const records=[];
    for (const key of rules) {
      const hit=await retrieve(tool,key,pin);
      const record=replay(hit,pin,building); records.push(record);
      console.log(record.card,record.receiptId,'allow; record-and-replay; citation checked');
    }
    const summary={records,...exercise(records)};
    if (building) save(join(dest,'manifest.json'),summary);
    else assert.deepEqual(summary,parse(join(dest,'manifest.json')));
  });
  if (mode==='build') {
    mkdirSync(site,{recursive:true});
    const names=['policy.json',imageName,'manifest.json',...rules.flatMap(k=>['receipt','verify','cite'].map(s=>k+'.'+s+'.json')),'pin.json'];
    for (const file of names) assert.ok(!existsSync(join(site,file)),file+' already exists');
    for (const file of names) writeFileSync(join(site,file),readFileSync(join(dest,file)),{flag:'wx'});
  } else if (mode==='rebuild') {
    const reference=parse(join(site,'pin.json'));
    console.log('Same bytes as distributed image:',reference.sha256===pin.sha256);
    assert.deepEqual(pin,reference,'New image differs from distributed pin');
    console.log('Rebuild compared the retrieved text of every card. Original evidence was preserved.');
  }
}
try {await main();}
finally {
  const path=realpathSync(temp);
  assert.ok(dirname(path)===root && /^\.scratch-[a-zA-Z0-9]{6}$/.test(basename(path)));
  rmSync(path,{recursive:true,maxRetries:3});
}
