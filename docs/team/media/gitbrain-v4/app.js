const paths={
  find:'M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0ZM15 15l6 6',
  converge:'M4 4v2a6 6 0 0 0 6 6h2m8-8v2a6 6 0 0 1-6 6h-2m0-8v16m-4-4 4 4 4-4',
  settings: 'M10.3 2h3.4l.6 2.3 1.6.7 2.1-1.2 2.3 2.3L19 8.2l.7 1.6 2.3.5v3.4l-2.3.6-.7 1.6 1.2 2.1-2.3 2.3L15.8 19l-1.6.7-.5 2.3h-3.4l-.6-2.3-1.6-.7L6 20.2 3.7 18 5 15.8l-.7-1.6-2.3-.5v-3.4l2.3-.6L5 8.1 3.8 6 6 3.7 8.2 5l1.6-.7z M15.5 12a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0Z',
  trash: 'M3 6h18M9 6V3h6v3M5 6l1 14q0 1 2 1h8q2 0 2-1l1-14M10 10v7m4-7v7',
  sliders: 'M3 7h3m6 0h9M3 17h9m6 0h3M12 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM18 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  bold: 'M6 4h8a4 4 0 0 1 0 8H6zM6 12h9a4 4 0 0 1 0 8H6z',
  italic: 'M9 4h10M5 20h10M14 4l-4 16',
  strike: 'M18 7c0-5-11-5-11 0 0 3 4 4 6 5m4 3c2 6-10 7-11 1M3 12h18',
  bullet: 'M9 6h12M9 12h12M9 18h12M3 6h1M3 12h1M3 18h1',
  ordered: 'M10 6h11m-11 6h11m-11 6h11M3 4l2-1v6M3 14c0-2 4-2 4 0l-4 5h4',
  quote: 'M10 6H4v7h5q0 4-5 5M20 6h-6v7h5q0 4-5 5',
  redo: 'M20 9H9a6 6 0 0 0 0 12h4M15 4l5 5-5 5',
  spark: 'M10 4c0 6-3 9-8 9 6 0 8 3 8 9 0-6 3-9 8-9-5 0-8-3-8-9zM19 2v6m-3-3h6',
  down: 'm6 9 6 6 6-6',
  focus: 'M4 9V4h5m6 0h5v5m0 6v5h-5M9 20H4v-5',
  chat: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H9l-6 4zM8 8h8M8 13h5',
  page: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6M8 12h8m-8 4h6',
  board: 'M3 4h7v6H3zM14 14h7v6h-7zM14 4h7v6h-7zM6.5 10v5a2 2 0 0 0 2 2H14',
  panel: 'M5 3.5h14a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2ZM14 4v16',
  save: 'M6 18.5a5 5 0 0 1-.2-10A7 7 0 0 1 19 10a4.5 4.5 0 0 1-.8 8.5H6Zm3-5 2 2 4-4',
  check: 'm4 12 5 5L20 6',
  history: 'M3 5v5h5M3.5 10a9 9 0 1 1 .5 6M12 7v5l3 2',
  edit: 'M12 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-7M16.5 4.5l3 3M10 17l-4 1 1-4L18 3a2.12 2.12 0 0 1 3 3Z',
  pen: 'M15 5l4 4M7 21H3v-4L17 3a1.5 1.5 0 0 1 2 0l2 2a1.5 1.5 0 0 1 0 2Z',
  export: 'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  web: 'M4 4h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM8 21h8m-4-3v3M2 9h20M6 6.5h.1m3 0h.1',
  plugin: 'M4 5h5a3 3 0 1 1 6 0h4v5a3 3 0 1 1 0 6v4h-5a3 3 0 1 0-6 0H4v-5a3 3 0 1 0 0-6z',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  compare: 'M10 4H4v16h6M14 4h6v16h-6M12 2v20',
  pointer: 'm4 3 16 8-7 2-3 7zM13 13l7 7',
  arrow: 'M5 12h14m-5-5 5 5-5 5',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  undo: 'M4 10h11a6 6 0 0 1 0 12h-4M9 5l-5 5 5 5',
  layers: 'm12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
  branch: 'M6 8v8M6 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM6 16C6 10 18 15 18 8'
}
Object.assign(paths,{
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5Q17 3 12 6v14',
 arrange:'M4 3v18M8 5h12v5H8zM8 14h8v5H8z',
 minus:'M5 12h14',reset:'M3 5v6h6M3 11a9 9 0 1 1 2 7',enter:'M20 5v9H4m5-5-5 5 5 5',
 pin:'m14 3 7 7m-6-6-7 5H4l11 11v-4l5-7M4 20l6-6',
 back:'M19 18v-4q0-5-5-5H4m6-6L4 9l6 6',note:'M12 5v14M5 12h14',center:'M6 3H3v4m18 0V3h-4M3 17v4h4m10 0h4v-4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z'
})
function icon(name,size=17){return '<svg width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'}
const handle='<svg width="12" height="18" viewBox="0 0 12 18" fill="currentColor" aria-hidden="true">'+[3,9,15].map(y=>[3,9].map(x=>'<circle cx="'+x+'" cy="'+y+'" r="1.35"/>').join('')).join('')+'</svg>'

