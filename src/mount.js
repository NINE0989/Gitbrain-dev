let frame=0
function ready(){
 cancelAnimationFrame(frame)
 frame=requestAnimationFrame(()=>{
  if(world.clientWidth&&cold){
   cold=false;lastSize={w:world.clientWidth,h:world.clientHeight}
   if(!restored){
    fit()
    if(!isOpening()&&(world.clientWidth<650||view.z<.55))center(rect(g.nodes[3]||g.nodes[0]||{x:0,y:0}),Math.min(.92,(world.clientWidth-50)/W))
   }
  }
 })
}
function receive(it){
 if(!loaded){readyItem=it;return}
 if(!it?.text?.trim())return notice('没有读到原文，可以粘贴进输入框')
 if(!dialog.hidden||busy)return notice('请先处理当前修改，再摘录原文')
 const text=it.text.trim()
 const old=g.example||!g.nodes.length
 const parent=old?null:picked()[0]
 const previous=g.example?'这条摘录会放到一张新画布，示例可以随时重新打开。':'只保留你确认的文字。'
 flow('从 dsh 摘录',`<p>${previous}</p>${parent?'<label>加入方式<select id="branch"><option value="free">单独放置</option><option value="wire">接在「'+E(clip(parent.title))+'」之后</option></select></label>':''}<label>摘录<textarea id="excerpt" rows="5">${E(text)}</textarea></label>`,'放到画布',()=>{
  const value=$('#excerpt').value.trim(),connect=$('#branch')?.value==='wire'
  if(!value)return notice('摘录不能为空')
  change('已加入摘录',()=>{
   if(old){g=blank();sel=[];g.title='会话摘录';mode='ask'}
   const {x,y}=old?{x:0,y:0}:nextPoint()
   const n=cell(clip(value.split(/[，。！？\n]/u)[0]||value,18),'clip',[part(value,'quote')],x,y)
   if(it.messageId)n.messageId=it.messageId
   n.original=text;g.nodes.push(n);if(connect)g.edges.push(wire(parent.id,n.id,{shallow:!anc}));sel=[{id:n.id}];anc=true
  },{fit:old,focus:!old})
 })
}
let lastSize
const resize=new ResizeObserver(()=>{
 const w=world.clientWidth,h=world.clientHeight
 if(cold||!w)return
 if(lastSize&&lastSize.w===w&&lastSize.h===h)return
 if(lastSize){
  if(isOpening())fit()
  else if(w<760&&picked().length)center(edgeRect(picked()[0]),Math.min(.95,(w-44)/W))
  else if(!g.nodes.length||g.example&&!undo.length)fit()
  else{view.x+=(w-lastSize.w)/2;view.y+=(h-lastSize.h)/2;transform()}
 }
 lastSize={w,h}
})
resize.observe(world)
on(window,'pagehide',flush)
if(host){world.classList.add('loading');loadSpace()}else paint()
return {show:ready,receive,destroy(){cancelAnimationFrame(frame);clearTimeout(timer);flush();owned.abort();resize.disconnect();clearTimeout(flashTimer);busy?.abort();root.replaceChildren()}}
}
