// SPDX-License-Identifier: Apache-2.0
import {audit} from './core.mjs';

// A client selects one explanation per protected count, never from a filename.
// No row name, column name or count is included in the search.
export const ruleBook = Object.freeze({
  bridge:'bridge subtotal cancellation',
  zero:'cycle blocked zeros',
  ceiling:'fixed margins ceiling',
  narrow:'narrow interval threshold',
  varied:'alternative integer witnesses',
  unmarked:'unmarked review scope'
});
// Delete the target and find its row's component in the undirected mask graph.
// Only public totals, mask locations and visible values enter this subtraction.
export function bridgeProof(t,sums,r,c) {
  const h=t.rows.length, seen=new Set([r]);
  for (const v of seen) for (let i=0;i<h;++i) {
    for (let j=0;j<t.cols.length;++j) {
      if (t.mask[i][j]==='.' || (i===r && j===c)) continue;
      if (i===v) seen.add(h+j);
      if (h+j===v) seen.add(i);
    }
  }
  if (seen.has(h+c)) return null;
  const rows=[],cols=[];
  for (let i=0;i<h;++i) if (seen.has(i)) rows.push(i);
  for (let j=0;j<t.cols.length;++j) if (seen.has(h+j)) cols.push(j);
  const rowSum=rows.reduce((s,i)=>s+sums.rows[i],0);
  const colSum=cols.reduce((s,j)=>s+sums.cols[j],0);
  let printedRows=0,printedCols=0;
  for (let i=0;i<h;++i) for (let j=0;j<t.cols.length;++j) {
    if (t.mask[i][j]!=='.') continue;
    if (seen.has(i)) printedRows+=t.values[i][j];
    if (seen.has(h+j)) printedCols+=t.values[i][j];
  }
  const value=(rowSum-printedRows)-(colSum-printedCols);
  return {rows,cols,rowSum,colSum,printedRows,printedCols,value};
}
export function diagnose(t,k) {
  const a=audit(t,k);
  const decisions=a.results.map(b=>{
    const {r,c,possibilities}=b;
    const row=a.sums.rows[r],col=a.sums.cols[c];
    const ceiling=Math.min(row,col)-Math.max(0,row+col-a.sums.total)+1;
    let rule,proof=null;
    if (possibilities>=k) rule='varied';
    else if (ceiling<k) rule='ceiling';
    else if (possibilities>1) rule='narrow';
    else {
      proof=bridgeProof(t,a.sums,r,c);
      if (proof && proof.value!==b.low.value) throw new Error('subtotal');
      rule=proof?'bridge':'zero';
    }
    return {r,c,rule,ceiling,proof};
  });
  if (!decisions.length) decisions.push({rule:'unmarked'});
  return {...a,decisions};
}
export function checkBinding(t,k,bundle,cell) {
  const d=diagnose(t,k).decisions.find(d=>d.r===cell?.[0] && d.c===cell?.[1]);
  if (!d || !bundle || bundle.rule!==d.rule || bundle.query!==ruleBook[d.rule]
    || bundle.card!==d.rule+'.md' || bundle.hitCount!==1)
    throw new Error('wrong-rule');
  return true;
}
