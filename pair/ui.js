// SPDX-License-Identifier: Apache-2.0
const $=id=>document.getElementById(id);
let zh=document.documentElement.lang.startsWith('zh'), demo=true, selected, report, view=2, showEnds=0;
const T=(en,cn)=>zh?cn:en;
const node=(tag,txt,cls)=>{
  const el=document.createElement(tag);
  if (txt!==undefined) el.textContent=txt;
  if (cls) el.className=cls;
  return el;
};
const names=()=>demo?[T('Bulletin','简报'),T('Appendix','附表'),T('Together','合并')]:['A','B',T('Together','合并')];
const station=label=>zh&&demo?({North:'北站',East:'东站',South:'南站',West:'西站',Paper:'纸张',Wood:'木料',Glass:'玻璃',Clay:'陶土'}[label]??label):label;
const pos=(draft,r,c)=>station(draft.rows[r])+' / '+station(draft.cols[c]);
const totalLabel=()=>T('Total','合计');
function choice(text,active,action) {
  const b=node('button',text);
  b.setAttribute('aria-pressed',String(active));
  b.onclick=action;
  return b;
}
function staticCopy(){
  $('load').hidden=!report&&!$('editor').hidden;
  $('load').setAttribute('aria-expanded',String(!$('editor').hidden));
  document.documentElement.lang=T('en','zh-CN');
  document.title=T('Margin Check · Paired releases','Margin Check · 两份表一起查');
  const labels={
    local:T('OFFLINE · NO UPLOADS','离线运行 · 本地读取'),lang:T('简体中文','English'),
    chapter:demo?T('Synthetic example  /  Two releases','合成案例  /  两次发布'):T('Local review  /  Two releases','本地核对  /  两次发布'),
    title:demo?T('Two tables give away one hidden count','两张表拼出了一个隐藏数'):T('What do both releases reveal?','两份表合起来能读出什么？'),
    dek:demo?T('The bulletin hides North Wood. The appendix hides South Paper. Both hide East Wood. See what a reader can infer from the two publications.','简报遮住了北站木料，附表遮住了南站纸张。两份都遮住了东站木料，但读者仍能算出它的数量。'):T('The comparison uses the visible counts and exact totals in your two CSVs. Each range is for one position at a time.','核对只使用两份 CSV 中的可见数值和准确合计。每个区间只说明一个位置的取值。'),
    load:$('editor').hidden?T('Check my drafts','核对我的表'):T('Close editor','收起输入区'),
    reset:T('Reset example','重置示例'),inputHeading:T('Compare two masked CSVs','对照两张已经遮盖的表'),
    inputHelp:T('Use public drafts from Margin Check. The first field is Group, the last row and column are Total. Use * for every hidden count and plain whole numbers elsewhere. Up to 12 × 12, UTF-8, 64 KiB each. Do not enter unmasked originals.','可导入 Margin Check 的公开草稿。左上角为 Group，末行末列为 Total。隐藏数一律填 *，其余填非负整数。最多 12 行、12 列数据，每份限 64 KiB，使用 UTF-8。请勿填入未遮盖的原表。'),
    la:T('A · First draft','A · 第一份草稿'),lb:T('B · Other draft','B · 第二份草稿'),
    consent:T('Both files describe exactly the same counts, population, period and categories.','我确认两份表对应同一批原始数值，统计对象、时间和分类完全相同。'),
    compare:T('Run comparison','开始核对'),matrixTitle:T('Published counts','可见数据'),
    wt:T('Inspect tables at the two endpoints','查看最小值和最大值对应的整张表'),
    witnessHelp:T('These are feasible completions. Each preserves every printed count and margin. Do not distribute them as original data.','下面展示满足可见数值和全部合计的两种可能填法。请勿把它们当成原始数据传播。'),
    pt:T('Which Knolo rule applies?','本次判断用了哪条 Knolo 规则？'),
    proofHelp:T('These are saved references for the selected position. The offline page computes the intervals locally. Run the CLI to replay the receipts. A receipt checks retrieval integrity. The arithmetic needs its own checks.','页面在本地计算区间，下面按所选位置显示预存的英文规则及回执编号。可用命令行重放回执，核实当时检索到了什么。数值正确性由单独的检验负责。'),
    note:T('One fixed table only. Other releases and external information can narrow the ranges further.','只适用于同一张固定表。额外发布记录或外部信息可能进一步缩小区间。')
  };
  for (const [id,label] of Object.entries(labels)) $(id).textContent=label;
}
function grid(table,d,witness=null) {
  table.replaceChildren();
  const header=table.createTHead().insertRow();
  for(const text of ['',...d.cols.map(station),totalLabel()]){
    const th=node('th',text); th.scope='col';th.title=text;header.append(th);
  }
  const body=table.createTBody();
  d.rows.forEach((label,r)=>{
    const tr=body.insertRow(), th=node('th',station(label));
    th.title=station(label);th.scope='row';tr.append(th);
    d.cols.forEach((_,c)=>{
      const td=tr.insertCell();
      const found=report.positions.find(x=>x.r===r && x.c===c);
      const active=found && found===selected;
      if(witness) {
        td.textContent=witness[r][c];
        if(active) td.className='spot';
        return;
      }
      const v=d.cells[r][c], label=v??'✳';
      if (!found){td.textContent=label;return;}
      const pick=choice(label,Boolean(active),()=>{
        selected=found;showEnds=found.joint?2:found.left?0:1;
        paint();
        $('matrix').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
      });
      pick.setAttribute('aria-label',pos(d,r,c)+' · '+(v??T('hidden','已遮盖')));
      if(view===2 && found.status==='newly-fixed') pick.className='risk';
      if(found.status==='printed' && v!==null) pick.className=found.left?'numB':'numA';
      td.append(pick);
    });
    tr.append(node('td',d.rowSums[r],'sum'));
  });
  const foot=table.createTFoot().insertRow();
  foot.append(node('th',totalLabel()));
  for (const v of [...d.colSums,d.total]) foot.append(node('td',v,'sum'));
}
function setStats(){
  const p=report.positions;
  const n=pred=>p.filter(pred).length;
  const data=[
    [n(x=>x.joint),T('hidden in both','两份都隐藏')],
    [n(x=>x.status==='newly-fixed'),T('newly determined','合并后才确定')],
    [n(x=>x.status==='fixed'),T('already determined','单份已可确定')],
    [n(x=>x.status==='printed'),T('printed in one','有一份直接显示')]];
  $('stats').replaceChildren();
  for(const [i,[number,label]] of data.entries()){
    const v=node('span');v.append(node('b',number,i===1&&number?'alert':''),node('span',label));$('stats').append(v);
  }
}
function paintSummary(){
  const {r,c,status,left,right,joint}=selected;
  const ranges=[left,right,joint], vs=report.views;
  $('focus').textContent=T('Selected position','选中位置');
  $('position').textContent=pos(vs[0].draft,r,c);
  const max=Math.max(1,...ranges.map((v,i)=>v?v.hi:vs[i].draft.cells[r][c]));
  $('scales').replaceChildren();
  ranges.forEach((range,i)=>{
    const lo=range?range.lo:vs[i].draft.cells[r][c], hi=range?range.hi:lo;
    const box=node('div',undefined,'scale'),legend=node('div',undefined,'labels');
    const value=lo===hi?String(lo):lo+' – '+hi;
    legend.append(node('span',names()[i]+(!range?T(' · printed',' · 已显示'):'')),node('strong',value));
    const track=node('div',undefined,'track'),span=node('span');
    span.style.left=lo/max*100+'%';
    if(lo===hi)span.className='pin';
    else span.style.width=(hi-lo)/max*100+'%';
    if(i===2)span.style.background=joint?.n===1?'#a34719':'#183831';
    track.append(span);box.append(legend,track);$('scales').append(box);
  });
  const msg=$('verdict');
  msg.className=status==='varies'?'':'warn';
  if(status==='newly-fixed')msg.textContent=T('Together the two drafts force a single value, ','两份合并后，只剩一个可能值 ')+joint.lo+T('.','。');
  else if(status==='fixed')msg.textContent=T('One draft alone already forces this value.','至少有一份草稿单独就能确定这个数。');
  else if(status==='printed')msg.textContent=T('A reader can see this number directly in one draft.','有一份表直接印出了这个数。');
  else msg.textContent=T(joint.n+' integer values remain when the drafts are read together.','合并后，这个位置还有 '+joint.n+' 个可能的整数值。');
  const f=$('formula');f.replaceChildren();
  if (joint?.proof) {
    const p=joint.proof, d=vs[0].draft;
    const line=(idx,labels,sum,printed)=>{
      f.append(node('div',idx.map(i=>station(labels[i])).join(' + ')+T(' remaining ',' 余量 ')+sum+' − '+printed+' = '+(sum-printed)));
    };
    line(p.rows,d.rows,p.rowSum,p.printedRows);
    if(p.cols.length)line(p.cols,d.cols,p.colSum,p.printedCols);
    f.append(node('b',(p.rowSum-p.printedRows)+' − '+(p.colSum-p.printedCols)+' = '+joint.lo));
  } else if (joint?.n===1) {
    f.textContent=T('A cycle of stars exists, but the nonnegative counts block both directions.','隐藏位置之间虽有循环，但两个方向都受非负约束阻挡。');
  } else if (joint) f.textContent=T('Use the endpoint tables below to check the result. A wide interval alone cannot establish that publication is safe.','可在下方对照区间两端的表格。即使区间很宽，也不能据此决定能否发布。');
  else f.textContent=T('For the hidden side, inspect its range separately.','可展开下方表格查看单独遮盖时的取值。');
  if(!ranges[showEnds]) showEnds=left?0:1;
  $('wOptions').replaceChildren();$('ends').replaceChildren();
  ranges.forEach((v,i)=>{
    if(!v)return;
    $('wOptions').append(choice(names()[i],i===showEnds,()=>{showEnds=i;paintSummary();}));
  });
  const ends=ranges[showEnds].certificate;
  for(const [title,entry] of [[T('Minimum','最小值'),ends.low],[T('Maximum','最大值'),ends.high]]) {
    const div=node('div',undefined,'scroll'),table=node('table');
    div.append(node('b',title+' · '+entry.value),table);
    grid(table,vs[showEnds].draft,entry.witness);
    $('ends').append(div);
  }
  const cards=$('cards');cards.replaceChildren();
  for(const rule of new Set(ranges.filter(Boolean).map(v=>v.rule))) {
    const ref=REF.records.find(x=>x.rule===rule);
    const which=names().filter((_,i)=>ranges[i]?.rule===rule);
    const section=node('div',undefined,'ref');
    section.append(node('b',which.join(' / ')+' · '+ref.card),node('p',REF.cards[rule].replace(/^# /,'')),node('code',ref.receiptId),node('code',REF.bundle[rule]));
    cards.append(section);
  }
  cards.append(node('code','Pack · '+REF.pin.sha256),node('code','Root · '+REF.pin.stateRoot));
}
function paint(){
  staticCopy();
  if(!report)return;
  setStats();
  $('tabs').replaceChildren(...names().map((name,i)=>choice(name,view===i,()=>{
    view=i;paint();
    $('tabs').children[i].focus({preventScroll:true});
  })));
  $('matrixHelp').textContent=T('Select a star or a highlighted count to compare its ranges.','点击星号或彩色数字，查看它在三种情况下的取值。');
  grid($('matrix'),report.views[view].draft);
  $('matrix').setAttribute('aria-label',names()[view]);
  $('key').hidden=$('verdict').hidden=!selected;
  $('key').replaceChildren();
  for (const [code,label] of [['A',T('Only in ','仅见于')+names()[0]],['B',T('Only in ','仅见于')+names()[1]],['C',T('Newly determined','合并后才确定')]]) {
    if(view!==2 && (code==='C'||(view===0)!==(code==='A')))continue;
    const line=node('span');line.append(node('i',undefined,'swatch'+code),label);$('key').append(line);
  }
  $('witness').hidden=$('proof').hidden=!selected;
  if(selected)paintSummary();
  else {
    for (const id of ['focus','scales','verdict','formula','cards','ends','wOptions']) $(id).replaceChildren();
    $('verdict').className='';
    $('position').textContent=T('All counts are printed.','两张表均已显示全部数值。');
    $('matrixHelp').textContent=T('There are no masked positions to inspect.','没有可核对的隐藏位置。');
  }
}
function problem(e){
  const keys={
    'confirm-same-table':T('First confirm that the two drafts describe the same table.','请先确认两份草稿确实来自同一张表。'),
    'different-labels':T('Row or column labels differ. Only their order may change.','行名或列名不一致。可以调整顺序，但名称须完全相同。'),
    'different-totals':T('The row or column totals differ between drafts.','两份表的行合计或列合计不一致。'),
    'different-counts':T('A count printed in both drafts has changed.','两份表的同一可见位置出现不同数值。'),
    'overfilled':T('Printed values exceed a total.','可见数字之和超过了合计。'),
    'draft-totals':T('Row totals, column totals and grand total must agree.','行合计、列合计和总计不符。'),
    'no-witness':T('Cannot find a consistent table within the supported input limits.','在允许的数值范围内，找不到满足所有约束的表。'),
    'draft-size':T('Each file must be at most 64 KiB.','每份表不超过 64 KiB。'),
    'draft-number':T('Expected * or a whole number. Check that every margin is present.','请用星号或非负整数，核对合计是否完整。'),
    'duplicate':T('Check for duplicate or reserved row and column labels.','行名或列名重复，或使用了保留名称。')
  };
  $('error').textContent=keys[e.message]||T('Check the public CSV format, dimensions, labels and UTF-8 encoding.','请检查公开草稿的格式、行列数、名称及 UTF-8 编码。');
}
let reading=0;
function discard(){
  report=selected=null;
  $('work').hidden=true;
  $('error').textContent='';
  $('witness').open=$('proof').open=false;
  for(const id of ['matrix','stats','scales','verdict','position','formula','cards','ends','wOptions']) $(id).replaceChildren();
}
function runPair(isDemo){
  discard();
  const data=[$('csvA').value,$('csvB').value];
  try{
    for(const s of data)ensure(new TextEncoder().encode(s).length<=65536,'draft-size');
    report=compare(...data,{sameTable:isDemo||$('same').checked});
    selected=report.positions.find(p=>p.status==='newly-fixed')??
      report.positions.find(p=>p.joint?.n===1)??report.positions.find(p=>p.joint)??report.positions[0];
    view=showEnds=2;
    demo=isDemo;
    $('work').hidden=false;
    $('editor').hidden=true;
    paint();
  }catch(e){discard();problem(e);$('editor').hidden=false;staticCopy();}
}
function resetExample(){
  for(const f of ['fa','fb'])$(f).value='';
  $('csvA').value=REF.a;$('csvB').value=REF.b;$('same').checked=false;
  runPair(true);
}
function dirty(){
  discard();demo=false;$('same').checked=false;staticCopy();
}
for(const cap of ['A','B']){
  const edit=$('csv'+cap),picker=$('f'+cap.toLowerCase());
  edit.oninput=()=>{picker.value='';dirty();};
  picker.onchange=async()=>{
    const file=picker.files[0];
    if(!file)return;
    dirty();edit.value='';
    reading++;
    for(const id of ['compare','load','reset','csvA','csvB','fa','fb','same'])$(id).disabled=true;
    try{
      edit.value=await readUpload(file);
    }catch(e){problem(e);}
    finally{
      reading--;
      for(const id of ['compare','load','reset','csvA','csvB','fa','fb','same'])$(id).disabled=reading>0;
    }
  };
}
$('reset').onclick=resetExample;
$('lang').onclick=()=>{zh=!zh;paint();};
$('load').onclick=()=>{
  $('editor').hidden=!$('editor').hidden;
  staticCopy();
};
$('compare').onclick=()=>runPair(false);
resetExample();
