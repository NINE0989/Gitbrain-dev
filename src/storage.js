// Workspaces are owned by the host. The demo deliberately keeps its state in memory.
let folder='',etag='',loaded=!host,changed=false,timer=null,saving=null,blocked=false,readyItem=null
const serial=()=>JSON.stringify({g,view,sel,anc,mode,input:input.value,visited})
function save(){
 if(!host||!loaded)return
 changed=true
 if(blocked)return
 clearTimeout(timer);timer=setTimeout(flush,360)
}
function storageError(e){
 blocked=true
 if(world.isConnected)notice((e.message||'请检查工作区位置')+' 当前内容尚未保存。','shelf','工作区')
}
async function flush(){
 if(saving)return saving
 if(!host||!loaded||blocked||!changed)return
 clearTimeout(timer)
 saving=(async()=>{
  while(changed&&!blocked){
   changed=false
   try{etag=(await host.bridge.save(key,serial(),etag)).etag}
   catch(e){changed=true;storageError(e)}
  }
 })()
 try{await saving}finally{saving=null}
}
async function loadSpace(){
 if(!host)return
 loaded=false
 try{
  const loc=await host.bridge.workspace();folder=loc.path
  const saved=await host.bridge.read(key)
  if(owned.signal.aborted)return
  etag=saved.etag;blocked=false
  if(saved.data){
   const d=JSON.parse(saved.data)
   validated(d.g)
   if(!d.view||![d.view.x,d.view.y,d.view.z].every(Number.isFinite)||d.view.z<.04||d.view.z>2.5||!Array.isArray(d.sel))throw Error('画布视图损坏')
   g=d.g;sel=d.sel.filter(x=>node(x.id)&&(!x.part||node(x.id).parts.some(y=>y.id===x.part)))
   anc=!!d.anc;view=d.view;visited=true;input.value=String(d.input||'');mode=d.mode==='note'?'note':'ask';restored=true
  }else if(!cold){restore();restored=false}
  undo=[];redo=[];prior=null;changed=false
 }catch(e){storageError(e)}
 finally{
  loaded=true;world.classList.remove('loading')
  if(!owned.signal.aborted){paint();if(!restored)fit();else if(!g.nodes.length||isOpening())fit();if(readyItem){const it=readyItem;readyItem=null;receive(it)}}
 }
}
async function shelf(){
 hide()
 if(!host)return flow('网页体验','<p>内容只留在当前页面。请使用「另存为」选择非系统盘位置。安装插件后可设置长期工作区。</p>','另存为',download)
 flow('工作区','<p id="location">正在读取…</p><div class="list" id="books"></div>','保留副本',archive,false,btn('configure','更改目录','folder'))
 const el=$('#location')
 try{
  const {path}=await host.bridge.workspace()
  el.textContent=path+(blocked?' · 尚未保存':changed||saving?' · 正在保存':' · 按对话自动保存')
  const list=await host.bridge.list()
  if(!el.isConnected)return
  $('#books').innerHTML=list.map(r=>btn('load:'+r.id,E(clip(r.title,25))+'　<small>'+E(new Date(r.time).toLocaleString('zh-CN'))+'</small>','notebook-pen')).join('')
 }catch(e){el.textContent=e.message}
}
function configure(){
 flow('更改工作区目录','<p>请选择非系统盘的空目录或已有画布目录。原目录保留，切换后读取目标目录中的笔记。</p><input id="path" autofocus aria-label="工作区路径" value="'+E(folder||'D:/GitBrain/Notes')+'">','切换',async()=>{
  const path=$('#path').value.trim()
  if(saving||changed&&!blocked){await flush();if(blocked)return}
  if(blocked&&changed&&!$('#acceptSwitch')){
   $('#flow .body').insertAdjacentHTML('beforeend','<label><input type="checkbox" id="acceptSwitch"> 已另存当前内容，继续切换</label>');return
  }
  if(blocked&&changed&&!$('#acceptSwitch').checked)return notice('请先另存当前画布')
  try{
   const result=await host.bridge.configure(path)
   folder=result.path;hide();writing=null;input.value='';mode='ask';world.classList.add('loading')
   await loadSpace()
   if(!blocked)notice('当前工作区　'+folder)
  }catch(e){notice(e.message)}
 },false,btn('download','另存当前画布','download'))
}
async function archive(){
 try{
  await host.bridge.archive(g.title,JSON.stringify({version:1,board:g}))
  hide();notice('已在工作区保留副本','shelf','查看')
 }catch(e){notice(e.message)}
}
async function loadBook(id){
 try{replaceBoard(validated(JSON.parse((await host.bridge.open(id)).data).board))}
 catch(e){notice(e.message||'此副本无法读取')}
}


async function leaveCanvas(){
 if(!loaded){host.close();return}
 if(inline)finishEdit()
 if(changed||saving)await flush()
 if(owned.signal.aborted)return
 if(blocked&&changed)return flow('这次修改还没有保存','<p>可以另存一份文件，再关闭画布。</p>','仍然关闭',()=>host.close(),false,btn('download','另存为','download'))
 host.close()
}