Object.assign(paths,{
 star:'M12 2.5l3 6.1 6.8 1-4.9 4.7 1.2 6.7-6.1-3.2L5.9 21l1.2-6.7-4.9-4.7 6.8-1z',menu:'M4 12h.1M12 12h.1M20 12h.1',home:'M4 10l8-7 8 7v10h-6v-6h-4v6H4z',folder:'M2 6q0-2 2-2h6l2 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z',upload:'M12 16V3M6 9l6-6 6 6M3 15v6h18v-6',mic:'M9 6a3 3 0 1 1 6 0v6a3 3 0 1 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4',grid:'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',table:'M3 4h18v16H3zM3 10h18M3 15h18M10 10v10',image:'M3 4h18v16H3zM4 17l6-6 4 4 2-2 5 5M16 8h.1',up:'m5 12 7-7 7 7M12 5v15',more:'M5 12h.5m6 0h.5m6 0h.5'
})
const $=(q,el=document)=>el.querySelector(q),all=(q,el=document)=>Array.from(el.querySelectorAll(q))
const app=$('#app'),dialog=$('#modal'),floating=$('#floating'),key='gitbrain-v4.0'
const esc=(t='')=>String(t).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const id=()=>crypto.randomUUID(),clone=structuredClone,blank=s=>`<div class="blank">${s}</div>`
const btn=(a,t,i='',c='',label=t)=>`<button type="button" data-a="${a}" class="${c}" title="${esc(label)}" aria-label="${esc(label)}">${i?icon(i):''}${esc(t)}</button>`
const ib=(a,i,s,c='')=>btn(a,'',i,'icon '+c,s)
const brand=`<button class="brand" data-a="start" aria-label="返回开始页"><span class="logo">${icon('branch',22)}</span>GitBrain</button>`
const stamp=t=>new Date(t).toLocaleString('zh-CN',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false})
function recent(t){const m=(Date.now()-t)/60000;return m<1?'刚刚':m<60?Math.floor(m)+' 分钟前':m<1440?Math.floor(m/60)+' 小时前':m<8640?Math.floor(m/1440)+' 天前':stamp(t)}
function node(title,parts,parent=null,section=0,q=''){return {id:id(),title,parts:parts.map(([name,text])=>({name,text})),parent,section,q,files:[]}}
function project(title,parts,children=[],age=0,art=0){
 const root=node(title,parts),nodes=[root,...children.map(([title,section,q,a])=>node(title,[['',a]],root.id,section,q))]
 const time=Date.now()-age*60000
 return {id:id(),title,time,art,nodes,materials:[],decisions:[],groups:[],versions:[{time,title:'初始文稿',nodes:clone(nodes)}]}
}
function sample(){
 const a=project('GitBrain 产品方案',[
 ['用户需求','整理一份项目文档时，作者常常会同时探索几种方案。在选定方向后，作者需要把决定写回原稿，并保留作出选择的理由。'],
 ['首期产品形态','第一版将以独立 Web 应用上线，提供分支探索与文稿编辑功能。'],
 ['验收标准','作者可以从不同讨论中选取材料，逐段审阅修改建议。交付时只导出正式文稿，保留本地版本历史。']],
 [['用户需求',0,'作者如何在不同方案间取舍？','把两条思路并排比较，标出分歧。选定方向后，将结论写回原文，保留讨论过程和选择理由。'],
 ['首期产品形态',1,'Web 与插件，先验证什么？','先在 Web 画布验证从划词到成稿的完整流程。插件只负责把聊天摘录带回项目，避免重复开发编辑器。']],3)
 a.star=true
 a.materials=[{id:id(),title:'访谈笔记 · 方案比较',text:'“我最怕改完以后找不到原话。能保留左右两版，最后只交一份就好了。”\n\n内容编辑，第二轮访谈',type:'摘录'}, {id:id(),title:'首期验收清单',text:'| 环节 | 目标 |\n| --- | --- |\n| 阅读 | 能定位到原句 |\n| 探索 | 同时比较两条思路 |\n| 收束 | 接受后才修改原稿 |',type:'表格'}]
 a.decisions=[{id:id(),title:'Web 优先，保留插件接口',why:'先验证独立写作流程，减少宿主差异带来的干扰。',time:a.time,targets:[a.nodes[2].id]}]
 const b=project('阅读中的注意力',[['提出问题','频繁切换页面时，读者需要重新定位上下文。怎样让旁生的问题保留下来，又不会打断主线？'],['观察方法','让读者连续阅读十分钟，记录离开原文的次数和回到上一段需要的时间。']],[['旁注与弹窗',0,'哪一种更轻？','旁注适合暂时存放疑问，弹窗适合快速获取一个定义。'],['阅读实验',1,'怎样定义中断？','阅读视线移出正文后，超过五秒未回到原段视为中断。']],132,1)
 const c=project('城市漫步指南',[['沿河的早晨','从旧码头出发，沿着河湾向北，经过两座小桥后在面包店旁停留。'],['午后的街区','穿过梧桐树下的旧街，去独立书店翻阅地方志。']],[['雨天路线',1,'下雨时去哪里？','把河边的停留改为参观城市建筑档案馆。']],1620,2)
 c.star=true
 return [a,b,c,project('播客选题 · 工具与创造力',[['开场','当工具越来越聪明，人还需要保留什么样的练习？']],[],4300,1),project('访谈提纲与研究方法',[['访谈目标','记录真实工作过程，优先询问上一次遇到的具体困难。']],[],6860,2)]
}
function notify(t){const el=$('#notice');el.textContent=t;el.classList.add('show');clearTimeout(timer);timer=setTimeout(()=>el.classList.remove('show'),2400)}
function popup(title,body,foot='',wide=false){
 floating.innerHTML=''
 dialog.className=wide?'wide':''
 dialog.innerHTML=`<div class="row"><h3 class="grow">${esc(title)}</h3>${ib('close','close','关闭')}</div><div class="dialogBody">${body}</div>${foot?'<div class="foot row">'+foot+'</div>':''}`
 if(!dialog.open)dialog.showModal()
 requestAnimationFrame(()=>$('.autofocus',dialog)?.focus())
}
function promptBox(title,initial,callback,action='确定'){
 popup(title,`<input class="autofocus" placeholder="输入名称" value="${esc(initial)}" maxlength="70">`,btn('close','取消')+btn('ok',action,'','primary'))
 const field=$('input',dialog)
 const accept=()=>{if(!field.value.trim())return field.focus(); dialog.close();callback(field.value.trim())}
 $('[data-a=ok]',dialog).onclick=accept
 field.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)accept()}
}
function art(k){
 let lines=''
 for(let i=0;i<34;i++){
 const t=i/33
 const d=k===0?`M-20 ${108+t*70} C85 ${158-t*126} 132 ${125+t*123} 206 ${59+t*85} S314 ${37+t*84} 395 ${107-t*94}`:k===1?`M${24+t*136} 205 Q${32+t*210} ${8-38*t} ${134+t*104} ${35+91*t} T${350+t*95} 65`:`M-10 ${120-95*t} C95 ${32+190*t} 197 ${-65+140*t} 260 ${65+70*t} S350 ${180-t*165} 380 101`
 lines+=`<path d="${d}" opacity="${.25+.45*Math.sin(t*3)}"/>`
 }
 return `<svg class="art" viewBox="0 0 360 182" preserveAspectRatio="xMidYMid slice" style="background:${k?'#efefef':'#ebf0ff'}" stroke="${k?'#727272':'#315ddf'}" stroke-width=".85" fill="none">${lines}</svg>`
}
const fav=x=>ib('star:'+x.id,'star',x.star?'取消收藏':'收藏','star'+(x.star?' on':''))
const recentFirst=()=>db.filter(x=>!x.deleted).sort((a,b)=>b.time-a.time)
function library(){
 stop();setPath('library')
 app.className='';clearTimeout(timer);$('#notice').classList.remove('show')
 p=null;observer?.disconnect();cancelAnimationFrame(anim);floating.innerHTML='';dialog.close()
 document.title='GitBrain V4 · 我的工作区'
 const items=recentFirst(),title={all:'我的工作区',fav:'我的收藏',trash:'回收站'}[filter]
 app.innerHTML=`<div class="rail">${brand}${btn('start','开始','spark')}${[['all','工作区','home'],['fav','我的收藏','star'],['trash','回收站','trash']].map(([k,t,i])=>btn('filter:'+k,t,i,filter===k?'active':'')).join('')}
 <div class="kicker">收藏项目</div>${items.filter(x=>x.star).slice(0,5).map(x=>`<div class="item">${icon('page',16)}<button data-a="open:${x.id}"><span class="ellipsis">${esc(x.title)}</span></button></div>`).join('')}
 <div class="railFoot">${icon('save')}保存在此浏览器</div></div>
 <main class="home"><div class="row"><h1 class="grow">${title}</h1>${btn('start','新建','plus','primary')}</div>
 ${filter==='all'?`<div class="lead">从一段原文开始，沿着问题继续探索。</div>${items.length?`<h3>接着上次的位置</h3><div class="shelf">${items.slice(0,3).map(x=>`<div tabindex="0" role="link" class="cover" data-a="open:${x.id}">${art(x.art)}${fav(x)}<div class="meta"><h3 class="ellipsis">${esc(x.title)}</h3><div class="row muted">${icon(viewIcons[x.view],15)}${progress(x)}<span class="push">${recent(x.time)}</span></div></div></div>`).join('')}</div>`:''}`:''}
 <div class="table"><div class="tabs"><b>${filter==='trash'?'最近删除':filter==='fav'?'已收藏':'全部项目'}</b><label class="search push">${icon('find',16)}<input id="query" placeholder="搜索项目" value="${esc(query)}"></label></div><div id="rows"></div></div></main>`
 $('#query').oninput=e=>{query=e.target.value;rows()};rows()
}
function rows(){
 const items=(filter==='trash'?db.filter(x=>x.deleted):recentFirst().filter(x=>filter!=='fav'||x.star)).filter(x=>x.title.toLowerCase().includes(query.toLowerCase()))
 $('#rows').innerHTML=items.length?`<div class="listrow labels"><span>项目名称</span><span>分支</span><span>素材</span><span>上次编辑</span><span></span></div>`+items.map(x=>`<div class="listrow"><button data-a="${x.deleted?'restore':'open'}:${x.id}">${icon('page')}<span class="ellipsis">${esc(x.title)}</span></button><span>${x.nodes.length-1}</span><span>${x.materials.length}</span><span>${recent(x.time)}</span>${ib((x.deleted?'restore:':'project:')+x.id,x.deleted?'undo':'menu',x.deleted?'恢复项目':'项目选项')}</div>`).join(''):blank(query?'没有匹配的项目':filter==='trash'?'回收站为空':'这里还没有项目')
}


