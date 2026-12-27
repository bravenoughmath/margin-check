// SPDX-License-Identifier: Apache-2.0
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

export function scopedEnv(home) {
  const env={HOME:home,USERPROFILE:home,GROK_HOME:home,TEMP:home,TMP:home,TMPDIR:home};
  for (const name of ['PATH','Path','SystemRoot','WINDIR','COMSPEC','LANG','PATHEXT'])
    if (process.env[name]) env[name]=process.env[name];
  return env;
}
const server=fileURLToPath(new URL('../node_modules/@knolo/mcp/bin/knolo-mcp.mjs',import.meta.url));

// One request in flight, matched by id. Notifications are never interpreted
// as instructions. Close stdin and wait for the child even after an error.
export async function withClient(config,home,run) {
  const child=spawn(process.execPath,[server,'--config',config],{
    cwd:home,env:scopedEnv(home),windowsHide:true,stdio:['pipe','pipe','inherit']
  });
  const exited=once(child,'close');
  const io=createInterface({input:child.stdout,crlfDelay:Infinity});
  const lines=io[Symbol.asyncIterator]();
  const send=o=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',...o})+'\n');
  let seq=0;
  async function rpc(method,params) {
    const id=++seq;
    send({id,method,params});
    const timer=setTimeout(()=>child.kill(),30000);
    try {
      for (;;) {
        const {done,value}=await lines.next();
        if (done) throw new Error('MCP closed before '+method);
        const response=JSON.parse(value);
        if (response.id!==id) continue;
        if (response.error || response.result?.isError)
          throw new Error(JSON.stringify(response.error??response.result.content));
        return response.result;
      }
    } finally { clearTimeout(timer); }
  }
  async function tool(name,params={}) {
    return (await rpc('tools/call',{name,arguments:params})).structuredContent;
  }
  try {
    const init=await rpc('initialize',{protocolVersion:'2025-11-25',capabilities:{},
      clientInfo:{name:'margin-check',version:'1.0.0'}});
    assert.equal(init.serverInfo.name,'knolo');
    send({method:'notifications/initialized'});
    const {tools}=await rpc('tools/list',{});
    for(const name of ['knolo_get','knolo_status','knolo_verify','knolo_search'])
      assert.ok(tools.some(x=>x.name===name),name);
    return await run(tool);
  } finally {
    child.stdin.end();
    const timer=setTimeout(()=>child.kill(),2000);
    await exited.finally(()=>clearTimeout(timer));
    io.close();
  }
}
