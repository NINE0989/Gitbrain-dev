
function loadText(text,title='',dest='new',extra={}){
 text=text.trim().replace(/\r\n/g,'\n')
 if(!text)return notify('没有可阅读的文字')
 const first=text.split('\n')[0]
 if(!title&&text.includes('\n')&&first.length<55){title=first.replace(/^# +/,'');text=text.slice(first.length).trim()||first}
 title=title||short(first,32)
 if(text.startsWith('# ')){title=text.split('\n')[0].slice(2);text=text.slice(text.indexOf('\n')+1)||title}
 const parts=parse(text.replace(/^#{2,6}\s+/gm,'## '))
 if(dest==='new')return newProject(title,parts,'read',extra)
 const m={id:id(),title,text,type:extra.sourceType||'文档',...extra}
 p.materials.unshift(m);dialog.close();save();sidebar();materialView(m)
}
function linkDialog(url=''){
 popup('从链接开始阅读',`<input class="autofocus" id="url" type="url" placeholder="https://" value="${esc(url)}"><label>网页正文</label><textarea rows="6" id="webText" placeholder="粘贴正文，或尝试从允许跨域读取的公开网页提取。"></textarea><div id="urlStatus" class="muted"></div>`,btn('fetchLink','尝试提取','link')+btn('readLink','开始阅读','book','primary'))
}
function validLink(){
 try{const u=new URL($('#url').value);if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u}catch{}
 $('#urlStatus').textContent='请填写完整的 http 或 https 链接。'
}
async function getLink(){
 const url=validLink();if(!url)return
 const status=$('#urlStatus'),box=$('#webText');status.textContent='正在读取公开页面…'
 try{
  const res=await fetch(url.href,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(8000)})
  if(!res.ok)throw Error()
  const raw=await res.text()
  const html=new DOMParser().parseFromString(raw,'text/html')
  const text=Array.from(html.querySelectorAll('article h1, article h2, article p, main p')).map(x=>x.textContent.trim()).join('\n\n')
  if(!text)throw Error()
  box.value=text.slice(0,120000);status.textContent='已提取，请核对正文。'
 }catch{status.textContent='无法直接读取这个页面。请粘贴原文，链接会一起保存。'}
}
async function loadFile(f,dest){
 if(!f)return
 if(f.size>24*1024*1024)return notify('请选择 24 MB 以内的文件')
 try{
  let text='',title=f.name.replace(/\.[^.]+$/,''),type='文档'
  if(/\.pdf$/i.test(f.name)){
   popup('正在整理 PDF',`<p id="loading">正在读取本机文件…</p>`)
   const loading=$('#loading')
   const pdf=await import('./lib/pdf.min.mjs')
   pdf.GlobalWorkerOptions.workerSrc=new URL('lib/pdf.worker.min.mjs',location.href).href
   const task=pdf.getDocument({data:await f.arrayBuffer(),cMapUrl:new URL('lib/cmaps/',location.href).href,cMapPacked:true,standardFontDataUrl:new URL('lib/standard_fonts/',location.href).href})
   try{
   const file=await task.promise
   for(let i=1;i<=file.numPages;i++){
    if(!loading.isConnected||!dialog.open)return
    loading.textContent='第 '+i+' / '+file.numPages+' 页'
    const page=await file.getPage(i),items=(await page.getTextContent()).items
    text+='## 第 '+i+' 页\n\n'+items.map(t=>(t.str||'')+(t.hasEOL?'\n':'')).join('').trim()+'\n\n'
   }
   }finally{await task.destroy()}
   if(!loading.isConnected||!dialog.open)return
   dialog.close();type='PDF'
   if(!text.replace(/## 第 \d+ 页|\s/g,''))return notify('这份 PDF 没有可选文字，暂不支持扫描件识别')
  }else if(/^image\/(png|jpeg|webp|gif)$/.test(f.type)){
   if(f.size>1800000)return notify('请选用 1.8 MB 以内的图片')
   const image=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(f)})
   if(image.length+JSON.stringify(db).length>4480000)return notify('本地存储不足，无法加入这张图片')
   if(dest==='new')newProject(title,[{name:'',text:''}],'read',{image,sourceType:'图片'})
   else{const m={id:id(),image,type:'图片',title,text:''};p.materials.push(m);save();sidebar();materialView(m)}
   return
  }else if(/\.(txt|markdown|md|csv)$/i.test(f.name))text=await f.text()
  else return notify('支持 PDF、TXT、Markdown、CSV 和常见图片')
  if(text.length+JSON.stringify(db).length>4450000)return notify('当前浏览器的存储空间不足')
  loadText(text,title,dest,{sourceType:type})
 }catch(e){dialog.close();notify('读取失败，请检查文件格式，或直接粘贴正文。')}
}
function selectFile(dest){materialTarget=dest;dialog.close();$('#upload').accept='.md,.markdown,.txt,.csv,.pdf,.png,.jpeg,.webp,.jpg,.gif';$('#upload').click()}
$('#upload').onchange=e=>{const f=e.target.files[0];e.target.value='';loadFile(f,materialTarget)}
document.addEventListener('dragover',e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()})
document.addEventListener('drop',e=>{if(e.dataTransfer.files.length){e.preventDefault();loadFile(e.dataTransfer.files[0],p?'material':'new')}})
function materialView(m){
 if(!m)return
 popup(m.title,(m.image?'<img class="preview" alt="图片" src="'+m.image+'">':m.type==='表格'?table(m.text):'<div class="text">'+esc(m.text)+'</div>'),(m.source?btn('materialOrigin:'+m.id,'定位出处','back'):'')+(m.text?btn('materialWrite:'+m.id,'写入文稿','penbox','primary'):''),true)
}
function find(){
 popup('查找项目内容','<input id="search" class="autofocus" placeholder="原文、想法、探索或文稿"><div id="results"></div>')
 const search=()=>{
  const q=$('#search').value.trim().toLowerCase()
  const items=[...root().parts.map((v,i)=>[v.name||root().title,v.text,'seek:'+i,'book']),...p.nodes.slice(1).map(n=>[n.title,simple(n),'go:'+n.id,'branch']),...annotations().map(n=>[n.comment||n.turns?.[0]?.q||'高亮',n.text,'annotation:'+n.id,'note']),...p.materials.map(m=>[m.title,m.text,'material:'+m.id,'page']),...p.writer.blocks.map((v,i)=>[v.name||'我的文稿',v.text,'seekWrite:'+i,'pen'])]
  $('#results').innerHTML=items.filter(t=>(t[0]+t[1]).toLowerCase().includes(q)).map(([t,text,a,i])=>option(a,short(t,38),short(text,55),i)).join('')||blank('没有匹配的结果')
 }
 $('#search').oninput=search;search()
}
function referenceFromQuote(){return {id:id(),title:byId(excerpt.node).title,...excerpt,source:excerpt.node!==root().id?excerpt.node:undefined}}
function startIdea(n){
 const src=n||root()
 noteForm({node:src.id,section:src===root()?Math.max(0,root().parts.findIndex((v,i)=>sectionEl(i)?.getBoundingClientRect().bottom>145)):0,text:''})
}
function recentMenu(b){
 const list=recentFirst().slice(0,6)
 menu(b,list.map(x=>option('open:'+x.id,short(x.title,22),views[x.view]+' · '+progress(x),viewIcons[x.view])).join('')+btn('library','查看全部项目','grid','plain'))
}
function viewDecisions(){
 popup('观点与决策',p.decisions.map(v=>`<div class="block"><h4>${esc(v.title)}</h4><p>${esc(v.why)}</p><div class="row"><small class="grow">${v.off?'已撤回':'生效中'} · ${v.targets.map(k=>esc(byId(k)?.title||'')).join('、')}</small>${btn('withdraw:'+v.id,v.off?'重新启用':'撤回')}</div></div>`).join('')||blank('比较分支后，可以在这里找到你的判断。'),btn('decisionNew','记录观点','plus','primary'))
}
function fromSource(k){const r=currentSources()[+k];if(r)propose([r])}
function goToNode(k){
 dialog.close();hot=k;mode=false;sel=[]
 if(mobile())closed=true
 if(p.view==='write')returning=true
 enter('explore',{target:k,pair:!!byId(k)?.parent})
}
function callAction(b){
 const [a,k,j]=b.dataset.a.split(':'),x=db.find(v=>v.id===k),n=p&&byId(k),m=p&&mat(k)
 floating.innerHTML=''
 switch(a){
 case 'start':begin();break
 case 'recent':recentMenu(b);break
 case 'library':filter='all';query='';library();break
 case 'filter':filter=k;query='';library();break
 case 'open':openProject(x);break
 case 'star':x.star=!x.star;save(false);library();break
 case 'project':menu(b,btn('rename:'+k,'重命名','pen')+btn('star:'+k,x.star?'取消收藏':'收藏项目','star')+btn('remove:'+k,'移到回收站','trash'));break
 case 'rename':promptBox('重命名项目',x.title,t=>{x.title=t;save(false);library()});break
 case 'remove':case 'restore':x.deleted=a==='remove';save(false);library();notify(x.deleted?'已移到回收站':'已恢复到工作区');break
 case 'settings':showSettings();break
 case 'font':case 'motion':if(a==='font')settings.font=+k;else settings.motion=!settings.motion;localStorage.setItem(key+'-settings',JSON.stringify(settings));applySettings();showSettings();markRead();break
 case 'close':dialog.close();break
 case 'free':newProject('未命名文稿',[{name:'',text:''}],'write',{free:true});break
 case 'attach':menu(b,btn('upload','上传 PDF、文档或图片','upload')+btn('paste','粘贴文字','copy')+btn('link','从链接开始','link'));break
 case 'upload':selectFile('new');break
 case 'paste':case 'materialPaste':popup('粘贴阅读材料','<textarea rows="8" id="pasted" class="autofocus" placeholder="将标题和正文粘贴到这里…"></textarea>',btn('pasted:'+(p?'material':'new'),p?'添加材料':'开始阅读','book','primary'));break
 case 'pasted':if($('#pasted').value.trim())loadText($('#pasted').value,'',k);else $('#pasted').focus();break
 case 'link':linkDialog();break
 case 'fetchLink':getLink();break
 case 'readLink':{const url=validLink();if(!url)break;const text=$('#webText').value.trim();if(!text){$('#urlStatus').textContent='请先提取或粘贴正文。';break}loadText(text,'','new',{sourceURL:url.href});break}
 case 'speech':popup('语音输入 · 模拟转写','<div class="quote">使用示例文字体验转写，不开启麦克风。</div><textarea rows="3" id="speechResult">阅读过程中遇到不懂的概念，应该马上查清楚，还是先记下来？</textarea>',btn('speechDone','放入输入框','check','primary'));break
 case 'speechDone':$('#initial').value=$('#speechResult').value;dialog.close();$('#initial').oninput();$('#initial').focus();break
 case 'send':submitEntry();break
 case 'side':if(p.view==='read'&&$('#dock').firstChild&&innerWidth<=1360){closeDock();closed=true}closed=!closed;app.classList.toggle('closed',closed);if(p.view==='read')markRead();break
 case 'view':{
  if(p.view===k)break
  if(p.view==='write')returning=true
  if(k==='write')returning=null
  if(k==='read'&&p.view==='explore')follow(byId(hot))
  else if(k==='explore'&&p.view==='read'&&!p.cam)enter(k,{target:hot,pair:hot!==root().id})
  else enter(k)
  break}
 case 'rail':rail=k;sidebar();break
 case 'find':find();break
 case 'resumeWrite':returning=null;enter('write');break
 case 'locate':locate(k);break
 case 'seek':enter('read',{locate:k});break
 case 'seekWrite':enter('write',{index:+k});break
 case 'askQuote':startThread(excerpt);break
 case 'noteQuote':noteForm(excerpt);break
 case 'mark':{const old=p.marks.find(t=>t.section===excerpt.section&&t.at===excerpt.at&&t.text===excerpt.text)
 if(old)p.marks=p.marks.filter(t=>t!==old);else p.marks.push({id:id(),...excerpt})
 getSelection().removeAllRanges();refreshMarks();notify(old?'已取消高亮':'已高亮，可在旁注中查看');break}
 case 'unmark':p.marks=p.marks.filter(t=>t.id!==k);closeDock();refreshMarks();break
 case 'clip':clip();break
 case 'quoteWrite':propose([referenceFromQuote()]);break
 case 'annotation':dialog.close();showAnnotation(annotated(k));break
 case 'marks':showAnnotations(k);break
 case 'noteBranch':case 'noteSave':saveIdea(a==='noteBranch');break
 case 'dismiss':closeDock();break
 case 'follow':reply();break
 case 'expandThread':branchFrom(thread);break
 case 'addMaterial':menu(b,btn('materialUpload','上传文件','upload')+btn('materialPaste','粘贴文字','copy'));break
 case 'materialUpload':selectFile('material');break
 case 'material':materialView(m);break
 case 'materialOrigin':dialog.close();if(m.source.node!==root().id)return goToNode(m.source.node);enter('read',{locate:m.source.section,source:m.source});break
 case 'materialWrite':propose([{...m,material:m.id}]);break
 case 'go':goToNode(k);break
 case 'origin':follow(n);break
 case 'fold':if(overview){overview=false;refreshBoard();centerNode(k)}else{n.fold=!n.fold;refreshBoard()};break
 case 'part':n.parts[j].fold=!n.parts[j].fold;refreshBoard();break
 case 'overview':overview=!overview;refreshBoard(true);break
 case 'fit':frame(compute(),true);break
 case 'auto':for(const n of p.nodes)delete n.fixed;refreshBoard(true);notify('自动排布已恢复');break
 case 'plus':case 'minus':case 'reset':zoom(a==='reset'?1:scale*(a==='plus'?1.16:1/1.16));break
 case 'multi':mode=true;sel=[];refreshBoard();notify('点击想一起整理的节点');break
 case 'cancel':mode=false;sel=[];refreshBoard();break
 case 'pick':toggle(k);break
 case 'idea':case 'thought':startIdea(n||(p.view==='explore'&&byId(hot)));break
 case 'more':menu(b,btn('toWrite:'+k,'写入文稿','penbox')+btn('idea:'+k,'记下想法','pen')+(n.turns?.length?btn('log:'+k,'查看讨论','chat'):'')+(n.parent?btn('renameNode:'+k,'重命名','edit'):'')+btn('resetNode:'+k,'恢复位置和宽度','reset'));break
 case 'renameNode':promptBox('重命名分支',n.title,t=>{n.title=t;save();refreshBoard()});break
 case 'resetNode':delete n.fixed;delete n.width;refreshBoard();break
 case 'log':{const t=p.threads.find(t=>t.branch===k)||{id:id(),node:n.parent,text:n.quote||n.title,turns:clone(n.turns),branch:n.id,section:n.section};showThread(t);break}
 case 'askNode':askNode(n);break
 case 'groupNew':if(!sel.length)return notify('请选择节点');promptBox('保存分组','',t=>{p.groups.push({id:id(),title:t,targets:[...sel]});closed=false;mode=false;sel=[];save();enter('explore')});break
 case 'group':sel=[...p.groups.find(g=>g.id===k).targets];mode=true;refreshBoard(true);break
 case 'compare':compare();break
 case 'statement':statement();break
 case 'decisions':viewDecisions();break
 case 'withdraw':{const d=p.decisions.find(t=>t.id===k);d.off=!d.off;save();viewDecisions();break}
 case 'decisionNew':sel=[hot];statement();break
 case 'record':case 'writeJudgment':recordStatement(a==='writeJudgment');break
 case 'toWrite':propose([refFor(n)]);break
 case 'writeSelected':propose(selection().map(refFor));break
 case 'draft':prepareDraft(k);break
 case 'again':propose(reviewState.refs,reviewState.judgment);break
 case 'accept':applyDraft();break
 case 'focusBlock':focusBlock(+k);break
 case 'addParagraph':case 'sectionAdd':addBlock(a==='sectionAdd');break
 case 'blockMenu':p.writer.cursor=+k;menu(b,btn('heading:'+k,'设置章节名','pen')+btn('addParagraph','在下方插入段落','plus')+btn('refs:'+k,'查看本段来源','link'));break
 case 'heading':promptBox('章节名称',p.writer.blocks[k].name,t=>{p.writer.blocks[k].name=t;save();writing({index:+k})});break
 case 'right':writerSide=!writerSide;writerPanel();break
 case 'refs':p.writer.cursor=+k;writingTab='source';writerSide=true;writerPanel();break
 case 'writingTab':writingTab=k;writerPanel();break
 case 'cite':fromSource(+k);break
 case 'trace':trace(+k);break
 case 'onBoard':trace(+k,true);break
 case 'history':historyView();break
 case 'saveVersion':promptBox('保存版本','第 '+(p.versions.length+1)+' 版',t=>{if(version(t))notify('已保存版本')},'保存');break
 case 'version':showVersion(+k);break
 case 'revert':if(version('恢复前的文稿')){p.writer=clone(p.versions[k].writer);save();enter('write');notify('已恢复第 '+(+k+1)+' 版')};break
 case 'export':popup('导出 Markdown',option('doc','仅导出文稿','只包含你确认过的标题与正文','page')+option('fullDoc','附上原文与探索','在正文之后附加原文、分支与个人想法','layers'));break
 case 'doc':case 'fullDoc':exportDoc(a==='fullDoc');break
 }
}
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)callAction(b)})
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!dialog.open){floating.innerHTML='';if($('#dock')?.firstChild)closeDock();else if(mode&&p?.view==='explore'){mode=false;sel=[];refreshBoard()}}
 if(e.key==='Enter'&&e.target.matches('.cover'))e.target.click()
 if(!dialog.open&&p&&(e.metaKey||e.ctrlKey)&&['s','k'].includes(e.key)){e.preventDefault();if(e.key==='k')find();else if(p.view==='write')$('[data-a=saveVersion]').click();else if(save())notify('项目已保存')}
})
window.addEventListener('resize',()=>{
 if(!p)return
 if(mobile()){closed=true;app.classList.add('closed')}
 if(p.view==='read')markRead()
 if(p.view==='explore')arrange()
})
function applySettings(){document.documentElement.style.setProperty('--reading',settings.font+'px');document.body.classList.toggle('still',!settings.motion)}
applySettings()
navigate()
