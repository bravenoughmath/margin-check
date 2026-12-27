// SPDX-License-Identifier: Apache-2.0
import {readFileSync,writeFileSync} from 'node:fs';
import {Script} from 'node:vm';
const local=file=>new URL(file,import.meta.url);
const text=f=>readFileSync(local(f),'utf8').replaceAll('\r\n','\n');
const data=f=>JSON.parse(text('../evidence/'+f+'.json'));
const {records}=data('manifest');
const ref={a:text('bulletin.csv'),b:text('appendix.csv'),records,pin:data('pin'),cards:{},bundle:{}};
for(const {rule,card} of records) {
  if(!/^[a-z]+$/.test(rule)||card!==rule+'.md')throw new Error('card');
  ref.cards[rule]=text('../cards/'+card).trim();
  ref.bundle[rule]=data(rule+'.cite').bundleSha256;
}
const modules=['../src/core.mjs','../src/rules.mjs','pair.mjs','ui.js'];
const code='"use strict";\n(()=>{\nconst REF='+JSON.stringify(ref)+';\n'+
  modules.map(f=>text(f).replace(/^import .*?;$/gm,'').replace(/^export /gm,'')).join('\n')+
  '\n})();';
new Script(code);
if(code.toLowerCase().includes('</script'))throw new Error('inline script');
const html=text('layout.html').replace('/*CSS*/',()=>text('style.css')).replace('/*SCRIPT*/',()=>code);
for(const [lang,dest] of [['en','index.html'],['zh-CN','zh.html']]){
  const output=html.replace('__LANG__',lang);
  if(process.argv.includes('--check')){
    if(output!==text(dest))throw new Error('stale '+dest);
  } else writeFileSync(local(dest),output);
}
console.log('Pair pages '+(process.argv.includes('--check')?'checked':'built'));
