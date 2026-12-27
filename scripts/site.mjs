// SPDX-License-Identifier: Apache-2.0
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {Script} from 'node:vm';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=p=>readFileSync(join(root,p),'utf8').replaceAll('\r\n','\n');
const manifest=JSON.parse(read('evidence/manifest.json'));
const ref={records:manifest.records,pin:JSON.parse(read('evidence/pin.json'))};
ref.cards=Object.fromEntries(ref.records.map(({rule,card})=>{
  if(!/^[a-z]+$/.test(rule)||card!==rule+'.md') throw new Error('Unexpected card name');
  return [rule,read('cards/'+card).trim()];
}));
const sources=['src/core.mjs','src/csv.mjs','src/rules.mjs','src/examples.mjs','web/app.js'];
const code="'use strict';\n(()=>{\nconst REFERENCE="+JSON.stringify(ref)+';\n'+
  sources.map(p=>read(p).replace(/^import .*?;$/gm,'').replace(/^export /gm,'')).join('\n')+'\n})();';
new Script(code);
if(code.toLowerCase().includes('</script')) throw new Error('Embedded script would end early');
const page=read('web/index.html').replace('/*CSS*/',()=>read('web/style.css')).replace('/*SCRIPT*/',()=>code);
for(const [lang,dst] of [['en','index.html'],['zh-CN','zh.html']]) {
  const html=page.replace('__LANG__',lang);
  const file=join(root,dst);
  if(process.argv.includes('--check')) {
    if(read(dst)!==html)throw new Error('Out of date: '+dst);
  } else writeFileSync(file,html);
  console.log(dst,Buffer.byteLength(html),'bytes');
}
