// SPDX-License-Identifier: Apache-2.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compare,parseDraft,readUpload} from './pair.mjs';
import {examples} from '../src/examples.mjs';
import {mark,MAX_COUNT} from '../src/core.mjs';
import {draftCSV} from '../src/csv.mjs';
import {checkBinding} from '../src/rules.mjs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const a=read('bulletin.csv'),b=read('appendix.csv'), same={sameTable:true};
const target=x=>x.positions.find(p=>p.r===1 && p.c===2);
const run=(x,y=x)=>compare(x,y,same);
const interval=r=>[r.lo,r.hi];
const records=JSON.parse(read('../evidence/manifest.json')).records;

test('File API decodes both UTF-8 drafts, rejects invalid bytes, and bounds the read', async()=>{
  const load=src=>readUpload(new File([src],'example.csv',{type:'text/csv'}));
  assert.deepEqual(run(await load(a),await load(b)),run(a,b));
  assert.equal(await load('木料'),'木料');
  await assert.rejects(load(Uint8Array.of(0xff,0x00)),TypeError);
  assert.equal((await load('x'.repeat(65536))).length,65536);
  await assert.rejects(load('x'.repeat(65537)),/draft-size/);
  await assert.rejects(readUpload({size:65537,arrayBuffer(){assert.fail('must not read')}}),/draft-size/);
});

test('two publishable drafts reveal a count that neither prints',()=>{
  for (const [draft,pos] of [[a,[0,2]],[b,[2,0]]])
    assert.equal(draftCSV(mark(examples[0],[pos],'x'),3).replaceAll('\r\n','\n'),draft.replaceAll('\r\n','\n'));
  const pair=run(a,b);
  const {left,right,joint,status}=target(pair);
  assert.deepEqual([left,right,joint].map(interval),[[0,8],[0,15],[2,2]]);
  assert.equal(status,'newly-fixed');
  assert.equal(joint.proof.rowSum-joint.proof.printedRows,31);
  assert.equal(joint.proof.colSum-joint.proof.printedCols,29);
  assert.equal(pair.positions.filter(p=>p.status==='printed').length,2);
  assert.equal(pair.positions.filter(p=>p.status==='newly-fixed').length,1);
  assert.equal(pair.positions.length,11);
  assert.deepEqual(interval(target(run(a,a)).joint),[0,8]);
  assert.deepEqual(interval(target(run(b,b)).joint),[0,15]);
  assert.deepEqual(interval(target(run(b,a)).joint),[2,2]);
});

test('each local decision accepts just the right explanation, including the new joint decision',()=>{
  const {views,positions}=run(a,b);
  let ok=0,refused=0;
  for (const {r,c} of positions) for (const {table,lookup} of views) {
    const match=lookup[r][c];
    if (!match) continue;
    for (const record of records) {
      if (record.rule===match.rule) {
        assert.equal(checkBinding(table,3,record,[r,c]),true);
        ok++;
      } else {
        assert.throws(()=>checkBinding(table,3,record,[r,c]),/wrong-rule/);
        refused++;
      }
    }
  }
  assert.deepEqual({ok,refused},{ok:29,refused:145});
});

test('rows and columns align by exact name even after reordering both axes',()=>{
  const shuffled='Group,Clay,Paper,Wood,Glass,Total\r\nSouth,*,*,*,4,25\r\n'+
    'West,*,5,*,8,25\r\nEast,7,*,*,*,23\r\nNorth,4,*,6,*,25\r\nTotal,21,26,23,28,98';
  assert.deepEqual(run(a,shuffled),run(a,b));
  assert.throws(()=>run(a,b.replace('West','west')),/different-labels/);
  assert.throws(()=>run(a,b.replace('West','Ｗest').replace('East','West')),/duplicate/);
});

test('reject mixed snapshots and a missing same-table assertion',()=>{
  assert.throws(()=>compare(a,b),/confirm-same-table/);
  assert.throws(()=>compare(a,b,{sameTable:'yes'}),/confirm-same-table/);
  assert.throws(()=>run(a,b.replace('28,23','27,24')),/different-totals/);
  assert.throws(()=>run(a,b.replace('6,4,25','6,3,25')),/different-counts/);
  assert.throws(()=>run(a,b.replace('21,98','21,99')),/draft-totals/);
  assert.throws(()=>run(a.replace('*,4,25','*,30,25')),/overfilled/);
  assert.throws(()=>compare(a,b,{sameTable:true,k:1}),/threshold/);
});

test('balanced margins can still be infeasible, even though both separate drafts work',()=>{
  const p='Group,a,b,Total\nu,0,*,1\nv,*,*,1\nTotal,1,1,2';
  const q=p.replace('0,*,1','*,0,1');
  assert.equal(run(p).positions.length,3);
  assert.equal(run(q).positions.length,3);
  assert.throws(()=>run(p,q),/no-witness/);
  // No row or column lacks a star. The first row demands two from a one-unit column.
  assert.throws(()=>run('Group,a,b,c,Total\nu,*,0,0,2\nv,*,*,*,2\nTotal,1,2,1,4'),/no-witness/);
});

test('a reverse edge is necessary to move the first unit from a to b',()=>{
  const x=run('Group,a,b,Total\nu,*,*,1\nv,*,0,1\nTotal,1,1,2');
  assert.deepEqual(x.views[2].table.values,[[0,1],[1,0]]);
  assert.equal(x.positions.every(p=>p.status==='fixed'),true);
});

test('strict public CSV accepts escaped labels and rejects private or malformed contents',()=>{
  const csv='Group,"a,*","b""c",Total\nu,*,*,1\nv,*,*,1\nTotal,1,1,2';
  assert.deepEqual(parseDraft(csv).cols,['a,*','b"c']);
  const row='Group,a,b,Total\nu,*,*,1\nv,*,*,1\nTotal,1,1,2';
  for (const bad of ['=1','1e2','01','1.0','*5','!3','-1','* ','','"*"x','"','100000001'])
    assert.throws(()=>run(row.replace('u,*','u,'+bad)));
  assert.throws(()=>run(row.replace('u,','=u,')),/label/);
  assert.throws(()=>run(row.replace('Group','Table')),/draft-header/);
  assert.throws(()=>run(row+'\n\n'),/draft-shape/);
  assert.throws(()=>run('x'.repeat(65537)),/draft-size/);
  assert.equal(run(row).positions.every(p=>p.status==='narrow'),true);
});

test('zeros and a fully printed draft give different warnings',()=>{
  const row='Group,a,b,Total\nu,*,*,0\nv,*,*,0\nTotal,0,0,0';
  const shown=row.replaceAll('*','0');
  assert.equal(run(shown).positions.length,0);
  assert.equal(run(row).positions.every(p=>p.status==='fixed'),true);
  assert.equal(run(row,shown).positions.every(p=>p.status==='printed'),true);
});

test('the authoring bound limits the starting witness, not inferred possibilities',()=>{
  const n=12, labels=Array.from({length:n},(_,i)=>'x'+i);
  const total=MAX_COUNT*n;
  const csv=[['Group',...labels,'Total'],...labels.map(l=>[l,...labels.map(()=>'*'),total]),
    ['Total',...labels.map(()=>total),n*total]].map(a=>a.join(',')).join('\n');
  const p=run(csv);
  assert.equal(p.positions.length,144);
  for (const cell of p.positions) assert.deepEqual(interval(cell.joint),[0,total]);
});
