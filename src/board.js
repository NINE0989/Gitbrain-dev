function startCanvas(root,host){
'use strict'
const $=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s))
const E=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))
const uid=()=>crypto.randomUUID?.().replaceAll('-','')||Math.random().toString(36).slice(2)+Date.now().toString(36)
const clone=x=>JSON.parse(JSON.stringify(x)), clip=(x,n=24)=>[...x].length>n?[...x].slice(0,n).join('')+'…':x
const icon=(name,size=17)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]||ICONS.circle}</svg>`
const btn=(act,label,name='',css='',title='')=>`<button type="button" data-cmd="${E(act)}" class="${css}" ${title?'title="'+E(title)+'" aria-label="'+E(title)+'"':''}>${name?icon(name):''}${label}</button>`
const ib=(a,tip,i,c='')=>btn(a,'',i,'ico '+c,tip)
const mark=`<svg class="brand" width="30" height="30" viewBox="0 0 36 36" fill="none"><path d="M19 31C7 31 2 23 6 16L11 8Q16 1 23 5Q27 8 23 14L13 23C6 29 2 14 15 11L26 10C35 10 35 22 27 26L19 31Z" stroke="currentColor" stroke-width="2.7"/><circle cx="13" cy="23" r="3" fill="currentColor"/></svg>`
const kinds={note:['笔记','notebook-pen'],ask:['追问','message-circle'],reply:['回答','sparkles'],clip:['摘录','quote'],draft:['草稿','pen-line'],final:['定稿','check-check']}
const parts={text:'正文',quote:'引用',todo:'待办',formula:'公式',rays:'光线示意',heading:'小标题',bars:'占比图'}
const part=(text,type='text')=>({id:uid(),text,type})
const cell=(title,kind,blocks,x,y,time=Date.now())=>({id:uid(),title,kind,parts:blocks.map(b=>typeof b==='string'?part(b):b),x,y,time,rev:1})
const wire=(from,to,other={})=>({id:uid(),from,to,cut:false,time:Date.now(),...other})
const key=host?.sessionId||'offline'
const day=t=>new Date(t).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})
function sample(science=false){
 const g={title:science?'缩放点积注意力':'天空的颜色',example:true,nodes:[],edges:[],groups:[]}
 const tm=i=>new Date(2026,5,8,10,12+i).getTime()
 const a=science?[
  ['注意力是怎么算的？',[part('查询、键和值，分别起什么作用？'),part('Q · K    →    权重    →    V','formula')]],
  ['为什么要缩放？',['当分量独立、均值为 0 且方差为 1 时，点积的方差随维度增大。',part('除以 √dₖ，让分数更稳定。','quote')]],
  ['softmax 做什么？',['把分数转换为一组非负的权重，加起来等于 1。',part('15 30 55','bars')]],
  ['缩放点积注意力',['先缩放点积，用 softmax 得到权重，最后对值向量加权求和。',part('softmax(QKᵀ / √dₖ) V','formula')]]
 ]:[
  ['天空为什么是蓝的？',['太阳光看起来是白色的，穿过大气时发生了什么？',part('阳光 → 大气 → 眼睛','rays')]],
  ['白天，蓝光去了哪？',['空气分子更容易把短波长的蓝光散射到各个方向。',part('从四面八方进入眼睛','quote')]],
  ['为什么日落偏红？',['太阳靠近地平线时，阳光穿过的大气更厚。',part('更多蓝光离开了原来的方向。','quote')]],
  ['同一片天空，两种颜色',['白天，我们从天空各处看到散射的蓝光。','日落时，直达眼睛的阳光走了更远的路，剩下的红橙光更显眼。']]
 ]
 const pos=[[0,138],[415,0],[415,288],[830,138]]
 g.nodes=a.map(([title,p],i)=>cell(title,['note','reply','ask','final'][i],p,...pos[i],tm([0,2,4,6][i])))
 g.edges=[[0,1],[0,2],[1,3],[2,3]].map(([a,b])=>wire(g.nodes[a].id,g.nodes[b].id,{time:g.nodes[b].time}))
 return g
}
function opening(){
 const g=sample()
 g.nodes=g.nodes.slice(0,1);g.edges=[]
 g.nodes[0].parts=[part('空气分子把阳光里的蓝光散射到四面八方。抬头时，正是这些散射光进入了我们的眼睛。'),part('蓝光散向四周','rays')]
 g.nodes[0].seed=true
 return g
}
const blank=()=>({title:'新画布',example:false,nodes:[],edges:[],groups:[]})
let g,sel=[],anc=true,undo=[],redo=[],gesture,tool='pick',view={x:0,y:0,z:1},prior=null,revision=0
let activeMenu='',pending=null,busy=null,model=null,flashTimer,mode='ask',cold=true,visited=false
const owned=new AbortController(),on=(el,ev,fn,options={})=>el.addEventListener(ev,fn,{signal:owned.signal,...options})
const node=id=>g.nodes.find(n=>n.id===id),byId=id=>root.getElementById(id)
const picked=()=>[...new Set(sel.map(x=>x.id))].map(node).filter(Boolean)
const resolve=()=>Logic.resolve(g,sel,anc)
const record=()=>({g:clone(g),sel:clone(sel),anc,view:{...view}})
const W=308
const isOpening=()=>g.example&&g.nodes.length===1&&g.nodes[0]?.seed
root.innerHTML=`<style>${CSS}</style><main id="world">
 <div id="bed"></div>
 <div id="viewport" tabindex="0" aria-label="笔记画布">
  <div id="space"><svg id="net" width="1" height="1"></svg><div id="cells"></div></div>
  <div id="box" hidden></div><svg id="thread"></svg>
 </div>
 <header><div class="crumb">${mark}<b>GitBrain</b><i></i><button data-cmd="boards" id="title"></button></div>
 <div class="tools">${ib('find','查找笔记  Ctrl K','search')}${ib('undo','撤销  Ctrl Z','undo-2')}${ib('redo','重做  Ctrl Shift Z','redo-2')}${host?'<i></i>'+ib('exit','退出画布，回到 dsh','x') : ib('help','画布操作','circle-help')}</div></header>
 <div id="tools" class="tray">${ib('pick','框选 · 按住空格平移','square-dashed-mouse-pointer')}${ib('pan','拖动画布','move')}${ib('knife','划过连线来断开或接回','scissors')}<i></i>${ib('layout','按时间或类别整理','waypoints')}</div>
 <div id="camera" class="tray"><button id="zoom" data-cmd="actual" title="实际大小">100%</button>${ib('fit','查看全图  F','maximize')}</div>
 <div id="composer"><div id="bubble" role="status"></div><section id="flow" hidden aria-labelledby="dialogTitle"></section><div id="pop" hidden></div><div id="selection"></div>
 <form id="ask"><textarea id="input" aria-label="输入问题或画布指令" rows="1" maxlength="24000"></textarea>
 <div class="row"><div id="commands"></div><button id="go" type="submit" title="继续" aria-label="继续">${icon('arrow-up',20)}</button></div></form></div>
 <div id="guide" hidden></div><input id="file" type="file" accept=".json" hidden>
