// Roles, attributes, groups and edges arrive with the answer. No executable
// model output is inserted into the DOM, evaluated or sent to dsh tools.
function grow(plan,items,rows,question,example=false){
 const first=!g.nodes.length&&!example
 const centre=example?{x:415,y:0}:nextPoint(),map=new Map(),levels=new Map(),made=[]
 const baseX=centre.x+(first?438:0)
 const oldCenter=bound(picked().map(edgeRect))
 const baseY=items.length?oldCenter.y+oldCenter.h/2:centre.y+100
 const colors=['iris','peach','jade','blue','gold']
 for(const n of plan.nodes)levels.set(n.level,(levels.get(n.level)||0)+1)
 const seen=new Map()
 change(example?'':'已生成草稿',()=>{
  if(!g.nodes.length&&g.title==='新画布')g.title=clip(question,26)
  if(first){
   const q=cell('我的问题','ask',[question],centre.x,centre.y)
   g.nodes.push(q);made.push(q)
   items=[{id:q.id}];rows=Logic.resolve(g,items,false)
  }
  for(const item of plan.nodes){
   const i=seen.get(item.level)||0
   const blocks=item.fields.map(f=>({...part(f.text,f.style),label:f.label}))
   const row=cell(item.title,'draft',blocks,0,0)
   if(example)row.kind=item.level?'final':'reply';row.role=item.role;row.tone=colors[(item.level+i)%colors.length]
   row.prompt=question
   if(!example&&!first&&items.length===1&&/加|补|扩充|完善|续写/.test(question))row.addTarget=items[0].id
   const count=levels.get(item.level)
   const point=example?{x:item.level?830:415,y:item.level?134:i*262}:vacant(baseX+item.level*465,baseY-118+(i-(count-1)/2)*417)
   row.x=point.x;row.y=point.y
   const incoming=plan.links.filter(l=>l.to===item.key)
   const sources=incoming.filter(l=>/^\d+$/.test(l.from)).map(l=>rows[Number(l.from)-1]).filter(Boolean)
   row.source=clone(sources)
   for(const link of incoming){
    const parent=map.get(link.from)
    if(parent){
     g.edges.push(wire(parent.id,row.id,{label:link.label}))
     row.source.push({id:parent.id,rev:1,whole:true,title:parent.title,parts:clone(parent.parts)})
    }else{
     const r=rows[Number(link.from)-1];if(!r)continue
     const selPart=items.find(x=>x.id===r.id&&x.text)
     g.edges.push(wire(r.id,row.id,{shallow:true,label:link.label,...(!r.whole?{parts:r.parts.map(p=>p.id)}:{}),...(selPart?{excerpt:selPart.text}:{})}))
    }
   }
   if(!incoming.length&&rows.length){
    row.source=clone(rows)
    g.edges.push(...linksFor(items,row.id,!anc))
   }
   map.set(item.key,row);made.push(row);g.nodes.push(row)
   seen.set(item.level,i+1)
  }
  for(const group of plan.groups){
   g.groups.push({id:uid(),title:group.title,members:group.members.map(k=>map.get(k).id),folded:false})
  }
  const ends=made.filter(n=>!g.edges.some(e=>e.from===n.id))
  sel=ends.map(n=>({id:n.id}));anc=ends.length===1
  input.value='';mode='ask'
  if(!example)g.example=false
 },{focus:made.length===1})
 if(made.length>1&&!example&&made.every(n=>node(n.id))){
  prior=locationRecord()
  const range=bound(made.map(rect))
  const zoom=Math.min(1.1,(world.clientWidth-104)/range.w,(world.clientHeight-260)/range.h)
  if(zoom<.63)reveal(made.at(-1),true);else center(range,zoom)
  save()
 }
}
function skyExample(){
 const plan={nodes:[
  {key:'day',level:0,title:'太阳还很高',role:'白天',fields:[{text:'日光经过的空气较少。空气分子把蓝光散向四周。',style:'text',label:'蓝光散射'}]},
  {key:'late',level:0,title:'太阳靠近地平线',role:'傍晚',fields:[{text:'穿过的大气更厚，更多短波光离开直射路径。',style:'text',label:'光程增加'}]},
  {key:'compare',level:1,title:'我们看到的光从哪里来？',role:'观察结论',fields:[{text:'看蓝天，主要看到散射光。看落日附近，直达的阳光里红橙光的比例更高。',style:'text',label:'区别在于方向'}]}
 ],links:[{from:'1',to:'day',label:'抬头看'},{from:'1',to:'late',label:'看远处'},{from:'day',to:'compare',label:'散射光'},{from:'late',to:'compare',label:'直射光'}],groups:[]}
 const n=g.nodes[0]
 if(!n)return
 select([{id:n.id}])
 grow(plan,sel,resolve(),'为什么日落时又变成了红色？',true)
 fit();if(view.z<.56)reveal(g.nodes.at(-1),true)
}
