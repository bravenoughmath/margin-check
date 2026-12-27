// SPDX-License-Identifier: Apache-2.0
// Enumerate completions column by column. No graph, flow, cut or solver helper.
import test from 'node:test';
import assert from 'node:assert/strict';
import {compare} from './pair.mjs';

test('all pairs of 2×3 masking patterns on six panels vs exhaustive counting',t=>{
  const panels=[
    [0,0,0,0,0,0],[1,0,0,1,1,0],[1,2,1,0,1,1],
    [2,0,1,1,0,3],[0,2,1,1,1,2],[2,1,3,4,2,1]
  ];
  let pairs=0, checked=0;
  for (const v of panels) {
    const cols=[0,1,2].map(j=>v[j]+v[j+3]);
    const u=v[0]+v[1]+v[2], w=v[3]+v[4]+v[5];
    const all=[];
    for (let x=0;x<=cols[0];x++) for (let y=0;y<=cols[1];y++) {
      const z=u-x-y;
      if (z>=0 && z<=cols[2]) all.push([x,y,z,cols[0]-x,cols[1]-y,cols[2]-z]);
    }
    const masked=(m,i)=>Boolean(m & (1<<i));
    const drafts=[], expected=[];
    for (let m=0;m<64;m++) {
      const shown=v.map((n,i)=>masked(m,i)?'*':n);
      drafts.push([['Group','a','b','c','Total'],['x',...shown.slice(0,3),u],
        ['y',...shown.slice(3),w],['Total',...cols,u+w]].map(r=>r.join(',')).join('\n'));
      const possible=all.filter(p=>v.every((n,i)=>masked(m,i) || p[i]===n));
      expected.push(v.map((_,i)=>{
        const values=new Set(possible.map(p=>p[i]));
        return [Math.min(...values),Math.max(...values),values.size];
      }));
    }
    for (let a=0;a<64;a++) for (let b=0;b<64;b++) {
      const {views}=compare(drafts[a],drafts[b],{sameTable:true});
      for (const [j,m] of [a,b,a&b].entries()) for (let i=0;i<6;i++) {
        const here=views[j].lookup[Math.floor(i/3)][i%3];
        if (!masked(m,i)) assert.equal(here,null);
        else {
          const [lo,hi,n]=expected[m][i];
          assert.equal(here.lo,lo);
          assert.equal(here.hi,hi);
          assert.equal(here.n,n);
          checked++;
        }
      }
      pairs++;
    }
  }
  assert.equal(pairs,24576);
  assert.equal(checked,184320);
  t.diagnostic(pairs+' pairs, '+checked+' exact per-cell intervals checked');
});
