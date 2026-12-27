// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {audit,bounds,checkResult,mark,suggest,totals,validate} from '../src/core.mjs';
import {diagnose, ruleBook, checkBinding, bridgeProof} from '../src/rules.mjs';
import {examples} from '../src/examples.mjs';
import {parseCSV,sourceCSV,draftCSV} from '../src/csv.mjs';

// Completely independent oracle. Row-major assignment enumerates all nonnegative
// completions of the published data. It knows no paths, cuts or flow algorithm.
function enumerate(t,r,c) {
  const H=t.rows.length, W=t.cols.length;
  const rr=Array(H).fill(0), cc=Array(W).fill(0), blanks=[],values=new Set();
  for(let i=0;i<H;i++) for(let j=0;j<W;j++) if(t.mask[i][j]!=='.') {
    rr[i]+=t.values[i][j];cc[j]+=t.values[i][j];blanks.push([i,j]);
  }
  function visit(k,target) {
    if(k===blanks.length) {
      if(!rr.some(Boolean)&&!cc.some(Boolean)) values.add(target);
      return;
    }
    const [i,j]=blanks[k];
    const lastRow=!blanks.slice(k+1).some(([a])=>a===i);
    const lastCol=!blanks.slice(k+1).some(([,b])=>b===j);
    const max=Math.min(rr[i],cc[j]);
    const min=lastRow?rr[i]:lastCol?cc[j]:0;
    for(let x=min;x<=max;++x) {
      if((lastRow && rr[i]!==x)||(lastCol && cc[j]!==x)) continue;
      rr[i]-=x; cc[j]-=x;
      visit(k+1,i===r&&j===c?x:target);
      rr[i]+=x; cc[j]+=x;
    }
  }
  visit(0);
  return Array.from(values).sort((a,b)=>a-b);
}
function crossCheck(t,r,c) {
  const b=bounds(t,r,c);
  checkResult(t,b);
  assert.deepEqual(Array.from({length:b.possibilities},(_,i)=>b.low.value+i),enumerate(t,r,c));
}
function fromFlat(h,w,x,m) {
  const a=Array.from({length:h},(_,i)=>i),b=Array.from({length:w},(_,i)=>i);
  return {rows:a.map(i=>'R'+i),cols:b.map(i=>'C'+i),
    mask:a.map(i=>m.slice(w*i,w*(i+1))),values:a.map(i=>x.slice(w*i,w*(i+1)))};
}

