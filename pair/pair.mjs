// SPDX-License-Identifier: Apache-2.0
// Two views of the SAME fixed table. A star has no value attached to it.
import {validate, totals, MAX_SIDE, MAX_COUNT} from '../src/core.mjs';
import {diagnose} from '../src/rules.mjs';

function ensure(ok, reason) {
  if (!ok) throw new Error(reason);
}
function fields(line) {
  // Only single-line CSV fields. A quoted label can include commas and "".
  const token = /(?:"((?:""|[^"])*)"|([^",]*))(,|$)/y;
  const row = [];
  while (true) {
    const m = token.exec(line);
    ensure(m && row.length < MAX_SIDE + 2, 'draft-shape');
    row.push(m[1] === undefined ? m[2] : m[1].replaceAll('""','"'));
    if (!m[3]) return row;
  }
}
function count(value, limit) {
  ensure(/^(0|[1-9]\d{0,10})$/.test(value) && Number(value) <= limit, 'draft-number');
  return Number(value);
}
const sum = xs => xs.reduce((a,b) => a+b, 0);
export async function readUpload(file) {
  ensure(file && Number.isSafeInteger(file.size) && file.size>=0 && file.size<=65536, 'draft-size');
  const bytes=await file.arrayBuffer();
  ensure(bytes.byteLength===file.size,'draft-size');
  return new TextDecoder('utf-8',{fatal:true}).decode(bytes);
}
export function parseDraft(csv) {
  ensure(typeof csv === 'string' && csv.length <= 65536, 'draft-size');
  const lines = csv.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  if (lines.at(-1)==='') lines.pop();
  ensure(lines.length >= 4 && lines.length <= MAX_SIDE + 2, 'draft-shape');
  const data = lines.map(fields), first = data[0], last = data.at(-1);
  ensure(first.length >= 4 && data.every(row => row.length === first.length), 'draft-shape');
  ensure(first[0]==='Group' && first.at(-1)==='Total' && last[0]==='Total', 'draft-header');
  const body = data.slice(1,-1);
  const rows = body.map(row => row[0]), cols = first.slice(1,-1);
  const cells = body.map(row => row.slice(1,-1).map(v => v==='*' ? null : count(v,MAX_COUNT)));
  const rowSums = body.map(row => count(row.at(-1), cols.length * MAX_COUNT));
  const colSums = last.slice(1,-1).map(v => count(v, rows.length * MAX_COUNT));
  const total = count(last.at(-1), rows.length * cols.length * MAX_COUNT);
  ensure(sum(rowSums)===total && sum(colSums)===total, 'draft-totals');
  // Validate labels, normalized duplicates and visible numbers with v1 rules.
  validate({rows,cols,mask:rows.map(()=>'.'.repeat(cols.length)),values:cells.map(row=>row.map(v=>v??0))});
  return {rows,cols,cells,rowSums,colSums,total};
}

function align(a,b) {
  const remap = (x,y) => {
    const idx = x.map(n => y.indexOf(n));
    ensure(x.length===y.length && idx.every(i=>i>=0), 'different-labels');
    return idx;
  };
  const R=remap(a.rows,b.rows), C=remap(a.cols,b.cols);
  ensure(R.every((r,i)=>b.rowSums[r]===a.rowSums[i]) &&
         C.every((c,j)=>b.colSums[c]===a.colSums[j]), 'different-totals');
  return {...a,cells:R.map(r=>C.map(c=>b.cells[r][c]))};
}

function overlay(a,b) {
  return {...a,cells:a.cells.map((row,i)=>row.map((v,j)=>{
    const u=b.cells[i][j];
    ensure(v===null || u===null || u===v, 'different-counts');
    return v??u;
  }))};
}

// Find one integral witness WITHOUT any owner's hidden counts. After printed
// values are deducted, route each residual row sum through star edges to the
// column demands. Reverse edges allow a previous assignment to be undone.
function complete(d) {
  const {rows,cols,cells,rowSums,colSums,total}=d;
  const h=rows.length, w=cols.length, s=h+w, t=s+1;
  const cap=Array.from({length:t+1},()=>Array(t+1).fill(0));
  for (let i=0;i<h;i++) cap[s][i]=rowSums[i];
  for (let j=0;j<w;j++) cap[h+j][t]=colSums[j];
  for (let i=0;i<h;i++) for (let j=0;j<w;j++) {
    const v=cells[i][j];
    if (v===null) cap[i][h+j]=MAX_COUNT;
    else {
      cap[s][i]-=v;
      cap[h+j][t]-=v;
      ensure(cap[s][i]>=0 && cap[h+j][t]>=0,'overfilled');
    }
  }
  while (sum(cap[s])>0) {
    const parent=Array(t+1).fill(-1), queue=[s];
    parent[s]=s;
    for (const i of queue) {
      if (parent[t]!==-1) break;
      for (let j=0;j<=t;j++) if (cap[i][j]>0 && parent[j]===-1) {
        queue.push(j);
        parent[j]=i;
      }
    }
    ensure(parent[t]!==-1, 'no-witness');
    let amount=total;
    for (let j=t;j!==s;j=parent[j]) amount=Math.min(amount,cap[parent[j]][j]);
    for (let j=t;j!==s;j=parent[j]) {
      cap[parent[j]][j]-=amount;
      cap[j][parent[j]]+=amount;
    }
  }
  const values=cells.map((row,i)=>row.map((v,j)=>v??cap[h+j][i]));
  const mask=cells.map(row=>row.map(v=>v===null?'p':'.').join(''));
  const table={rows,cols,mask,values}, check=totals(table);
  ensure(check.total===total && check.rows.every((v,i)=>v===rowSums[i]) &&
         check.cols.every((v,j)=>v===colSums[j]), 'witness');
  return table;
}

function analyze(d,k) {
  const table=complete(d);
  const {results,decisions}=diagnose(table,k);
  const lookup=d.rows.map(()=>Array(d.cols.length).fill(null));
  for (const [i,b] of results.entries()) {
    lookup[b.r][b.c]={lo:b.low.value,hi:b.high.value,n:b.possibilities,
      rule:decisions[i].rule,proof:decisions[i].proof,certificate:b};
  }
  return {draft:d,table,lookup};
}
export function compare(csvA,csvB,{sameTable=false,k=3}={}) {
  // Matching margins alone cannot establish that two datasets are identical.
  ensure(sameTable===true,'confirm-same-table');
  const a=parseDraft(csvA), b=align(a,parseDraft(csvB));
  const both=overlay(a,b);
  const views=[a,b,both].map(d=>analyze(d,k));
  const positions=[];
  for (let r=0;r<a.rows.length;r++) for (let c=0;c<a.cols.length;c++) {
    const [left,right,joint]=views.map(v=>v.lookup[r][c]);
    if (!left && !right) continue;
    let status;
    if (!joint) status='printed';
    else {
      ensure(left && right && joint.lo>=Math.max(left.lo,right.lo) &&
        joint.hi<=Math.min(left.hi,right.hi), 'containment');
      status=joint.n===1 ? (left.n===1 || right.n===1 ? 'fixed' : 'newly-fixed')
        : joint.n<k ? 'narrow' : 'varies';
    }
    positions.push({r,c,left,right,joint,status});
  }
  return {views,positions,k};
}
