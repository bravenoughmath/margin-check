// SPDX-License-Identifier: Apache-2.0
// The browser operates completely locally. Embedded receipt metadata is a
// read-only record of the reference run. CLI replay is separate.
let chinese=document.documentElement.lang.startsWith('zh');
const tr=(zh,en)=>chinese?zh:en;
const $=id=>document.getElementById(id);
const words={
 local:['本机计算','Works offline'],help:['使用说明','Guide'],
 heading:['遮住了数字，合计还会泄露吗？','Can totals give it away?'],
 sub:['在发出统计表之前，检查别人能否从公开数字和行列合计算出你想保护的数。','Check whether someone can recover a hidden count from visible cells and exact totals.'],
 custom:['导入或粘贴 CSV','Open or paste CSV'],undo:['撤销','Undo'],reset:['重置','Reset'],
 review:['检查结果','Review'],goal:['至少几种取值','Min. values'],
 export:['预览并导出遮盖表','Review masked CSV'],why:['怎么验证这个范围？','How to check the bounds'],
 verification:['这条解释的依据','Evidence for this rule'],
 limit:['仅检查一张整数计数表。其他报表、已知约束和遮盖规则都可能缩小取值范围。发布前仍需人工复核。','One integer table only. Other releases, known constraints or the mask selection rule may reveal more. Review before sharing.'],
 own:['检查自己的表格','Check your table'],
 format:['只用你有权处理的完整计数表，2–12 行、2–12 列，去掉合计。首格写 Group 或留空。!2 表示要保护的 2，*8 表示辅助遮盖的 8。可先输入纯数字，再点选要保护的格子。','Use your own complete table with 2–12 rows and columns. Omit totals. Start with Group or an empty corner. !2 protects a count of 2. *8 masks 8 as support. You can also mark plain counts after loading.'],
 choose:['选择 UTF-8 文件，最多 64 KiB','Select a UTF-8 file, up to 64 KiB'],
 csvlabel:['或在下方编辑完整数据（仅在本机处理）','Or edit the private input below (local only)'],
 cancel:['取消','Cancel'],apply:['载入并检查','Load table'],
 warn:['所有遮盖位置都写为 *。表内仍有公开值、名称、行合计和列合计。请检查名称及其他报表是否会泄露信息。请勿分享原始 CSV 或内部复核截图。','All masks use the same *. The draft includes labels, printed counts and totals. Check labels and other releases for disclosure. Keep your input and review screenshots private.'],
 download:['下载草稿 CSV','Save draft CSV']
};
const errors={
 label:['检查行列名称，不能有首尾空格、公式前缀、控制字符或超过 48 个字符。','Use labels of 1–48 characters, without edge spaces, formula prefixes or control characters.'],
 number:['请输入 0 到 100000000 的十进制整数。不可留空或加前导零。标记后须保留原数。','Use integers from 0 to 100000000, without blanks or leading zeros. Keep the digits after any flag.'],
 shape:['需要矩形数据，行列各 2–12 个，另加一行列名和一列行名。','Expected 2–12 rows and columns plus one header row and one label column.'],
 duplicate:['同一方向的名称不能重复，也不能使用 Total、总计或合计。','Use unique labels on each axis. Total and its Chinese equivalents are reserved.'],
 corner:['首格请留空，或写 Group、分组。','Leave the corner blank or use Group.'],
 size:['文件过大。请使用不超过 64 KiB 的小表。','Use a file up to 64 KiB.'],
 quote:['引号不成对，或单格中出现了换行。','Check quotes or embedded line breaks.'],
 file:['无法读取，请检查文件是否以 UTF-8 编码。','Could not read file. Check UTF-8 encoding.']
};
const aNames=[['两组之间','The bridge'],['零值的限制','The zero trap'],['同时保护两格','Two targets'],['合计太小','A tiny total']];
const ruleNames={
 bridge:['两组之间的唯一连接','A single bridge'],zero:['零值切断了两条路','A cycle blocked by zeros'],
 ceiling:['合计限定了范围','A ceiling from the totals'],narrow:['取值还不够多','A narrow range'],
 varied:['可行的替代方案','Alternative tables'],unmarked:['还没选定检查对象','No targets selected']
};
const cnLabel={North:'北站',East:'东站',South:'南站',West:'西站',Paper:'纸张',Glass:'玻璃',Wood:'木料',Clay:'陶泥'};
const labels={p:['保护','Protect'],x:['辅助遮盖','Also mask'],'.':['公开','Show']};
const modeNames=[['原表与标记','Edit masks'],['遮盖预览','Masked view'],['最小值示例','Minimum'],['最大值示例','Maximum']];
let base=examples[0], data=base, k=3, chosen=0, view=0, tool='x', historyStack=[], customData=null;
let result, proposal, justAdded=[], version=0;
function node(tag,txt,cls) {
  const e=document.createElement(tag);
  if(txt!=null)e.textContent=txt;
  if(cls)e.className=cls;
  return e;
}
function wipe(id) {const e=$(id);e.replaceChildren();return e;}
function button(label,cls,cb,pressed) {
  const b=node('button',label,cls);b.type='button';
  if(pressed!==undefined)b.setAttribute('aria-pressed',String(pressed));
  b.onclick=cb;return b;
}
function option(s,v){const a=node('option',s);a.value=v;return a;}
const val=n=>n.toLocaleString(chinese?'zh-CN':'en-US');
const name=s=>chinese&&data.id&&Object.hasOwn(cnLabel,s)?cnLabel[s]:s;
const cell=(r,c)=>name(data.rows[r])+' · '+name(data.cols[c]);
const range=(l,h)=>l===h?val(l):val(l)+'–'+val(h);
const isOriginal=(id)=>base.id===id && data.mask.join('')===base.mask.join('');
function icon(state){const sw=node('span',null,'swatch '+state);sw.setAttribute('aria-hidden','true');return sw;}
function say(s=''){$('changes').textContent=s;}
function recompute(pos) {
  result=diagnose(data,k);
  proposal=suggest(data,k);
  const idx=pos?result.results.findIndex(b=>b.r===pos[0]&&b.c===pos[1]):-1;
  const first=result.results.findIndex(b=>b.possibilities<k);
  chosen=idx>=0?idx:Math.max(0,first);
  if(!result.results.length && view>1)view=0;
}
function start(t) {
  base=data=t;k=t.k||3;tool=t.mask.some(row=>row.includes('p'))?'x':'p';
  chosen=0;historyStack=[];justAdded=[];view=0;say();recompute();draw();
}
function change(next,pos,added=[]) {
  historyStack.push({data,chosen,justAdded}); if(historyStack.length>100)historyStack.shift();
  data=next;justAdded=added;view=0;recompute(pos);say();draw();
}
function setView(index){view=index;renderGrid();}
function renderGrid(){
  const scroll=$('tableScroll'),prev=[scroll.scrollLeft,scroll.scrollTop];
  const views=wipe('views');
  modeNames.forEach((s,i)=>{
    const b=button(tr(...s),'',()=>setView(i),view===i);
    b.disabled=i>1&&!result.results.length;views.append(b);
  });
  const focus=result.results[chosen],witness=view<2?null:(view===2?focus.low:focus.high).witness;
  $('tableTitle').textContent=data.id?tr('回收站材料登记 · 模拟数据','Recycling counts · synthetic'):tr('本地表格 · 内部复核','Local table · private review');
  $('tableHint').textContent=view===0?
    tr('点格子可修改标记。当前显示原数，请勿对外分享。','Click cells to change their masks. These are private counts.'):
    view===1?tr('仅此表格模拟对外效果，侧栏仍含内部信息。','Only this grid previews the release. The review panel stays private.'):
    tr('高亮格的值有变化。公开值和行列合计均保持不变。','Highlighted counts change. Printed counts and all totals stay fixed.');
  const grid=wipe('grid'),header=grid.createTHead().insertRow();
  grid.setAttribute('aria-label',$('tableTitle').textContent+' / '+tr(...modeNames[view]));
  const total=tr('合计','Total');
  for(const label of [tr('分组','Group'),...data.cols.map(name),total]) {
    const th=node('th',label);th.scope='col';th.title=label;header.append(th);
  }
  header.firstChild.className='corner';
  const body=grid.createTBody();
  for(let i=0;i<data.rows.length;i++){
    const row=body.insertRow(),label=node('th',name(data.rows[i]));label.title=label.textContent;label.scope='row';row.append(label);
    data.values[i].forEach((x,j)=>{
      const flag=data.mask[i][j],selected=focus&&focus.r===i&&focus.c===j;
      const hidden=view===1 && flag!=='.',v=witness?witness[i][j]:x;
      const delta=v-x;
      const cls=hidden?'masked':(flag+(selected?' marked':'')+(delta?' move':''));
      const action=()=>{
        if(view!==0)return;
        let updated=flag===tool?'.':tool;
        const focusPos=updated==='p'?[i,j]:focus?[focus.r,focus.c]:null;
        change(mark(data,[[i,j]],updated),focusPos);
        const nt=$('grid').tBodies[0].rows[i].cells[j+1].firstChild;
        nt.focus({preventScroll:true});
      };
      const b=button(hidden?'••':val(v),cls,action);
      const info=hidden?tr('已遮盖','Masked'):val(v)+' / '+tr(...labels[flag]);
      b.title=cell(i,j)+' · '+info;
      b.setAttribute('aria-label',b.title);
      b.setAttribute('aria-disabled',String(view!==0));
      if(view!==0)b.tabIndex=-1;
      if(delta)b.dataset.change=(delta>0?'+':'−')+val(Math.abs(delta));
      row.insertCell().append(b);
    });
    row.append(node('td',val(result.sums.rows[i]),'total'));
  }
  const last=grid.createTFoot().insertRow(),th=node('th',total);th.scope='row';last.append(th);
  for(const v of [...result.sums.cols,result.sums.total])last.append(node('td',val(v),'total'));
  scroll.scrollTo(prev[0],prev[1]);
  $('editor').hidden=view!==0;
  const legend=wipe('legend'),tools=wipe('tools');
  legend.hidden=view===0;
  if(view===1)legend.append(node('span',tr('••  保护格和辅助格使用同一标记。','••  All masks look alike.')));
  if(view>1){
    const item=node('span',null,'item');item.append(icon('move'),tr('相对原表的变化','Change from original'));
    legend.append(item,node('span',tr('同一格的两端分别可行。','Each endpoint is feasible on its own.')));
  }
  for (const flag of ['p','x','.']) {
    const b=button(tr(...labels[flag]),'tool',()=>{tool=flag;renderGrid();},tool===flag);
    b.prepend(icon(flag));tools.append(b);
  }
  $('editHint').textContent=tr('选一种标记再点表格。重复点击同一标记可取消。','Choose a brush, then a cell. Click a matching mask to remove it.');
  const ns=data.mask.join('').split('x').length-1, np=result.results.length;
  $('counts').textContent=tr('保护 '+np+' 格  ·  辅助遮盖 '+ns+' 格','Targets '+np+'  ·  Other masks '+ns);
  $('undo').disabled=!historyStack.length;
  $('export').disabled=result.outcome!=='varies';
  $('export').title=$('export').disabled?tr('全部目标格通过所选数量检查后可导出。','Requires at least one target and the selected count for each.'):'';
}
function focusText(b){
  return cell(b.r,b.c)+'   /   '+tr(val(b.possibilities)+' 种取值',val(b.possibilities)+' possible');
}
function rangeLine(container,b,d) {
  const max=Math.min(result.sums.rows[b.r],result.sums.cols[b.c]);
  const min=Math.max(0,result.sums.rows[b.r]+result.sums.cols[b.c]-result.sums.total);
  const strip=node('div',null,'strip');
  const bins=Math.min(28,max-min+1);
  for(let i=0;i<bins;i++){
    const lower=min+Math.floor(i*(max-min+1)/bins),upper=min+Math.floor((i+1)*(max-min+1)/bins)-1;
    const dot=node('i',null,lower<=b.high.value&&upper>=b.low.value?'here':'');
    dot.title=range(lower,upper);strip.append(dot);
  }
  strip.setAttribute('aria-hidden','true');
  const endpoints=node('div',null,'rangefoot');
  endpoints.append(node('span',val(min)),node('span',tr('仅看合计时的范围','Bounds from totals alone')),node('span',val(max)));
  container.append(strip,endpoints);
}
function renderResult(){
  const b=result.results[chosen],d=result.decisions[chosen];
  const focus=wipe('focus'),summary=wipe('summary'),prop=wipe('proposal');
  summary.className='';
  const count=result.results.length, nf=result.failures.length;
  if(count>1) {
    focus.append(node('span',tr('未达标 '+nf+' / '+count+' · 选择要检查的格子',nf+' of '+count+' below target · inspect a cell')));
    const s=node('select'); s.setAttribute('aria-label',tr('目标格','Target cell'));
    result.results.forEach((x,i)=>s.append(option((x.possibilities<k?'! ':'✓ ')+focusText(x),i)));
    s.value=chosen;s.onchange=()=>{chosen=Number(s.value);draw();};focus.append(s);
  } else focus.append(node('strong',count?cell(b.r,b.c):tr('待标记','Select a target')));
  if(!b) {
    summary.className='unset';
    summary.append(node('h3',tr('请先选出要保护的格子','Mark a count to protect')));
    prop.append(node('p',tr('在原表选“保护”，再点一个或多个数。没有标记时无法判断。','In Edit masks, choose Protect and click one or more counts. With no targets, no check is possible.')));
    prop.append(button(tr('开始标记','Mark cells'),'btn',()=>{tool='p';setView(0);}));
    return;
  }
  const exact=b.possibilities===1,passes=b.possibilities>=k;
  const title=exact?tr('仍能算出原数','Exactly recoverable'):passes?tr('本格达到所选数量','Meets the selected count'):tr('取值少于目标','Too few possible values');
  summary.className=passes?'ok':exact?'':'mild';
  const line=node('div',null,'scoreline');line.append(node('span',passes?'✓':'!','signal'),node('strong',title));summary.append(line);
  const value=node('div',null,'val'),r=range(b.low.value,b.high.value);
  value.append(node('b',r,r.length>9?'long':''),node('span',tr('共 '+val(b.possibilities)+' 种可能',val(b.possibilities)+(exact?' possible value':' possible values'))));
  summary.append(value);
  rangeLine(summary,b,d);
  const text={
    bridge:tr('两组遮盖格只在这一个位置相连。把相关行、列的剩余计数相减，就能算出它。','This cell is the only link between two groups. Subtract their remaining column counts from the remaining row counts.'),
    zero:tr('替换方案需要从数量为零的格子里再减去一些。两个方向都行不通。','A change in either direction would drive a zero below zero, even though the masked cells form a loop.'),
    ceiling:tr('只看公开合计，这一格也最多有 '+d.ceiling+' 种可能。','Even hiding every body cell leaves at most '+d.ceiling+' possible values.'),
    narrow:tr('仍有多个解，但少于你设置的 '+k+' 种。','The count can vary but has fewer than '+k+' possible values.'),
    varied:tr('从最小值到最大值，每个整数都符合当前公开信息。请分别看两端的完整示例。','Every integer in this range fits the visible counts and totals. Compare the two endpoint tables.')
  };
  if(isOriginal('bridge'))text.bridge=tr('北站和东站遮住了 31 件。纸张和玻璃两列遮住了 29 件。两者相差的 2 件只能是东站木料。','North and East hide 31 items. Paper and Glass hide 29. The difference of 2 must be East Wood.');
  summary.append(node('p',text[d.rule]));
  const status=proposal.status;
  if(status==='found'){
    const n=proposal.added.length;
    const places=proposal.added.map(([i,j])=>cell(i,j)).join(chinese?'、':' / ');
    prop.append(node('h3',tr('再遮 '+n+' 格可以达标','One option for the whole table')));
    prop.append(node('p',places));
    const predicted=proposal.after.results[chosen];
    if(predicted)prop.append(node('p',tr('选中格的范围将变为 ','Selected range would be ')+range(predicted.low.value,predicted.high.value)));
    prop.append(button(tr('试用方案  →','Try '+n+' extra mask'+(n>1?'s':'')+'  →'),'btn',()=>{
      const add=proposal.added;
      change(mark(data,add,'x'),[b.r,b.c],add);
      say(tr('已增加辅助遮盖，可撤销。','Extra masks applied. Undo to compare.')+'  '+places);
    }));
  } else if(status==='already'){
    prop.append(node('h3',tr('所有目标格均达到所选数量','Every target meets this threshold')));
    prop.append(node('p',tr('仅供复核。还要检查其他已发报表、外部约束和分组名称。','Check prior releases, external constraints and labels before sharing.')));
    prop.append(button(tr('对比最小值与最大值  →','Compare endpoint tables  →'),'btn',()=>{setView(view===2?3:2);$('grid').scrollIntoView({block:'nearest'});}));
  } else {
    const title=status==='margins'?tr('需要调整合计或分组','Revisit groups or margins'):status==='limit'?tr('本次搜索已达上限','Search budget reached'):tr('再遮一两格仍不够','No one- or two-mask fix');
    const desc=status==='margins'?cell(...proposal.at)+tr(' 受行列合计限制，继续遮格也无效。请考虑合并类别。',' cannot meet the goal under these totals. Consider regrouping.'):status==='limit'?tr('还没查完所有组合，不能断定无解。可以手动增补遮盖。','Some combinations remain unchecked. You can mask more cells by hand.'):tr('可以手动遮盖更多格，或重新设计分组。','Try more masks manually, or regroup the data.');
    prop.append(node('h3',title),node('p',desc));
  }
}
function renderNotes() {
  const b=result.results[chosen],d=result.decisions[chosen],rule=d.rule;
  $('ruleBadge').textContent=rule.toUpperCase();
  const box=wipe('math');
  box.append(node('h3',tr(...ruleNames[rule])));
  if(b){
    if(d.proof){
      const p=d.proof, list=xs=>xs.length?xs.join(chinese?'、':', '):tr('无','none');
      const rr=p.rows.map(i=>name(data.rows[i])), cc=p.cols.map(j=>name(data.cols[j]));
      box.append(node('p',tr('暂时去掉目标格，看从它所在行沿遮盖格能连接到哪些行列。把这些行列的合计分别减去已公开的数。','Set the target aside. Starting at its row, follow the other masks. Subtract the printed counts from the totals for the rows and columns you reach.')));
      box.append(node('code',tr('行  ','Rows  ')+list(rr)+'\n'+val(p.rowSum)+' − '+val(p.printedRows)+' = '+val(p.rowSum-p.printedRows)+'\n'+
        tr('列  ','Columns  ')+list(cc)+'\n'+val(p.colSum)+' − '+val(p.printedCols)+' = '+val(p.colSum-p.printedCols)+'\n\n'+
        cell(b.r,b.c)+'  =  '+val(p.rowSum-p.printedRows)+' − '+val(p.colSum-p.printedCols)+'  =  '+val(p.value)));
      box.append(node('p',tr('相减时，组内每个遮盖数都抵消了，只剩目标格。','Every internal mask cancels in the subtraction. Only the target remains.')));
    }
    const a=data.values[b.r][b.c];
    box.append(node('p',tr('原数为 '+val(a)+'，最多可减 '+val(a-b.low.value)+'，最多可增 '+val(b.high.value-a)+'。','Original '+val(a)+'. Largest decrease '+val(a-b.low.value)+'. Largest increase '+val(b.high.value-a)+'.')));
    box.append(node('p',tr('在最小值和最大值示例中，逐格对照所有公开数，再加一次各行各列。两张表分别说明两个端点都能达到。','Compare printed counts and recompute the margins on the Minimum and Maximum tabs. The two complete tables witness the endpoints.')));
    box.append(node('p',tr('每次改一个数，都得在别处补回来。程序把这些调整写成整数网络流，再独立核对两端的表和限制流量的割。不同保护格的端点不一定能同时达到。','A changed count must be balanced elsewhere. Integer flows encode those shifts. A separate checker verifies each endpoint table and a cut bounding the shift. Endpoints for different cells may not coexist.')));
  } else box.append(node('p',tr('选定一个要保护的数，才能计算取值范围。','Select a target before computing a range.')));
  const ev=wipe('knolo'),rec=REFERENCE.records.find(x=>x.rule===rule);
  ev.append(node('h3',tr('参考规则','Reference rule')+' · '+rec.card));
  ev.append(node('p',tr('页面按当前判断选取参考卡片。下列回执来自固定的公开示例，证明当时查询了哪条规则。你的表格留在浏览器里，回执没有验证你的数据。','This page selects a rule for the current diagnosis. The saved receipt identifies a reference query, not the correctness of this table. Your counts stay in the browser.')));
  ev.append(node('code',rec.query+'\n'+rec.receiptId+'\n'+REFERENCE.pin.stateRoot));
  const parts=REFERENCE.cards[rule].split(/\n\n+/);
  ev.append(node('h3',tr('英文规则卡原文 · ','')+parts[0].replace(/^# /,'')));
  for(const paragraph of parts.slice(1))ev.append(node('p',paragraph));
  ev.append(node('p',tr('在源码包中运行 npm run verify 可离线重放已存回执，需先安装锁定的依赖。','After installing the locked dependencies, use npm run verify in the source package to replay the stored receipts offline.')));
}
function draw() {
  document.documentElement.lang=chinese?'zh-CN':'en';
  document.title=tr('合计泄露检查','Table disclosure review')+' · Margin Check';
  document.querySelectorAll('[data-l]').forEach(e=>e.textContent=tr(...words[e.dataset.l]));
  $('language').textContent=tr('EN','中文');
  document.querySelectorAll('[data-close].close').forEach(b=>b.setAttribute('aria-label',tr('关闭','Close')));
  const picks=wipe('picks');
  for(let i=0;i<examples.length;i++){
    const bt=button(tr(...aNames[i]),'',()=>start(examples[i]),base.id===examples[i].id);
    bt.prepend(node('span','0'+(i+1),'mono'));picks.append(bt);
  }
  if(customData)picks.append(button(tr('我的表格','My table'),'',()=>start(customData),base===customData));
  $('goal').value=String(k);
  renderGrid();renderResult();renderNotes();
}
for(let i=2;i<=50;i++)$('goal').append(option(i,i));
$('goal').onchange=()=>{
  const b=result.results[chosen]; k=Number($('goal').value);recompute(b&&[b.r,b.c]);say();draw();
};
$('undo').onclick=()=>{
  if(!historyStack.length)return;
  const before=historyStack.pop();
  data=before.data;justAdded=before.justAdded;view=0;recompute();chosen=before.chosen;say();draw();
};
$('reset').onclick=()=>start(base);
$('language').onclick=()=>{chinese=!chinese;say();draw();};
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('custom').onclick=()=>{
  $('csv').value=sourceCSV(data);$('file').value='';$('error').textContent='';
  $('importDialog').showModal();
};
$('importDialog').onclose=()=>{version++;$('file').value='';$('csv').value='';$('take').disabled=false;};
$('file').onchange=async e=>{
  const token=++version,file=e.target.files[0]; if(!file)return;
  $('take').disabled=true;$('error').textContent='';$('csv').value='';
  try{
    if(file.size>65536)throw new Error('size');
    const contents=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
    if(version===token)$('csv').value=contents;
  } catch(err){if(version===token)$('error').textContent=tr(...(errors[err.message]||errors.file));}
  finally{if(version===token)$('take').disabled=false;}
};
$('take').onclick=()=>{
  try {
    const s=$('csv').value;
    if(new TextEncoder().encode(s).length>65536)throw new Error('size');
    const doc=parseCSV(s);
    customData=doc;start(doc);$('importDialog').close();
  }catch(err){$('error').textContent=tr(...(errors[err.message]||errors.file));}
};
$('export').onclick=()=>{
  $('preview').textContent=draftCSV(data,k);
  $('exportDialog').showModal();
};
$('save').onclick=()=>{
  const raw=draftCSV(data,k);
  const url=URL.createObjectURL(new Blob([raw],{type:'text/csv;charset=utf-8'}));
  const a=node('a'); a.href=url;a.download='masked-draft.csv';document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
  $('exportDialog').close();
};
$('exportDialog').onclose=()=>{$('preview').textContent='';};
$('help').onclick=()=>{
  const container=wipe('instructions');
  const lines=chinese?[
   ['1  在原表标记','橙色是要检查的格子，斜纹是一起遮住的辅助格。选择“公开”可去掉遮盖。保留原数，用来核对合计。'],
   ['2  逐格看取值','设定每个目标格至少应有多少个可能的整数值。默认的 3 只作演示。检查所有公开数和全部行列合计不变时，每个格子能取哪些值。'],
   ['3  试用方案再复核','按行优先的顺序查找增加一格、两格的方案，最多计算 4,000 次目标格范围。先试新增数量少的。可撤销，也可手动改标记。切换案例会重置当前修改。'],
   ['适用范围','仅限完整、互斥分组的非负整数表，且所有行列合计均公开。不能判断多表联结、阈值规则、已知空格、四舍五入或跨期推断。这里只测可行值个数，不提供隐私合规结论。'],
   ['数据留在本机','本文件没有联网功能，不写入浏览器存储。不要公开原表、验证示例或此页的截图。需要分享时，先看遮盖草稿，再检查标签和关联报表。']
  ]:[
   ['1  Mark the private table','Orange cells are the targets. Hatched cells are also masked. Choose Show to remove masks. Retain the true counts for all cells.'],
   ['2  Review each target','Set a minimum number of possible integers per target. Three is an example. All printed counts and both margins stay fixed.'],
   ['3  Compare before release','The search tries one extra mask, then pairs, in row-major order. It stops after 4,000 target evaluations. Use Undo to compare or edit by hand. Changing examples resets edits.'],
   ['Scope','One complete, nonnegative integer table with disjoint groups and all row and column totals public. External knowledge, known zeros, rounding, selection rules, linked or earlier releases are outside the model. This is not a privacy certification.'],
   ['Local by design','No networking or browser storage. Keep private inputs, witnesses and review screenshots to yourself. Check the draft and labels before sharing.']
  ];
  for(const [h,p] of lines)container.append(node('h3',h),node('p',p));
  $('helpDialog').showModal();
};
start(examples[0]);