const byId=k=>p.nodes.find(n=>n.id===k),root=()=>p.nodes[0],kids=n=>p.nodes.filter(c=>c.parent===n.id),mat=k=>p.materials.find(m=>m.id===k),paper=k=>$('#n'+k)
const body=n=>n.parts.map(v=>(v.name?'## '+v.name+'\n\n':'')+v.text).join('\n\n')
const doc=n=>'# '+n.title+'\n\n'+body(n)
const count=n=>body(n).replace(/[#\s]/g,'').length+' 字'
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max))
const option=(a,t,n,i)=>`<button class="opt" data-a="${a}">${icon(i,19)}<div class="grow"><b>${esc(t)}</b>${n?'<small>'+esc(n)+'</small>':''}</div>${icon('arrow',15)}</button>`
function depth(n){let i=0;while(n.parent&&byId(n.parent)){i++;n=byId(n.parent)}return i}
function table(text){
 return '<table>'+text.split('\n').filter(x=>x.trim()&&!/^\|?[\s\-:|]+$/.test(x)).map((row,i)=>'<tr>'+row.replace(/^\||\|$/g,'').split('|').map(c=>i?'<td>'+esc(c.trim())+'</td>':'<th>'+esc(c.trim())+'</th>').join('')+'</tr>').join('')+'</table>'
}
function menu(el,html){
 const r=el.getBoundingClientRect()
 floating.innerHTML='<div class="menu">'+html+'</div>'
 const box=floating.firstChild
 box.style.left=clamp(r.right-box.offsetWidth,10,innerWidth-box.offsetWidth-10)+'px';box.style.top=clamp(r.bottom+6,12,innerHeight-box.offsetHeight-12)+'px'
}
document.addEventListener('pointerdown',e=>{if(!floating.contains(e.target))floating.innerHTML=''})
function selection(){return sel.map(byId).filter(Boolean)}
function simple(n){return n.parts.map(v=>v.text).join('\n')}
function short(s,l=25){return s.length>l?s.slice(0,l)+'…':s}
function parse(text){
 const parts=[]
 for(const block of text.trim().split(/(?=^## )/m)){
  const m=block.match(/^## (.*)(?:\n|$)/)
  parts.push({name:m?m[1]:'',text:(m?block.slice(m[0].length):block).trim()})
 }
 return parts.length?parts:[{name:'',text:''}]
}

Object.assign(paths,{back:'M20 12H4m7-7-7 7 7 7',side:'M3 4h18v16H3zM15 4v16',mark:'M4 16l11-13 6 5-11 13-6-5ZM2 21h8',link:'M10 6l2-2a5.6 5.6 0 0 1 8 8l-3 3M14 18l-2 2a5.6 5.6 0 0 1-8-8l3-3M8 16l8-8',send:'M12 19V5M5 12l7-7 7 7',note:'M4 4h16v11l-5 5H4zM14 20v-6h6M8 9h8',bookmark:'M6 4q0-1 1-1h10q1 0 1 1v18l-6-4-6 4z',speech:'M9 5a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0zM5 10v1a7 7 0 1 0 14 0v-1M12 18v4',penbox:'M13 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M10 14l1-4 8-8 3 3-8 8z'})
const viewIcons={read:'book',explore:'branch',write:'pen'},views={read:'阅读',explore:'探索',write:'写作'}
const settings=JSON.parse(localStorage.getItem(key+'-settings')||'{"font":18,"motion":true}')
let p,timer,filter='all',query='',hot,rail='toc',closed=false,inspector,sel=[],mode=false,overview=false,board,scene,lines,positions={},offset={x:0,y:0},scale=1,anim,observer,drag,pan,focusId=false,returning,saveTimer,sourceChoice,reviewState,thread,writerSide=true,composition=false
const mobile=()=>innerWidth<850
const ease='cubic-bezier(.2,.78,.25,1)'
const motion=()=>settings.motion&&!matchMedia('(prefers-reduced-motion:reduce)').matches
function appear(el,from='translateY(9px)'){if(el&&motion())el.animate([{opacity:0,transform:from},{opacity:1,transform:'none'}],{duration:250,easing:ease})}
function initProject(x){
 Object.assign(x,{view:'read',readY:0,progress:0,marks:[],threads:[],notes:[],versions:[],writer:{title:'',blocks:[],cursor:0,scroll:0},hot:x.nodes[1]?.id||x.nodes[0].id})
 for(const n of x.nodes.slice(1)){n.kind='ai';n.turns=[{q:n.q,a:simple(n)}]}
 return x
}
function examples(){
 const [a,b,c,d,e]=sample().map(initProject)
 b.nodes[0].parts=[
 {name:'',text:'你正在读一篇文章。读到第三段，遇见一个陌生的概念，于是打开新的标签页查资料。十分钟后你回到了原文，却想不起刚才为什么要查它。'},
 {name:'注意力去了哪里',text:'我们很容易把这次中断归结为分心。但读者离开文章，可能恰恰是因为读得足够认真，想弄清一个问题。\n\n读者要记住的其实有两件事，一件是原文讲到了哪里，另一件是刚才那个问题为什么值得问。多数阅读工具能记住页码，却很难替人记住后一件事。'},
 {name:'给问题留一个位置',text:'试想一下，读者可以把疑问留在原句旁边。一个不影响理解的小问题，先记下来，等这一节读完再看。如果它恰好是理解下一段的关键，就在原地问清楚。\n\n这两种动作的差别，在于读者能否自己决定什么时候停下来。'},
 {name:'从问题到观点',text:'读完一章，回头看散落在页边的疑问。你会发现，其中几条在讨论同一件事，只是切入的角度不同。把它们放在一起，试着用自己的话写一句结论。\n\n新的文章常常从这句话开始。'},
 {name:'一个可以试试的小实验',text:'找两篇长度相近的文章。第一篇读到问题就去搜索，第二篇先把问题记在旁边。读完后比较自己记住了什么，哪些问题仍然想继续追问，又有哪些想法值得写下来。'}]
 b.time=Date.now()-60000
 b.nodes[1].section=2;b.nodes[2].section=4
 for(const [project,quotes] of [[b,['把疑问留在原句旁边','比较自己记住了什么']],[a,['同时探索几种方案','分支探索与文稿编辑']]]){
  quotes.forEach((quote,i)=>{
   const child=project.nodes[i+1],main=project.nodes[0]
   if(project===a&&!i)child.title='如何在方案间取舍？'
   if(project===a&&i)child.title='先验证 Web 还是插件？'
   const at=main.parts[child.section].text.indexOf(quote)
   Object.assign(child,{quote,at,field:'text'})
   project.threads.push({id:id(),node:main.id,section:child.section,at,text:quote,field:'text',branch:child.id,turns:clone(child.turns)})
  })
 }
 b.notes.push({id:id(),section:1,at:0,text:'我们很容易把这次中断归结为分心',comment:'读者离开原文，可能是在主动探索。能不能把阅读位置和提问动机一起保存？'})
 a.view='explore';c.view='write';c.writer.title='从旧码头出发';c.writer.blocks=[{name:'沿河的早晨',text:'清晨从旧码头向北走，河边的小店刚刚开门。',refs:[refFor(c.nodes[0])]}]
 return [b,a,c,d,e]
}
function refFor(n){return {id:n.id,title:n.title,text:simple(n),section:n.section||0,source:n.parent?n.id:undefined}}
let db=JSON.parse(localStorage.getItem(key)||'null')||examples()
function save(touch=true){
 if(p&&touch)p.time=Date.now()
 try{localStorage.setItem(key,JSON.stringify(db));return true}catch{notify('浏览器存储空间不足，请先导出文稿');return false}
}
function defer(){clearTimeout(saveTimer);saveTimer=setTimeout(()=>save(false),170)}
window.addEventListener('pagehide',()=>save(false))
function progress(x){return x.view==='read'?(x.progress?'读至 '+x.progress+'%':'阅读原文'):x.view==='explore'?(x.nodes.length-1)+' 条分支':wordCount(x.writer)+' 字草稿'}
function wordCount(w){return w.blocks.reduce((s,v)=>s+v.text.replace(/\s/g,'').length,0)}
function setPath(path){if(location.hash!=='#'+path)history.pushState(null,'','#'+path)}
function stop(){
 clearTimeout(saveTimer);clearTimeout(timer);$('#notice').classList.remove('show');save(false);cancelAnimationFrame(anim);observer?.disconnect()
 dialog.close();floating.innerHTML='';inspector=null;thread=null;drag=null
 if(CSS.highlights)CSS.highlights.clear()
}
function begin(){
 stop();p=null;setPath('start');query='';app.className='entry';app.scrollTop=0
 document.title='GitBrain V4 · 开始'
 app.innerHTML=`<header>${brand}<div class="row entrynav">
 <button data-a="recent" aria-label="最近话题" aria-expanded="false">${icon('history',18)}<span>最近话题</span>${icon('down',14)}</button>
 <button data-a="library">${icon('grid',17)}<span>我的工作区</span></button>
 ${ib('settings','settings','设置')}</div></header>
 <main><svg class="wave" viewBox="0 0 340 112" fill="none" aria-hidden="true"><defs><linearGradient id="ink" x1="0%" x2="100%"><stop stop-color="#bbb" stop-opacity="0"/><stop offset=".25" stop-color="#888"/><stop offset=".52" stop-color="#333"/><stop offset=".78" stop-color="#888"/><stop offset="1" stop-color="#bbb" stop-opacity="0"/></linearGradient></defs>
 ${Array.from({length:32},(_,i)=>{const t=i/31;return `<path stroke="url(#ink)" stroke-width=".95" stroke-opacity=".63" d="M0 ${64-t*15} C65 ${65+t*16} 75 ${-84+t*185} 162 ${52+t*15} S260 ${48-117*t} 340 ${54+t*16}"/>`}).join('')}</svg>
 <div class="prompt-entry"><textarea id="initial" rows="1" aria-label="在这里输入你的想法" placeholder="在这里输入你的想法"></textarea></div>
 <div class="entrybar">${ib('attach','plus','添加文件或链接')+ib('speech','speech','语音输入')+btn('free','自由写作','penbox','free')}<button class="send" disabled data-a="send" title="发送 · Enter，换行 · Shift + Enter" aria-label="发送">${icon('send',20)}</button></div></main>`
 const input=$('#initial')
 input.oninput=()=>{$('.send').disabled=!input.value.trim();input.style.height='auto';input.style.height=input.scrollHeight+'px'}
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();submitEntry()}}
 input.onpaste=e=>{const f=e.clipboardData.files[0];if(f){e.preventDefault();loadFile(f,'new')}}
 if(!mobile())input.focus()
}
function newProject(title,parts,view='read',extra={}){
 const x=initProject(project(title,parts.map(t=>[t.name||'',t.text]),[],0,db.length%3))
 Object.assign(x,extra,{view});db.unshift(x);openProject(x)
}
function openProject(x,view){
 stop();p=x;writingTab='related';hot=byId(x.hot)?x.hot:root().id;returning=null;mode=false;sel=[];positions={};overview=false;closed=mobile();rail='toc';writerSide=!mobile()
 enter(view||x.view,{resume:true})
}
function submitEntry(){
 const text=$('#initial').value.trim()
 if(!text)return
 if(/^https?:\/\/\S+$/i.test(text))return linkDialog(text)
 if(text.length>120||text.includes('\n')||/^# /.test(text))return loadText(text,'','new')
 const title=short(text,36)
 const a=respond(text,'',[])
 newProject(title,[{name:'',text:a},{name:'值得继续的问题',text:'这和我的实际经历有什么联系？哪些条件改变后，刚才的判断就不再成立？'}],'read',{originalQuestion:text})
}
function showSettings(){
 popup('阅读设置',`<label>正文字号</label><div class="row fontSetting">${[16,18,20,22].map(t=>btn('font:'+t,t+' px','',settings.font===t?'on':'plain')).join('')}</div><label>界面动效</label><div class="row">${btn('motion','平滑切换',settings.motion?'check':'minus','plain')}</div><div class="quote">项目保存在当前浏览器。此样稿使用本地模拟问答与语音转写。</div>`,btn('close','完成','','primary'))
}
function enter(view,opts={}){
 const old=p.view,from=$('.reading')?.getBoundingClientRect()
 stop();p.view=view;p.hot=hot;save(false);setPath(p.id+'/'+view)
 app.className='project '+view;app.scrollTop=0
 document.title=p.title+' · '+views[view]+' · GitBrain V4'
 if(old!==view){closed=mobile()||view==='explore';mode=false;sel=[];overview=false}
 app.innerHTML=`<header class="top"><div class="row">${ib('side','panel','切换侧栏')+brand}<button class="projectName ellipsis" data-a="library" title="我的工作区">${esc(p.title)}</button></div>
 <nav>${Object.keys(views).map(k=>btn('view:'+k,views[k],viewIcons[k],view===k?'on':'')).join('')}</nav>
 <div class="row topTools">${(returning&&view==='read'?btn('resumeWrite','回到写作','back','returnLink'):'')+ib('find','find','查找')+ib('library','grid','我的工作区')+(view==='write'?ib('history','history','版本历史')+ib('saveVersion','bookmark','保存版本')+btn('export','导出','export','primary'):view==='read'?ib('settings','settings','设置'):ib('auto','arrange','自动排布'))}</div></header>
 <div class="side"></div><div id="work"></div><div id="dock"></div>`
 app.classList.toggle('closed',closed)
 sidebar()
 if(view==='read')reading(opts)
 else if(view==='explore')explore(opts,from)
 else writing(opts)
}
function navItem(a,t,i='page',active=false,extra=''){return `<button class="node ${active?'active':''}" data-a="${a}" title="${esc(t)}">${icon(i,16)}<span class="ellipsis grow">${esc(t)}</span>${extra}</button>`}
function sidebar(){
 const el=$('.side');if(!el)return
 let content=''
 if(p.view==='read'){
  const entries=annotations()
  content=`<div class="tabs">${btn('rail:toc','目录','',rail!=='notes'?'active':'')+btn('rail:notes','旁注 '+entries.length,'',rail==='notes'?'active':'')}</div>`
  content+=rail==='notes'?entries.map(x=>navItem('annotation:'+x.id,short(x.comment||x.turns?.[0]?.q||x.text,25),x.comment?'pen':x.turns?'chat':'mark')).join('')||blank('划选正文，记下想法'):
  navItem('locate:top',root().title,'book',true)+root().parts.map((v,i)=>v.name?navItem('locate:'+i,v.name,'bullet'):'').join('')+'<div class="kicker">阅读材料</div>'+p.materials.map(m=>navItem('material:'+m.id,m.title,'page')).join('')+navItem('addMaterial','添加材料','plus')
 }else if(p.view==='explore'){
  content='<div class="kicker">探索大纲</div>'+p.nodes.map(n=>navItem('go:'+n.id,n.title,n.parent?n.kind==='thought'?'pen':'branch':'book',hot===n.id)).join('')+navItem('thought','记下想法','plus')+'<div class="kicker">分组</div>'+p.groups.map(g=>navItem('group:'+g.id,g.title,'layers')).join('')+navItem('decisions','观点与决策','check')
 }else{
  content='<div class="kicker">文稿大纲</div>'+navItem('focusBlock:0',p.writer.title||'未命名文稿','page',true)+p.writer.blocks.map((v,i)=>navItem('focusBlock:'+i,v.name||short(v.text,14)||'空白段落','bullet')).join('')+navItem('sectionAdd','新增章节','plus')+navItem('history','版本历史','history')
 }
 el.innerHTML=content+'<div class="base">'+navItem('library','我的工作区','grid')+navItem('start','开始','home')+'</div>'
}
function navigate(){
 const [key,view]=location.hash.slice(1).split('/'),x=db.find(x=>x.id===key&&!x.deleted)
 if(x)openProject(x,views[view]?view:x.view)
 else if(key==='library')library()
 else begin()
}
window.addEventListener('popstate',navigate)
