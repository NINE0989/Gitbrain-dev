
let writingTab='related'
const block=()=>({name:'',text:'',refs:[]})
function writing(opts={}){
 const w=p.writer
 if(!w.blocks.length)w.blocks.push(block())
 const work=$('#work')
 work.innerHTML=`<div class="sheet"><article class="manuscript"><div class="subtitle">${icon('pen',16)}我的文稿 <span id="written">${wordCount(w)} 字</span><span id="saveStatus">已自动保存</span></div>
 <h1 contenteditable="plaintext-only" data-edit="title" aria-label="文稿标题" data-placeholder="未命名文稿">${esc(w.title)}</h1>
 ${w.blocks.map((v,i)=>`<section data-block="${i}"><div class="blockBar">${ib('blockMenu:'+i,'menu','段落操作')}</div>
 ${v.name||v.heading?`<h2 contenteditable="plaintext-only" data-edit="name" data-placeholder="章节标题">${esc(v.name)}</h2>`:''}
 <p contenteditable="plaintext-only" data-edit="text" aria-label="第 ${i+1} 段正文" data-placeholder="${i?'继续写作…':'从自己的判断开始写…'}">${esc(v.text)}</p>
 ${v.refs?.length?btn('refs:'+i,'来源 '+v.refs.length,'link','refs'):''}</section>`).join('')}
 <div class="row addLine">${btn('addParagraph','添加段落','plus')+btn('sectionAdd','新增章节','ordered')}</div></article></div>
 <div class="sources"></div><div class="writerFoot">${btn('right','相关思考','side')}</div>`
 const sheet=$('.sheet')
 writerPanel()
 sheet.scrollTop=w.scroll||0
 sheet.onscroll=()=>{w.scroll=sheet.scrollTop;defer()}
 if(opts.index!=null)focusBlock(opts.index,true)
 else if(!w.title&&!wordCount(w)&&!mobile())$('.manuscript h1').focus({preventScroll:true})
 else if(w.caret)restoreCaret()
 appear($('.manuscript'))
}
function refItems(){
 const nodes=p.nodes.slice(1).map(n=>({...refFor(n),type:n.kind==='thought'?'我的想法':'探索',icon:n.kind==='thought'?'pen':'branch'}))
 const ann=[...p.notes,...p.marks].filter(n=>!n.branch).map(m=>({id:m.id,title:short(m.comment||m.text,26),text:m.comment||m.text,section:m.section,annotation:m.id,type:m.comment?'想法':'高亮',icon:m.comment?'pen':'mark'}))
 const materials=p.materials.map(m=>({id:m.id,title:m.title,text:m.text||m.title,type:m.type,material:m.id,icon:'page'}))
 return [...ann,...nodes,...materials]
}
function writerPanel(){
 const el=$('.sources');if(!el)return
 app.classList.toggle('showSources',writerSide)
 const w=p.writer,links=w.blocks[w.cursor]?.refs||[]
 const items=writingTab==='source'?links:refItems()
 el.innerHTML=`<div class="row"><b class="grow">相关思考</b>${ib('right','close','收起思考栏')}</div><div class="tabs">${btn('writingTab:related','全部','',''+(writingTab==='related'?'active':''))+btn('writingTab:source','本段来源 '+links.length,'',writingTab==='source'?'active':'')}</div>
 ${items.map((v,i)=>`<div class="evidence"><small>${icon(v.icon||'quote',14)}${esc(v.type||'引用')}</small><h4>${esc(v.title)}</h4><div class="text">${esc(short(v.text,96))}</div><div class="row">${btn('trace:'+i,v.material?'查看材料':'查看原文')+(v.source?btn('onBoard:'+i,'探索'):'')+(writingTab==='source'?'':btn('cite:'+i,'引用','plus','blue'))}</div></div>`).join('')||blank(writingTab==='source'?'这段还没有关联来源':'回到阅读，划下值得保留的句子。')}
 ${btn('view:read','回到阅读','book','plain')}`
}
function currentSources(){return writingTab==='source'?(p.writer.blocks[p.writer.cursor]?.refs||[]):refItems()}
function focusBlock(i,toEnd=false){
 const w=p.writer
 w.cursor=clamp(i,0,w.blocks.length-1)
 const el=$('[data-block="'+w.cursor+'"] p')
 if(!el)return
 if(mobile()){closed=true;writerSide=false;app.classList.add('closed')}
 el.scrollIntoView({block:'center'});el.focus({preventScroll:true})
 if(toEnd){const s=getSelection();s.selectAllChildren(el);s.collapseToEnd()}
 writerPanel()
}
function rememberCaret(){
 if(p?.view!=='write')return
 const el=document.activeElement
 if(!el?.matches('.manuscript [data-edit]'))return
 const s=getSelection();if(!s?.rangeCount||!el.contains(s.focusNode))return
 const r=document.createRange();r.selectNodeContents(el);r.setEnd(s.focusNode,s.focusOffset)
 const w=p.writer
 w.caret={i:w.cursor,field:el.dataset.edit,at:r.toString().length};defer()
}
document.addEventListener('selectionchange',rememberCaret)
function restoreCaret(){
 const w=p.writer,c=w.caret;if(!c)return
 const el=$(c.field==='title'?'.manuscript h1':'[data-block="'+c.i+'"] [data-edit="'+c.field+'"]')
 if(!el)return
 el.focus({preventScroll:true})
 const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let t,pos=c.at
 while(t=walker.nextNode()){if(pos<=t.length){getSelection().collapse(t,pos);return}pos-=t.length}
 getSelection().collapse(el,el.childNodes.length)
}
app.addEventListener('focusin',e=>{
 if(e.target.closest('.manuscript section')){
  p.writer.cursor=+e.target.closest('section').dataset.block
  writerPanel()
 }
})
app.addEventListener('input',e=>{
 const el=e.target,field=el.dataset.edit;if(!field)return
 const w=p.writer,value=el.innerText.replace(/\n$/,'')
 if(field==='title'){
  w.title=value
  if(p.free){p.title=value||'未命名文稿';$('.projectName').textContent=p.title}
 }else w.blocks[+el.closest('section').dataset.block][field]=value
 $('#written').textContent=wordCount(w)+' 字'
 $('#saveStatus').textContent=save()?'已自动保存':'未能保存'
 sidebar();rememberCaret()
})
app.addEventListener('keydown',e=>{
 const f=e.target.dataset.edit
 if(!f||e.key!=='Enter'||e.shiftKey||e.isComposing)return
 e.preventDefault()
 const w=p.writer
 if(f==='title'||f==='name')return focusBlock(f==='title'?0:w.cursor)
 const i=w.cursor,b=w.blocks[i],s=getSelection()
 const r=new Range();r.selectNodeContents(e.target);r.setEnd(s.getRangeAt(0).startContainer,s.getRangeAt(0).startOffset)
 const at=r.toString().length,tail=b.text.slice(at+s.toString().length)
 b.text=b.text.slice(0,at)
 w.blocks.splice(i+1,0,{...block(),text:tail,refs:tail?clone(b.refs):[]});w.cursor=i+1;w.caret={i:i+1,field:'text',at:0}
 save();writing();restoreCaret();document.activeElement.scrollIntoView({block:'nearest'})
})
function addBlock(named){
 const w=p.writer,i=w.cursor+1;w.blocks.splice(i,0,{...block(),heading:named});w.cursor=i
 w.caret={i,field:named?'name':'text',at:0};save();writing()
 document.activeElement.scrollIntoView({block:'center'})
}
function version(title){
 const snapshot={title,time:Date.now(),writer:clone(p.writer)}
 p.versions.push(snapshot)
 if(!save()){p.versions.pop();return false}
 return true
}
function historyView(){
 popup('版本历史',p.versions.length?[...p.versions].reverse().map((v,i)=>option('version:'+(p.versions.length-i-1),'v'+(p.versions.length-i)+'　'+v.title,stamp(v.time)+' · '+wordCount(v.writer)+' 字','history')).join(''):blank('当前草稿会自动保存。可以为重要节点保存版本。'),btn('saveVersion','保存当前版本','bookmark','primary'))
}
function showVersion(i){
 const v=p.versions[i]
 popup('v'+(i+1)+' · '+v.title,`<div class="quote">恢复前会自动保存当前文稿。原文和分支保持不变。</div><h3>${esc(v.writer.title)}</h3>${v.writer.blocks.map(b=>'<div class="block"><h4>'+esc(b.name)+'</h4><p>'+esc(b.text)+'</p></div>').join('')}`,btn('history','返回列表')+btn('revert:'+i,'恢复此版本','history','primary'),true)
}
function propose(refs,judgment=''){
 if(!refs.length)return notify('请选择写入内容')
 const w=p.writer,empty=!wordCount(w)&&!w.blocks.some(b=>b.name)
 reviewState={refs:clone(refs),judgment,empty}
 if(empty){
  popup('写入我的文稿',`<div class="quote">${refs.map(r=>esc(r.title)).join(' · ')}</div>`+
  option('draft:plan','先列大纲','用所选观点生成章节，正文留给自己写','ordered')+
  option('draft:first','整理为初稿','先审阅文字，确认后才写入','penbox')+
  option('draft:blank','自己写','在右侧保留材料，打开空白文稿','pen'))
 }else prepareDraft('insert')
}
function prepareDraft(kind){
 const {refs,judgment,empty}=reviewState,w=p.writer
 reviewState.kind=kind
 if(kind==='blank'){
  writerSide=true;writingTab='related';returning=null
  if(!w.blocks.length)w.blocks=[block()]
  w.blocks[0].refs=clone(refs);writingTab='source';enter('write');save();return
 }
 let text=judgment||refs.map(r=>r.text).join('\n\n')
 if(kind==='plan')text=refs.map(r=>'## '+short(r.title,36)).join('\n\n')
 const destination=empty?`<label>文稿标题</label><input id="draftTitle" value="${esc(w.title||'关于「'+short(root().title,20)+'」的思考')}">`:`<div class="row dest"><select id="target" aria-label="目标段落">${w.blocks.map((b,i)=>`<option value="${i}" ${i===w.cursor?'selected':''}>${i+1} · ${esc(short(b.name||b.text||'空白段落',26))}</option>`).join('')}</select><select id="how" aria-label="写入方式"><option value="after">在段落后插入</option><option value="here">在光标处插入</option><option value="replace">替换这段正文</option><option value="chapter">新增章节</option></select></div>`
 popup('审阅写入内容',`<div class="muted">来源 · ${refs.map(v=>esc(short(v.title,22))).join('、')}</div>${destination}<label>内容可直接修改</label><textarea id="proposal" rows="5">${esc(text)}</textarea><label>改动预览</label><div class="text" id="preview"></div>`,
 btn('close','取消')+(empty?btn('again','重新选择'):'')+btn('accept','确认写入','check','primary'),true)
 for(const el of all('#proposal,#how,#target'))el.oninput=previewDraft
 previewDraft()
}
function previewDraft(){
 const {empty}=reviewState,w=p.writer
 const text=$('#proposal').value,idx=+($('#target')?.value||0),old=w.blocks[idx]?.text||'',how=$('#how')?.value||'new'
 const at=w.caret?.i===idx&&w.caret.field==='text'?w.caret.at:old.length
 let before=old,after='',added=text
 if(how==='here'){before=old.slice(0,at);after=old.slice(at)}
 if(how==='replace'||empty)before=''
 if(how==='chapter')added='## '+short(reviewState.refs[0].title,36)+'\n\n'+text
 const gap=before&&['after','chapter'].includes(how)?'\n\n':''
 $('#preview').innerHTML=(how==='replace'?'<span class="del">'+esc(old)+'</span>\n':'')+esc(before+gap)+'<span class="ins">'+esc(added)+'</span>'+esc(after)
 $('[data-a=accept]',dialog).disabled=!text.trim()
 Object.assign(reviewState,{idx,how,added,at})
}
function applyDraft(){
 previewDraft()
 const {refs,empty,idx,how,added,at,kind}=reviewState,w=p.writer
 if(!added.trim()||!version('写入前的文稿'))return
 let index=idx
 if(empty||how==='after'||how==='chapter'){
  const blocks=parse(added).map((b,i)=>({...b,refs:clone(kind==='plan'&&refs[i]?[refs[i]]:refs)}))
  if(empty){w.title=$('#draftTitle').value.trim();w.blocks=blocks;index=0}
  else {index=idx+1;w.blocks.splice(index,0,...blocks)}
 }else{
  const b=w.blocks[idx]
  b.text=how==='replace'?added:b.text.slice(0,at)+added+b.text.slice(at)
  b.refs=how==='replace'?clone(refs):[...b.refs,...clone(refs)]
 }
 w.cursor=index;w.caret=null;returning=null;writingTab='source';writerSide=!mobile();sel=[];mode=false
 if(save()){enter('write',{index});notify('已写入文稿，原文和分支保留在项目中')}
}
function trace(i,explore=false){
 const ref=currentSources()[i]
 if(!ref)return
 if(ref.material)return materialView(mat(ref.material))
 returning=true
 if(explore&&byId(ref.source)){hot=ref.source;enter('explore',{target:hot,pair:true});return}
 if(ref.annotation&&annotated(ref.annotation)){showAnnotation(annotated(ref.annotation));return}
 if(ref.source&&byId(ref.source))return follow(byId(ref.source))
 enter('read',{locate:ref.section??0,source:ref})
}
function exportDoc(full){
 const w=p.writer
 let text='# '+(w.title||p.title)+'\n\n'+w.blocks.map(v=>(v.name?'## '+v.name+'\n\n':'')+v.text).join('\n\n')
 if(full)text+='\n\n---\n\n## 来源与探索\n\n'+p.nodes.map(doc).join('\n\n')+'\n\n'+p.notes.map(n=>n.comment).join('\n\n')
 const blob=new Blob([text],{type:'text/markdown;charset=utf-8'})
 const link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download=(w.title||p.title)+(full?' · 含来源':'')+'.md';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),4000);dialog.close();notify('已导出 Markdown')
}
