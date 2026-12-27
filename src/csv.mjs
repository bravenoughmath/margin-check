// SPDX-License-Identifier: Apache-2.0
import {validate, audit, MAX_SIDE} from './core.mjs';

// Strict, bounded authoring format. Includes the owner's original counts.
// A public draft has '*' in place of every hidden count and is NOT an input.
function csvRows(s) {
  if (typeof s!=='string'||s.length>65536) throw new Error('size');
  s=s.replace(/^\uFEFF/,'');
  const rows=[];
  let row=[],field='',state='start';
  function pushField() {
    if (row.length>MAX_SIDE) throw new Error('shape');
    row.push(field); field=''; state='start';
  }
  function pushRow() {
    if (rows.length>MAX_SIDE) throw new Error('shape');
    pushField(); rows.push(row); row=[];
  }
  for (let i=0;i<s.length;++i) {
    const c=s[i];
    if (state==='quoted') {
      if (c==='"') {
        if (s[i+1]==='"') {field+='"';++i;} else state='after';
      } else if (c==='\r'||c==='\n') throw new Error('quote');
      else field+=c;
    } else if (c===',') pushField();
    else if (c==='\r'||c==='\n') {
      if (c==='\r' && s[i+1]==='\n') ++i;
      pushRow();
    } else if (state==='after') throw new Error('quote');
    else if (c==='"') {
      if (state!=='start') throw new Error('quote');
      state='quoted';
    } else {
      state='plain'; field+=c;
    }
  }
  if (state==='quoted') throw new Error('quote');
  if (state!=='start'||row.length) pushRow();
  return rows;
}
export function parseCSV(source) {
  const a=csvRows(source);
  if (!a.length || a[0].length<3 || a.some(row=>row.length!==a[0].length)) throw new Error('shape');
  if (!['','group','分组'].includes(a[0][0].trim().toLowerCase())) throw new Error('corner');
  const t={rows:[],cols:a[0].slice(1),mask:[],values:[]};
  for (const row of a.slice(1)) {
    t.rows.push(row[0]);
    let mask='';
    const line=[];
    for (const token of row.slice(1)) {
      if (!/^[!*]?(?:0|[1-9]\d{0,8})$/.test(token)) throw new Error('number');
      const marker=token[0]==='!'?'p':token[0]==='*'?'x':'.';
      mask+=marker;
      line.push(Number(marker==='.'?token:token.slice(1)));
    }
    t.mask.push(mask);
    t.values.push(line);
  }
  return validate(t);
}
const quoteCSV = x => '"'+String(x).replace(/"/g,'""')+'"';
export function sourceCSV(t) {
  validate(t);
  return [['Group',...t.cols.map(quoteCSV)],...t.rows.map((name,r)=>
    [quoteCSV(name),...t.values[r].map((n,c)=>(t.mask[r][c]==='p'?'!':t.mask[r][c]==='x'?'*':'')+n)]
  )].map(a=>a.join(',')).join('\n')+'\n';
}
export function draftCSV(t,k) {
  const {outcome,sums}=audit(t,k);
  if (outcome!=='varies') throw new Error('blocked');
  const out=[['Group',...t.cols.map(quoteCSV),'Total']];
  t.values.forEach((row,i)=>out.push([quoteCSV(t.rows[i]),
    ...row.map((v,j)=>t.mask[i][j]==='.'?v:'*'),sums.rows[i]]));
  out.push(['Total',...sums.cols,sums.total]);
  return '\uFEFF'+out.map(a=>a.join(',')).join('\r\n')+'\r\n';
}