</main>`
const world=$('#world'),space=$('#space'),board=$('#viewport'),input=$('#input'),dialog=$('#flow'),pop=$('#pop')
function notice(text,cmd='',label=''){
 clearTimeout(flashTimer)
 if(!text){$('#bubble').classList.remove('show');return}
 $('#bubble').innerHTML=E(text)+(cmd?btn(cmd,E(label)):'');$('#bubble').classList.add('show')
 flashTimer=setTimeout(()=>$('#bubble').classList.remove('show'),3900)
}
function restore(){
 g=host?blank():opening();sel=host?[]:[{id:g.nodes[0].id}];anc=true;return false
}
function change(label,fn,options={}){
 const before=record(),oldGraph=g,originalInput=input.value
 fn()
 if(g===oldGraph&&g.example&&['已记下','已收到回答','已添加笔记','已合写，原文保留','已应用建议','已加入这次回答','已保存','已定稿','已拆分，原文保留'].includes(label))g.example=false
 if(!Logic.valid(g)){g=before.g;sel=before.sel;anc=before.anc;input.value=originalInput;paint();notice('内容太长或连接无效，保留了修改前的画布');return false}
 undo.push({...before,label});redo=[];if(undo.length>40)undo.shift()
 revision++;prior=null;hide();paint()
 if(options.focus)reveal(picked().at(-1))
 if(options.fit)fit()
 animateChange(before)
 if(label&&!['已记下','已添加笔记','已收到回答','已保存','已成组','已合写，原文保留','已加入摘录','已重新排列','已拆分，原文保留','已更新待办'].includes(label))notice(label,'undo','撤销')
 save();return true
}
function travel(back){
 const src=back?undo:redo,dst=back?redo:undo
 if(!src.length)return
 dst.push(record());({g,sel,anc,view}=src.pop());revision++;prior=null;hide();paint();save();notice(back?'已撤销':'已重做')
}
function select(items,expand=items.length===1&&!items[0]?.part&&!items[0]?.text){
 if(writing?.id&&items[0]?.id!==writing.id)writing=null
 sel=items;anc=expand;visited=true;hide();highlight();save()
}
function addItem(item,add){
 let list=add?sel.slice():[]
 const exists=list.some(x=>x.id===item.id&&x.part===item.part)
 list=list.filter(x=>x.id!==item.id||item.part&&x.part&&x.part!==item.part)
 if(!exists)list.push(item)
 select(list)
}
function checkFresh(base){
 if(base!==revision){notice('画布刚有改动，请重新预览');return false}return true
}
function later(n){
 if(!n.history)n.history=[]
 n.history.push(clone({title:n.title,kind:n.kind,parts:n.parts,rev:n.rev,source:n.source,time:Date.now()}));n.rev++
}
function linksFor(items,id,shallow){
 const out=[]
 for(const x of items){
  const e=out.find(t=>t.from===x.id)
  if(e&&x.part&&!x.text&&!e.excerpt){e.parts=[...new Set([...(e.parts||[]),x.part])];continue}
  out.push(wire(x.id,id,{shallow,...(x.part?{parts:[x.part]}:{}),...(x.text?{excerpt:x.text}:{})}))
 }
 return out
}
let restored=restore()
