// SPDX-License-Identifier: Apache-2.0
import {examples} from '../src/examples.mjs';
import {mark,suggest,checkResult} from '../src/core.mjs';
import {diagnose} from '../src/rules.mjs';
import {parseCSV,draftCSV} from '../src/csv.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const span=b=>b.low.value+'..'+b.high.value;
for(const ex of examples) {
  const {id,k,...supplied}=ex;
  const t=parseCSV(readFileSync(new URL('../samples/'+id+'.csv',import.meta.url),'utf8'));
  assert.deepEqual(t,supplied);
  const report=diagnose(t,k);
  console.log('\n'+id+' | '+report.outcome+' | threshold '+k);
  report.results.forEach((b,i)=>console.log('  '+t.rows[b.r]+' / '+t.cols[b.c]+': '+span(b)+' ('+report.decisions[i].rule+')'));
  const s=suggest(t,k);
  if (s.status!=='found') {console.log('  '+s.status);continue;}
  console.log('  additionally mask '+s.added.map(([i,j])=>t.rows[i]+' / '+t.cols[j]).join(', '));
  console.log('  new ranges:',s.after.results.map(span).join(', '));
  if(id==='bridge') {
    const proof=JSON.parse(readFileSync(new URL('../samples/bridge-proof.json',import.meta.url),'utf8'));
    const changed=mark(t,s.added,'x');
    assert.deepEqual(proof.subtraction,report.decisions[0].proof);
    assert.deepEqual(proof.added,s.added);
    assert.deepEqual(proof.margins,report.sums);
    assert.deepEqual(proof.before,report.results[0]);
    assert.deepEqual(proof.after,s.after.results[0]);
    checkResult(t,proof.before);
    checkResult(changed,proof.after);
    console.log('  public subtraction, endpoint tables and cuts checked');
    console.log(draftCSV(changed,k).trim());
  }
}
