// SPDX-License-Identifier: Apache-2.0
import {checkBinding} from '../src/rules.mjs';

// The caller passes records from the verified pack. A tool or agent selects
// an explanation by name, but cannot provide the figure or its receipt ID.
export function resolveClaims(result,records,{r,c},claims) {
  const names=['bulletin','appendix','together'];
  if(!Array.isArray(claims) || claims.length!==names.length)throw new Error('expected-three-claims');
  return names.map((source,i)=>{
    const matching=claims.filter(item=>item.source===source);
    if(matching.length!==1)throw new Error('missing-or-repeated-view');
    const rule=matching[0].rule;
    const candidates=records.filter(record=>record.rule===rule);
    if(candidates.length!==1)throw new Error('missing-or-repeated-rule');
    const record=candidates[0], view=result.views[i];
    const range=view.lookup[r]?.[c];
    if(!range)throw new Error('select-a-position-hidden-in-both');
    checkBinding(view.table,result.k,record,[r,c]);
    return {source,lo:range.lo,hi:range.hi,rule,receiptId:record.receiptId};
  });
}

// A small Pandoc AST transform. The three empty spans must supply a view
// and an explanation. The generated cells contain the computed intervals.
// Only the synthetic demo uses this transformer. No CSV content is in the AST.
export function fillReport(ast,result,records,cell) {
  const copy=structuredClone(ast);
  const tags=[];
  function walk(x) {
    if(Array.isArray(x)){x.forEach(walk);return;}
    if(!x || typeof x!=='object')return;
    if(x.t==='Span' && x.c[0][1].includes('knolo')) {
      const [[id,classes,attrs],inlines]=x.c;
      if(id || classes.length!==1 || attrs.length!==2 || inlines.length ||
        attrs.map(([k])=>k).sort().join()!=='rule,source')throw new Error('invalid-knolo-slot');
      tags.push({node:x,...Object.fromEntries(attrs)});
      return;
    }
    Object.values(x).forEach(walk);
  }
  walk(copy.blocks);
  const rows=resolveClaims(result,records,cell,tags);
  for(const {node,source} of tags) {
    const row=rows.find(r=>r.source===source);
    const label=row.lo===row.hi ? String(row.lo) : row.lo+'–'+row.hi;
    node.c=[['',['bound-result'],[['data-receipt',row.receiptId]]],
      [{t:'Strong',c:[{t:'Str',c:label}]},{t:'Space'},{t:'Str',c:'['+row.rule+']'}]];
  }
  return {doc:copy,rows};
}
