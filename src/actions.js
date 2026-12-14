let confirmAction=null,pickedModel=[],inline=null,writing=null
function hide(){
 if(busy){busy.abort();busy=null;controls()}
 pop.hidden=true;pop.replaceChildren();activeMenu=''
 dialog.hidden=true;dialog.replaceChildren()
 confirmAction=null
}
function flow(title,body,action='',fn=null,wide=false,extra=''){
 hide();notice('')
 dialog.innerHTML='<div class="head"><h2 id="dialogTitle">'+E(title)+'</h2>'+ib('dismiss','返回','x')+'</div><div class="body">'+body+'</div>'+
  (action?'<footer>'+extra+btn('dismiss','取消')+btn('apply',E(action),'','primary')+'</footer>':'')
 dialog.hidden=false;confirmAction=fn
 dialog.querySelector('[autofocus]')?.focus({preventScroll:true})
}
function menu(name,html){
 const same=activeMenu===name&&!pop.hidden
 hide();notice('')
 if(same)return
 activeMenu=name;pop.hidden=false;pop.innerHTML=html+ib('dismiss','返回','x')
 pop.scrollTop=0
}
const choice=(v,l,set)=>`<option value="${E(v)}" ${v===set?'selected':''}>${E(l)}</option>`
const opts=(d,k)=>Object.entries(d).map(([v,l])=>choice(v,Array.isArray(l)?l[0]:l,k)).join('')
function quick(){
 menu('add',btn('new','写笔记','pen-line')+(picked().length===1?btn('block','续写','plus'):'')+
  btn('paste','粘贴回答','quote')+btn('help','操作说明','circle-help'))
}
function nodeMenu(id){
 const n=node(id);if(!n)return
 if(sel.length!==1||sel[0].id!==id)select([{id}])
 menu('node',btn('block','续写','plus')+btn('split','拆分','split')+btn('copy','复制','copy')+btn('lineage','来历','history')+
  (g.nodes.length>1?btn('writeback','更新笔记','git-merge'):'')+
  (host?btn('carry','带回对话','corner-up-left'):'')+
  (host&&n.messageId?btn('origin','回到原答','arrow-up-right'):'')+
  ib('remove','删除','trash-2','danger'))
}
function help(){
 flow('从一句话开始',`<p>点标题，接着这条笔记提问。点一段或划选几个字，只带上选中的部分。点输入框里的「带上」核对发给 AI 的文字。</p>
 <div class="pad"><b>试着点一下实线</b><p>箭头指向后来的一步。点断后变虚线，以后不再沿这条线取上文。再次点击就能接回。已写下的字仍会保留。</p></div>
 <p>拖动标题移动笔记。从右侧圆点拖向另一条笔记可以连线。双击内容修改，双击空白新建。</p>
 <p>在空白处拖出选框，或按住 Shift 多选。合写会生成草稿，成组只改变摆放。按空格拖动平移，滚轮缩放，F 看全图，Esc 退回。</p>
 <p>输入 / 查看快捷操作。${host?'右上角 × 回到原对话。':'浏览器版支持本地操作，提问可复制到你常用的 AI。'}从左上角画布名进入工作区。</p>`)
}
function add(title,kind,blocks,parents,where,source){
 const loc=where||nextPoint(),n=cell(title,kind,blocks,loc.x,loc.y)
 if(source)n.source=clone(source)
 const shallow=!anc||!!source&&!source.some(r=>!r.direct)
 g.nodes.push(n);g.edges.push(...linksFor(parents,n.id,shallow));sel=[{id:n.id}];anc=true
 return n
}
function contents(rows){return rows.map(r=>r.parts.map(p=>p.text).join('\n')).join('\n\n')}
function editNode(n,at=null,appending=false,prefill=null,review=false){
 hide()
 if(!n)return writeFrom(at)
 if(review)return change('已定稿',()=>{later(n);n.kind='final'})
 if(appending){
  if(prefill)return change('已补充',()=>{later(n);n.parts.push(prefill);avoidOverlap(n)},{focus:true})
  return writeFrom(null,n)
 }
 inlineEdit(n,sel.find(x=>x.id===n.id)?.part||n.parts[0].id)
}
function writeFrom(at,n){
 writing={at,id:n?.id};mode='note';controls()
 input.placeholder=n?'给「'+clip(n.title,12)+'」补充一句…':'直接写下想法…'
 input.focus()
}
function inlineEdit(n,partId,property='text'){
 if(inline)finishEdit()
 if(view.z<.68)reveal(n,true)
 const el=elOf(n)
 const p=partId&&n.parts.find(x=>x.id===partId)
 const edit=p?el?.querySelector('[data-part="'+partId+'"] '+(property==='label'?'.attribute':'span')):el?.querySelector('h2')
 if(!edit)return notice('请先展开这组笔记')
 hide();notice('')
 inline={n,p,edit,property}
 edit.setAttribute('contenteditable','plaintext-only')
 edit.setAttribute('role','textbox')
 edit.classList.add('direct')
 edit.focus({preventScroll:true})
 const range=document.createRange();range.selectNodeContents(edit);range.collapse(false)
 const s=textSelection();s.removeAllRanges();s.addRange(range)
}
function finishEdit(cancel=false){
 if(!inline)return
 const {edit,n,p,property}=inline;inline=null
 const value=edit.innerText.trim(),old=p?p[property]:n.title
 edit.removeAttribute('contenteditable');edit.removeAttribute('role');edit.classList.remove('direct')
 if(cancel||old===value||(!value&&property!=='label'&&(!p||n.parts.length===1))){edit.textContent=old;draw();return}
 if(!value&&property!=='label'&&g.edges.some(e=>e.from===n.id&&e.parts?.includes(p.id))){
  edit.textContent=old;return notice('这段文字有单独的引用，已保留原文')
 }
 if(value.length>(p?50000:180)){edit.textContent=old;return notice('文字过长，已保留原文')}
 change('已保存',()=>{
  later(n)
  if(!p)n.title=value
  else if(property==='label')p.label=clip(value,80)
  else if(!value)n.parts=n.parts.filter(x=>x!==p)
  else p.text=value
  sel=[{id:n.id}];anc=true
 })
}
on(root,'focusout',e=>{if(e.target===inline?.edit)finishEdit()})
on(root,'input',e=>{if(e.target===inline?.edit)draw()})
function avoidOverlap(n){
 const el=elOf(n)
 if(!el)return
 const probe=document.createElement('div')
 probe.style.cssText='position:absolute;visibility:hidden';probe.innerHTML=card(n);world.appendChild(probe)
 const delta=probe.firstChild.offsetHeight-el.offsetHeight;probe.remove()
 if(delta>0)for(const next of g.nodes)if(next.y>n.y&&Math.abs(next.x-n.x)<W+12)next.y+=delta
}
function lineage(n){
 const inputEdges=g.edges.filter(e=>e.to===n.id)
 const predecessors=inputEdges.map(e=>`<div class="flex">${btn('jump:'+e.from,E(clip(node(e.from).title,18)+(e.shallow?' · 仅此条':'')),'corner-up-left','linkText')}${btn('cut:'+e.id,e.cut?'接回上文':'断开上文',e.cut?'link':'unlink')}</div>`).join('')
 const history=(n.history||[]).map((v,i)=>`<details><summary>第 ${v.rev} 版　${E(clip(v.title,18))}</summary><div class="pad">${E(v.parts.map(x=>x.text).join('\n'))}</div>${btn('restore:'+n.id+':'+i,'恢复为新版','history')}</details>`).reverse().join('')
 flow('来源与历史',`<b>${E(n.title)}</b><p>第 ${n.rev} 版　${day(n.time)} 创建</p>
 ${n.prompt?'<p>问题　'+E(n.prompt)+'</p>':''}
 ${predecessors||'<p>这条内容没有接入上文。</p>'}
 ${n.original?'<details><summary>摘录原文</summary><p>'+E(n.original)+'</p></details>':''}
 ${n.source?.length?'<details><summary>当时使用的文字</summary>'+rowList(n.source)+'</details>':''}${history}`)
}
function merge(){
 if(!sel.length)return
 const rows=Logic.resolve(g,sel,false)
 const title=clip(rows.map(r=>r.whole?r.title:r.parts[0].text).join(' · '),32)
 change('已合写，原文保留',()=>{
  add(title,'draft',rows.flatMap(r=>r.parts.map(b=>({...b,id:uid()}))),sel,null,rows)
 },{focus:true})
}
function split(){
 const n=picked()[0];if(!n)return
 const rows=Logic.resolve(g,sel,false)
 const list=rows.flatMap(r=>r.parts.map(p=>p.text))
 let arr=list.length>1?list:list[0]?.split(/\n+|(?<=[。！？!?；])/u).map(x=>x.trim()).filter(Boolean)
 if(arr?.length<2)arr=list[0]?.split(/(?<=[，、,])/u).filter(Boolean)
 if(!arr||arr.length<2)return notice('选中的内容只有一句，先选整条笔记试试')
 if(arr.length>30)return notice('请只选要拆出的部分')
 const parents=sel.slice(),loc=nextPoint()
 change('已拆分，原文保留',()=>{
  const made=arr.map((s,i)=>add(clip(s,14),'note',[s],parents,vacant(loc.x,loc.y+i*246),rows))
  sel=made.map(m=>({id:m.id}));anc=false
 },{fit:true})
}
function rowList(rows){
 return rows.map((r,i)=>`<div class="pad"><b>${i+1}　${E(r.whole?r.title:'选中的文字')}</b><p>${E(r.parts.map(Logic.line).join('\n'))}</p></div>`).join('')
}
function context(){
 const rows=resolve()
 flow('这次要带上什么？',`<p>${rows.length? '下次提问会附上以下文字。':'这次不附带任何笔记。'}断线不会删掉成稿里已经写下的内容。</p>
 ${sel.some(s=>!s.part)?btn('anc',anc?'只带所选':'沿实线带上上文','git-branch','linkText'):''}${rowList(rows)}`)
}
function removeSelected(){
 const ids=picked().map(n=>n.id),partial=sel.some(x=>x.part)
 if(!ids.length)return
 if(partial){if(sel.length===1)return editNode(node(ids[0]));return notice("选中的是局部内容，请双击编辑，或选中整条笔记再删除")}
 flow('删除 '+ids.length+' 条完整笔记？','<p>所选笔记和相连的线都会移除，其他笔记已保存的出处仍保留。</p>','确认删除',()=>change('已删除',()=>{
  g.nodes=g.nodes.filter(n=>!ids.includes(n.id));g.edges=g.edges.filter(e=>!ids.includes(e.from)&&!ids.includes(e.to))
  for(const a of g.groups)a.members=a.members.filter(id=>!ids.includes(id))
  g.groups=g.groups.filter(a=>a.members.length>1);sel=[]
 }))
}
function bundle(name=''){
 const ids=picked().map(n=>n.id)
 if(ids.length<2)return notice('请选择两条以上的笔记')
 change('已成组',()=>{
  for(const a of g.groups)a.members=a.members.filter(id=>!ids.includes(id))
  g.groups=g.groups.filter(a=>a.members.length>1)
  g.groups.push({id:uid(),title:name||clip(node(ids[0]).title,16),members:ids,folded:false})
 },{fit:true})
}
function arrange(by){
 const nodes=by==='tidy'?picked():g.nodes.slice()
 if(!nodes.length)return
 const cols=new Map()
 const sorted=nodes.slice().sort((a,b)=>a.time-b.time)
 for(const n of sorted){
  const col=by==='kind'?(n.role||kinds[n.kind][0]):by==='tidy'?0:1+Math.max(-1,...g.edges.filter(e=>e.to===n.id).map(e=>node(e.from)._level??-1))
  if(!cols.has(col))cols.set(col,[])
  if(by==='time')n._level=col
  cols.get(col).push(n)
 }
 for(const n of nodes)delete n._level
 let x=by==='tidy'?Math.min(...nodes.map(n=>n.x)):0
 const moves=new Map()
 for(const list of cols.values()){
  const heights=list.map(n=>rect(n).h+90)
  let y=by==='tidy'?Math.min(...nodes.map(n=>n.y)):-heights.reduce((a,b)=>a+b,0)/2
  for(let i=0;i<list.length;i++){moves.set(list[i].id,{x,y});y+=heights[i]}
  x+=W+112
 }
 change('已重新排列',()=>{
  g.groups.forEach(a=>a.folded=false)
  nodes.forEach(n=>Object.assign(n,moves.get(n.id)))
 },{fit:true})
}
function findNode(){
 flow('回到某一条笔记','<input id="query" placeholder="搜索标题、原文或类别" autofocus><div class="list" id="results"></div>')
 const query=$('#query')
 query.oninput=()=>{
  const term=query.value.trim().toLowerCase()
  const items=g.nodes.filter(n=>[n.title,n.role,n.prompt,kinds[n.kind][0],...n.parts.flatMap(p=>[p.label,p.text])].join('\n').toLowerCase().includes(term))
  $('#results').innerHTML=items.reverse().map(n=>btn('jump:'+n.id,E(clip(n.title,32)),kinds[n.kind][1])).join('')||'<p>没有找到匹配的笔记</p>'
 };query.oninput()
}
function jump(id){
 const n=node(id);if(!n)return
 if(groupFor(id)?.folded){groupFor(id).folded=false;paint()}
 const position=locationRecord();select([{id}]);reveal(n,true);prior=position;navigationHint();save();board.focus({preventScroll:true})
}
function contentOf(n){return n.title+'\n\n'+n.parts.map(Logic.line).join('\n\n')}
async function copyText(text){
 try{await navigator.clipboard.writeText(text);notice('已复制')}
 catch{flow('可选中后复制','<textarea readonly rows="6">'+E(text)+'</textarea>');$('#flow textarea').select()}
}