test('all 2x2 inputs with counts 0..2, all targets, all secondary masks: 2592',()=>{
  let n=0;
  for(let a=0;a<81;a++) for(let target=0;target<4;target++) for(let bits=0;bits<16;bits++) {
    if (bits & (1<<target)) continue;
    const m=[0,1,2,3].map(j=>j===target?'p':bits&(1<<j)?'x':'.').join('');
    const x=[0,1,2,3].map(j=>Math.floor(a/3**j)%3);
    crossCheck(fromFlat(2,2,x,m),Math.floor(target/2),target%2);
    n++;
  }
  assert.equal(n,2592);
});
test('1000 seeded rectangular and square cases vs full enumeration',()=>{
  let seed=1729;
  const rng=limit=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return Math.floor(seed/4294967296*limit);};
  for(let i=0;i<1000;i++) {
    const h=i%2?3:2,w=3,target=rng(h*w);
    const data=Array.from({length:h*w},()=>rng(4));
    const mask=data.map((_,idx)=>idx===target?'p':rng(3)?'x':'.').join('');
    crossCheck(fromFlat(h,w,data,mask),Math.floor(target/w),target%w);
  }
});
test('bridge survives two hidden cells in every row/column',()=>{
  const t=examples[0],a=diagnose(t,3);
  assert.ok(t.mask.every(x=>x.replaceAll('.','').length>=2));
  assert.ok(t.cols.every((_,j)=>t.mask.filter(row=>row[j]!=='.').length>=2));
  assert.equal(a.decisions[0].rule,'bridge');
  assert.equal(a.results[0].low.value,2);
  assert.equal(a.results[0].high.value,2);
  const s=suggest(t,3);
  assert.deepEqual(s.added,[[0,2]]);
  assert.equal(s.after.results[0].low.value,0);
  assert.equal(s.after.results[0].high.value,8);
  assert.equal(a.sums.total,98);
});
test('a reader can reproduce the subtraction without any hidden values',()=>{
  const t=examples[0], a=diagnose(t,3);
  const pub={...t,values:t.values.map((row,i)=>row.map((v,j)=>t.mask[i][j]==='.'?v:NaN))};
  const proof=bridgeProof(pub,a.sums,1,2);
  assert.deepEqual(proof,{rows:[0,1],cols:[0,1],rowSum:48,colSum:54,printedRows:17,printedCols:25,value:2});
  assert.deepEqual(a.decisions[0].proof,proof);
  assert.equal(bridgeProof(mark(t,[[0,2]],'x'),a.sums,1,2),null);
  const one=fromFlat(2,3,[9,2,1,1,7,2],'....p.');
  const d=diagnose(one,3).decisions[0];
  assert.deepEqual(d.proof,{rows:[1],cols:[],rowSum:10,colSum:0,printedRows:3,printedCols:0,value:7});
  const z=diagnose(examples[1],3).decisions[0];
  assert.equal(z.proof,null);
});
test('a cycle with zeros can be fixed even with positive residual margins',()=>{
  const t=examples[1],a=diagnose(t,3);
  assert.equal(a.decisions[0].rule,'zero');
  assert.equal(a.results[0].possibilities,1);
  crossCheck(t,0,0);
  const s=suggest(t,3);
  assert.deepEqual([s.after.results[0].low.value,s.after.results[0].high.value],[2,5]);
  const u=structuredClone(t);
  u.values[0][1]=1;
  assert.equal(diagnose(u,3).decisions[0].rule,'narrow');
  assert.equal(diagnose(u,2).decisions[0].rule,'varied');
});
test('two targets require two extra masks and are checked separately',()=>{
  const t=examples[2],s=suggest(t,4);
  assert.equal(suggest(t,4,{maxAdded:1}).status,'none');
  assert.equal(suggest(t,4,{budget:2}).status,'limit');
  assert.deepEqual(s.added,[[0,1],[1,0]]);
  assert.equal(s.after.results.length,2);
  assert.equal(s.after.outcome,'varies');
  const fixed=mark(t,s.added,'x');
  assert.equal(suggest(fixed,4).status,'already');
  assert.deepEqual(t.mask,['p..','.p.','..x']);
  for (const [a,b] of [[0,0],[1,1]]) crossCheck(fixed,a,b);
});
test('margins alone can prevent reaching the selected target',()=>{
  const t=examples[3];
  const a=diagnose(t,3);
  assert.equal(a.decisions[0].rule,'ceiling');
  assert.equal(a.decisions[0].ceiling,2);
  assert.equal(suggest(t,3).status,'margins');
  assert.equal(a.results[0].possibilities,2);
  assert.equal(suggest(t,2).status,'already');
});
test('unmarked and invalid input stay separate from success',()=>{
  const t=mark(examples[0],[[1,2]],'.');
  assert.equal(diagnose(t,3).decisions[0].rule,'unmarked');
  assert.equal(suggest(t,3).status,'unmarked');
  assert.throws(()=>draftCSV(t,3),/blocked/);
  assert.throws(()=>bounds(t,1,2),/not-masked/);
  assert.throws(()=>audit(t,1),/threshold/);
  assert.throws(()=>bounds(t,3,-2),/position/);
  assert.throws(()=>validate({...t,mask:['pp']}),/shape/);
  assert.throws(()=>mark(t,[[1,2]],'t'),/mask/);
});
test('witness, cut, range and explanation are checked independently',()=>{
  const t=examples[0], a=diagnose(t,3);
  const b=a.results[0];
  assert.equal(checkResult(t,b),true);
  let u=structuredClone(b);
  u.low.witness[0][2]+=1;
  assert.throws(()=>checkResult(t,u),/visible/);
  u=structuredClone(b); u.high.side=[];
  assert.throws(()=>checkResult(t,u),/cut/);
  u=structuredClone(b); u.high.value++;
  assert.throws(()=>checkResult(t,u),/bound/);
  u=structuredClone(b); u.possibilities=12;
  assert.throws(()=>checkResult(t,u),/count/);
  const card=rule=>({query:ruleBook[rule],rule,card:rule+'.md',hitCount:1});
  assert.ok(checkBinding(t,3,card('bridge'),[1,2]));
  assert.throws(()=>checkBinding(t,3,card('zero'),[1,2]),/wrong-rule/);
  assert.throws(()=>checkBinding(t,3,card('bridge'),[0,2]),/wrong-rule/);
});
test('maximum size, zero table, and alternative count above input limit',()=>{
  const t=fromFlat(12,12,Array(144).fill(100000000),'p'+'x'.repeat(143));
  const a=audit(t,50);
  assert.deepEqual([a.sums.total,a.results[0].high.value,a.results[0].low.value],[14400000000,1200000000,0]);
  assert.equal(audit(fromFlat(2,3,[0,0,0,0,0,0],'pxxxxx'),2).outcome,'exact');
  assert.throws(()=>validate(fromFlat(2,2,[0,1,2,100000001],'px.x')),/number/);
});
test('author CSV round trips, including BOM, Chinese, commas, quotes and CRLF',()=>{
  const t=parseCSV('\ufeffGroup,"A,B",石器\r\n"Desk ""X""",!2,*5\r\n西边,10,0\r\n');
  assert.deepEqual(t.cols,['A,B','石器']);
  assert.deepEqual(t.mask,['px','..']);
  assert.deepEqual(parseCSV(sourceCSV(t)),t);
  for (const ex of examples) {
    const {id,k,...base}=ex;
    assert.deepEqual(parseCSV(sourceCSV(ex)),base);
  }
});
test('masked export is blocked before review, carries only public cells and exact totals afterwards',()=>{
  const t=examples[0];
  assert.throws(()=>draftCSV(t,3),/blocked/);
  const fixed=mark(t,[[0,2]],'x');
  const lines=draftCSV(fixed,3).trim().split('\r\n');
  assert.equal(lines[1],'"North",*,*,*,4,25');
  assert.equal(lines[2],'"East",*,*,*,7,23');
  assert.equal(lines.at(-1),'Total,26,28,23,21,98');
  assert.throws(()=>parseCSV(draftCSV(fixed,3)));
});
test('CSV rejects malformed rows, formulas in labels, invisible and ambiguous headers',()=>{
  const src='Group,A,B\nX,!1,2\nY,3,4\n';
  for (const bad of ['=A1','-1','@SUM','+SUM','＝A1','＋A','\u200B=1','\tA','\u2066A','X ','Y','Total','合计','总计','"=A1"']) {
    assert.throws(()=>parseCSV(src.replace('X',bad)),undefined,bad);
  }
  for (const bad of ['','+2','01','1e3','-3','2.2','100000001','*','**7','! 8','3"4','"6"6','"3','3,2','3\n4']) {
    assert.throws(()=>parseCSV(src.replace('!1',bad)),undefined,bad);
  }
  assert.throws(()=>parseCSV(src.repeat(4000)),/size/);
  assert.throws(()=>parseCSV(src.replace('Group','Cost')),/corner/);
  assert.throws(()=>parseCSV(src.replace('A,B','Ａ,a')),/duplicate/);
});