function validated(data){
 if(!data||typeof data.title!=='string'||data.title.length>200||!Logic.valid(data)||data.edges.some(e=>e.label!=null&&typeof e.label!=='string'))throw Error()
 const members=data.groups.flatMap(a=>a.members);if(new Set(members).size!==members.length||data.groups.some(a=>!a.members.length))throw Error()
 for(const n of data.nodes){
  if(n.role!=null&&typeof n.role!=='string'||n.prompt!=null&&typeof n.prompt!=='string'||n.parts.some(p=>p.label!=null&&typeof p.label!=='string'))throw Error()
  if(typeof n.kind!=='string'||!Object.hasOwn(kinds,n.kind)||!n.parts.every(p=>Object.hasOwn(parts,p.type))||!Number.isFinite(new Date(n.time).getTime()))throw Error()
  if(!['blue','peach','jade','iris','gold'].includes(n.tone))delete n.tone
  if(n.history&&(!Array.isArray(n.history)||!n.history.every(v=>typeof v.title==='string'&&Array.isArray(v.parts)&&v.parts.every(p=>typeof p.text==='string'&&/^[a-zA-Z0-9_-]+$/.test(p.id)&&Object.hasOwn(parts,p.type))&&Object.hasOwn(kinds,v.kind)&&Number.isInteger(v.rev))))throw Error()
  if(n.source&&(!Array.isArray(n.source)||!n.source.every(r=>Array.isArray(r.parts)&&r.parts.every(p=>typeof p.text==='string'))))throw Error()
 }
 return data
}
async function download(){
 if(!window.showSaveFilePicker)return notice('请用桌面版 Chrome 或 Edge 选择保存位置')
 try{
  const file=await window.showSaveFilePicker({suggestedName:'GitBrain.json',types:[{description:'GitBrain',accept:{'application/json':['.json']}}]})
  const stream=await file.createWritable()
  await stream.write(JSON.stringify({version:1,board:g}));await stream.close()
  notice('已另存到所选文件')
 }catch(e){if(e.name!=='AbortError')notice('保存失败，请选择可写的非系统盘目录')}
}
on($('#file'),'change',async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
  if(file.size>12000000)throw Error()
  const obj=JSON.parse(await file.text())
  if(obj.version!==1)throw Error()
  replaceBoard(validated(obj.board))
 }catch{notice('无法读取这个文件，请选择画布保存的 JSON 副本')}
})
function replaceBoard(next){
 const swap=()=>{
  visited=true;change('已切换画布',()=>{g=next;sel=next.nodes.length?[{id:next.nodes.at(-1).id}]:[];anc=true;prior=null;mode=host||next.nodes.length?'ask':'note'},{fit:true})
  if(g.nodes.length&&view.z<.55)reveal(g.nodes.at(-1),true)
 }
 if(g.nodes.length&&(!g.example||undo.length))flow('切换到「'+next.title+'」？','<p>切换会替换当前画布。可以立即撤销，想长期保留请先下载。</p>','切换',swap,false,btn('download','下载当前画布','download'))
 else swap()
}
function boardMenu(){
 menu('boards',btn('blank','新画布','plus')+btn('rename','改名','pencil')+
  btn('shelf','工作区','folder')+btn('upload','打开','upload')+btn('download','另存为','download')+
  btn('example','天空','activity')+btn('transformer','注意力','layers'))
}
function paste(asked='',rows=resolve(),parents=clone(sel)){
 flow('粘贴问答',`<label>问题或标题<input id="caption" value="${E(clip(asked,160))}" maxlength="160" placeholder="可以不填"></label><label>回答<textarea autofocus rows="6" id="reply"></textarea></label>`,
 '放到画布',()=>{
  const text=$('#reply').value.trim(),title=$('#caption').value.trim()||'对话摘录'
  if(!text)return notice('请粘贴要保留的回答')
  change('已加入这次回答',()=>{add(title,'clip',[text],parents,null,rows);input.value=''}, {focus:true})
 })
}
function localCommand(text){
 const s=text.trim().replace(/^[/／]/,'')
 if(/^(合并|合写|融合)(笔记|选中内容)?$/.test(s)&&sel.length){merge();return true}
 if(/^(拆分|分割)(笔记)?$/.test(s)&&sel.length){split();return true}
 if(/^(成组|分组)$/.test(s)){bundle();return true}
 if(/^(按时间整理|整理|按类别整理)$/.test(s)){arrange(s==='按类别整理'?'kind':'time');return true}
 if(/^(全图|总览)$/.test(s)){fit();return true}
 const m=s.match(/^(?:给(?:这条|选中|当前)(?:笔记|节点)?|帮我)?(?:添加|加一条|增加|新增|加一个|加)(?:一条|一个)?(正文|引用|待办|公式|小标题|占比图|清单|组件)[：:\s]*(.*)$/s)
 if(m&&m[2]?.trim()&&picked().length===1&&!host){
  const k=Object.keys(parts).find(k=>parts[k]===m[1])||(m[1]==='清单'?'todo':'text')
  editNode(picked()[0],null,true,part(m[2]||'',k));return true
 }
 return false
}
function askPreview(question,ai=false){
 const rows=resolve(),items=clone(sel),base=revision,original=input.value
 let text=Logic.payload(rows,question)
 if(ai){
  const excerpts=rows.map((r,i)=>'['+(i+1)+'] '+(r.whole?r.title+'\n':'')+r.parts.map(Logic.line).join('\n')).join('\n\n')
  text=question+'\n\n'+excerpts+'\n\n'+Intelligence.instruction+'\n'+(rows.length?'本次恰有 '+rows.length+' 条资料，可用编号 1 到 '+rows.length+'。':'本次没有编号资料，连线两端都必须是新节点的 key。')
 }
 const hint=host?clip(question,130)+'　·　附带 '+rows.length+' 条，使用模型可能产生费用。':'网页体验不会联网调用模型。复制问题后，可以在常用的 AI 里提问，再把回答粘贴回来。'
 const id=uid()
 flow(ai?'交给 AI 整理':'在其他应用中提问',`<p>${hint}</p><details><summary>查看完整请求</summary><p id="packet">${E(text)}</p></details>${host?'<label>使用模型<select id="models" data-job="'+id+'"><option value="">正在读取…</option></select></label><p id="problem" role="status"></p>':''}`,
 host?'发送给模型':'粘贴回答',async()=>{
  if(!checkFresh(base)||busy)return
  if(!host){paste(question,rows,items);return}
  const row=pickedModel[$('#models').value]
  if(!row)return notice('请先选择一个可用的模型')
  model=row.model
  const request=busy=new AbortController()
  controls()
  $('#problem').textContent='正在等待回答…'
  const stopBtn=$('[data-cmd=apply]');stopBtn.disabled=true
  $('footer [data-cmd=dismiss]').textContent='停止'
  try{
   const result=await host.bridge.ask({provider:row.provider,model:row.model,text},request.signal)
   if(request.signal.aborted||base!==revision||busy!==request||dialog.hidden)return
   busy=null
   if(ai)proposal(result,items,rows,question)
   else change('已收到回答',()=>{
    const n=add(clip(question,100),'reply',[result],items,null,rows);n.prompt=question
    if(input.value===original)input.value=''
   },{focus:true})
  }catch(e){
   if(!request.signal.aborted&&!dialog.hidden&&$('#problem'))$('#problem').textContent=e.message||'未收到回答。原文已保留。'
  }finally{
   if(busy===request)busy=null
   stopBtn.disabled=false;controls()
  }
 },true,btn('copyPacket','复制问题','copy')+(host?btn('pasteReply','粘贴回答'):''))
 pending={question,rows,items,text}
 if(host){
  pickedModel=[]
  const target=$('#models')
  $('[data-cmd=apply]').disabled=true
  host.bridge.models().then(list=>{
   if(!target.isConnected||dialog.hidden)return
   pickedModel=list
   $('[data-cmd=apply]').disabled=!list.length
   if(!list.length)$('#problem').textContent='在 dsh 的模型设置里添加模型，或复制问题后粘贴回答。'
   target.innerHTML=list.length?list.map((m,i)=>choice(String(i),m.label,m.model===model?String(i):'-1')).join(''):'<option value="">没有可用的模型</option>'
  }).catch(e=>{if(target.isConnected&&!dialog.hidden){target.innerHTML='<option value="">模型不可用</option>';$('#problem').textContent=e.message}})
 }
}
function proposal(raw,items,rows,question){
 let plan
 try{plan=Intelligence.parse(raw,rows.length)}
 catch{
  if(!/^(?:\s*\x60\x60\x60(?:json)?\s*)?\s*[\[{]/i.test(raw)){
   change('已收到回答',()=>{add(clip(question,70),'draft',[raw],items,null,rows);input.value=''},{focus:true})
   return
  }
  return flow('没能把回答放到画布上','<p>这次回答里有无法确认的连接，原来的笔记没有改动。</p><details><summary>查看返回的文字</summary><p>'+E(raw)+'</p></details>')
 }
 grow(plan,items,rows,question)
}
function submit(){
 visited=true;navigationHint()
 if(busy)return busy.abort()
 const text=input.value.trim()
 if(!text)return input.focus()
 if(!host&&mode==='ask'&&isOpening()&&/^(那|为什么|傍晚|日落|太阳|天空|晚霞|怎么|日落时|到了).{0,10}(日落|傍晚|晚霞|变红|偏红|红色).{0,10}[?？。]?$/.test(text)){input.value='';return skyExample()}
 if(mode!=='note'&&localCommand(text)){input.value='';save();return}
 if(mode==='note'){
  const target=writing?.id&&node(writing.id)
  if(target){
   const value=part(text)
   change('已保存',()=>{later(target);target.parts.push(value);avoidOverlap(target);input.value='';mode='ask';writing=null},{focus:true})
   return
  }
  const list=text.split('\n'),rows=resolve()
  change('已记下',()=>{
   if(!g.nodes.length&&g.title==='新画布')g.title=clip(list[0],26)
   add(list.length>1?clip(list[0],90):'随笔','note',[list.length>1?list.slice(1).join('\n'):text],sel,writing?.at,rows);input.value='';writing=null
  },{focus:true})
 }else askPreview(text,!!host)
}
on($('#ask'),'submit',e=>{e.preventDefault();submit()})
on(input,'keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();submit()}})
on(input,'input',()=>{
 save()
 if(input.value==='/')menu('slash',btn('new','新建笔记','plus')+
  (sel.length?btn('block','续写','plus')+btn('split','拆分','split')+btn('merge','合写','git-merge'):'')+
  btn('time','按时间整理','waypoints')+btn('kind','按类别整理','layers'),input)
 else if(activeMenu==='slash')hide()
})
on(root,'click',e=>{
 const b=e.target.closest('[data-cmd]')
 if(!b){if(!pop.hidden&&!pop.contains(e.target))hide();return}

 const [k,v,z]=b.dataset.cmd.split(':'),n=picked()[0]
 if(activeMenu==='slash')input.value=''
 if(!pop.hidden&&pop.contains(b))hide()
 switch(k){
 case 'skyStart':return replaceBoard(opening())
 case 'sky':return skyExample()
 case 'got':visited=true;navigationHint();save();return
 case 'backView':return backView()
 case 'dismiss':return hide()
 case 'apply':return confirmAction?.()
 case 'boards':return boardMenu()
 case 'exit':return leaveCanvas()
 case 'help':return help()
 case 'find':return findNode()
 case 'undo':case 'redo':return travel(k==='undo')
 case 'example':case 'transformer':case 'blank':return replaceBoard(k==='blank'?blank():k==='transformer'?sample(true):opening())
 case 'rename':return flow('画布名称','<input id="caption" maxlength="72" autofocus value="'+E(g.title)+'">','保存',()=>{const title=$('#caption').value.trim();if(title)change('已改名',()=>g.title=title)})
 case 'download':return download()
 case 'shelf':return shelf()
 case 'load':return loadBook(v)
 case 'configure':return configure()
 case 'archive':return archive()
 case 'upload':return $('#file').click()
 case 'clear':return select([])
 case 'pick':case 'knife':case 'pan':tool=k;controls();if(tool==='knife')notice('划过实线断开上文，划过虚线接回');return
 case 'plus':case 'minus':case 'actual':zoom(k==='actual'?1:view.z*(k==='minus'?.83:1.2));save();return
 case 'fit':visited=true;prior=locationRecord();fit();save();return
 case 'mode':return menu('mode',btn('use:ask',host?'问 AI':'提问','message-circle')+btn('use:note','写笔记','pen-line'))
 case 'use':writing=null;mode=v;controls();input.focus();return
 case 'node':return nodeMenu(v)
 case 'add':return quick()
 case 'new':select([]);return editNode(null)
 case 'addTo':{
  const a=node(v),b=node(z)
  if(!a||!b)return
  return change('已补充到「'+clip(b.title,16)+'」',()=>{
   later(b);b.parts.push(...a.parts.map(p=>({...p,id:uid()})))
   b.source=[...(b.source||[]),...Logic.resolve(g,[{id:a.id}],false)]
   if(!g.edges.some(e=>e.from===a.id&&e.to===b.id))g.edges.push(wire(a.id,b.id,{shallow:true,label:'补充'}))
   sel=[{id:b.id}];anc=false;avoidOverlap(b)
  },{focus:true})
 }
 case 'approve':select([{id:v}]);return editNode(node(v),null,false,null,true)
 case 'edit':case 'block':case 'final':return editNode(n,null,k==='block',null,k==='final')
 case 'tick':return change('已更新待办',()=>{const a=node(v);later(a);const p=a.parts.find(p=>p.id===z);p.done=!p.done})
 case 'context':return context()
 case 'anc':anc=!anc;highlight();save();return context()
 case 'jump':return jump(v)
 case 'cut':return toggleEdges([v])
 case 'origin':if(!host.locate(n.messageId))notice('原答未加载，可以在来源里查看摘录');return
 case 'copy':return copyText(sel.some(x=>x.part)?contents(Logic.resolve(g,sel,false)):picked().map(contentOf).join('\n\n'))
 case 'carry':{
  const text=sel.some(x=>x.part)?contents(Logic.resolve(g,sel,false)):picked().map(contentOf).join('\n\n')
  return flow('放入 dsh 输入框？','<p>只追加以下文字，不自动发送。发送后 dsh 可能按任务执行，并使用原会话历史。</p><div class="pad"><p>'+E(text)+'</p></div>','追加到草稿',()=>{
   if(host.append(text)){hide();leaveCanvas()}else notice('无法插入，可以复制文字')
  })
 }
 case 'writeback':return writeBack(n)
 case 'lineage':return lineage(n)
 case 'restore':{
  const target=node(v),s=target.history[+z]
  return change('已恢复为新版本',()=>{later(target);Object.assign(target,{title:s.title,kind:s.kind,parts:clone(s.parts),source:s.source});sel=[{id:v}]})
 }
 case 'paste':return paste()
 case 'pasteReply':return paste(pending.question,pending.rows,pending.items)
 case 'copyPacket':return copyText(Logic.payload(pending.rows,pending.question))
 case 'follow':mode='ask';controls();input.focus();return
 case 'merge':return merge()
 case 'aiMerge':return askPreview('请把选中的材料合写为一段清晰的笔记，保留限定条件和分歧。',!!host)
 case 'split':return split()
 case 'remove':return removeSelected()
 case 'group':return bundle()
 case 'ungroup':return change('已取消分组',()=>g.groups=g.groups.filter(a=>a.id!==v))
 case 'fold':return change('',()=>{const a=g.groups.find(a=>a.id===v);a.folded=!a.folded})
 case 'layout':return menu('layout',btn('time','按时间与来源排列','git-branch')+btn('kind','按类别排列','layers')+btn('fit','查看全图','maximize'))
 case 'time':case 'kind':case 'tidy':return arrange(k)
 }
})

function writeBack(source){
 const choices=g.nodes.filter(n=>n!==source),base=revision
 const rows=Logic.resolve(g,sel,false),text=contents(rows)
 const parents=g.edges.filter(e=>e.to===source.id&&!e.cut).map(e=>e.from)
 const first=choices.find(n=>parents.includes(n.id))||choices[0]
 if(!first)return
 flow('更新另一条笔记',`<label>要改哪条笔记<select id="destination">${choices.map(n=>choice(n.id,n.title,first.id)).join('')}</select></label>
 <label>写入位置<select id="paragraph"></select></label><div class="pad" id="previous"></div>
 <label>改后内容<textarea rows="4" id="write">${E(text)}</textarea></label><p>将保留原文与出处。只在确认后写入。</p>`,
 '确认写入',()=>{
  if(!checkFresh(base))return
  const target=node($('#destination').value),p=target.parts.find(p=>p.id===$('#paragraph').value)
  const value=$('#write').value.trim()
  if(!value||p?.text===value)return notice('请先修改内容')
  change('已更新「'+clip(target.title,12)+'」',()=>{
   later(target)
   if(p)p.text=value;else target.parts.push(part(value))
   target.source=clone(rows)
   if(target.kind==='clip')target.kind='note'
   const link=g.edges.find(e=>e.from===source.id&&e.to===target.id)
   if(!link)g.edges.push(...linksFor(sel,target.id,true))
   sel=[{id:target.id}];anc=false;avoidOverlap(target)
  },{focus:true})
 },true)
 const drop=$('#paragraph')
 drop.onchange=()=>{
  const old=node($('#destination').value).parts.find(p=>p.id===drop.value)
  $('#previous').textContent=old?'原文　'+old.text:'写在最后一段之后'
 }
 $('#destination').onchange=()=>{
  drop.innerHTML=node($('#destination').value).parts.map((p,i)=>choice(p.id,(i+1)+'　'+clip(p.text,36),'')).join('')+choice('','另起一段','append')
  drop.onchange()
 }
 $('#destination').onchange()
}
