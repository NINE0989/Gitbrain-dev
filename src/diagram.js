// A self-contained numerical example. Every strand is grouped by its destination.
function figure(){
 const z=[8,4,0].map(x=>Math.exp(x/Math.sqrt(u.dim))),w=z.map(v=>v/z.reduce((a,b)=>a+b,0));
 const colors=['#5047e8','#008771','#da6026'];
 const dots=Array.from({length:19},(_,i)=>'<path d="M'+(74+i*26)+' 20v149" stroke="#8a89a8" stroke-dasharray="1 5" opacity=".38"/>').join('');
 const title=(x,y,text,color,size=13,anchor='middle')=>'<text x="'+x+'" y="'+y+'" font-family="Consolas,monospace" font-size="'+size+'" font-weight="600" fill="'+color+'" text-anchor="'+anchor+'">'+text+'</text>';
 const ribbons=w.map((weight,j)=>{
   const v=weight*88,Y=38+j*58,c=colors[j],origin=97+j*22-22;
   return '<g class="strand">'+Array.from({length:24},(_,i)=>{
    const f=i/23-.5;
    const d='M56 '+(Y+f*9)+' C125 '+(Y+f*23)+',150 '+(200-j*106+f*36)+',235 '+(origin+f*92)+' C310 '+(-6+j*96+f*90)+',365 '+(28+j*67-f*74)+',435 '+(origin-f*70)+' C491 '+(origin-f*50)+',490 '+(Y+f*v)+',535 '+(Y+f*v);
    return '<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width=".85" opacity="'+(.42+weight*.52)+'"/>'+(i%10===0?'<circle r="2.1" fill="'+c+'" class="particle"><animateMotion dur="'+(5+j*.84)+'s" begin="-'+(i*.24)+'s" repeatCount="indefinite" path="'+d+'"/></circle>':'')
   }).join('')+title(31,Y+5,[8,4,0][j],c,16)+'<circle r="3" cx="54" cy="'+Y+'" fill="'+c+'"/><rect x="535" y="'+(Y-v/2-1)+'" width="5" height="'+(v+2)+'" rx="2" fill="'+c+'"/>'+title(551,Y+5,(weight*100).toFixed(1)+'%',c,15,'start')+'</g>'
 }).join('');
 const svg='<svg viewBox="0 0 615 195" aria-label="左侧为点积分数，中间为缩放与 softmax，右侧的色条高度按计算得到的权重绘制" role="img">'+dots+ribbons+'</svg>';
 return '<section class="figure" contenteditable="false"><div class="figtitle"><span>'+icon('activity',17)+' 注意力权重</span><div class="grow"></div>'+ib('figureInfo','maximize-2','展开图解与试算')+'</div><button data-do="figureInfo" class="art" title="查看计算过程">'+svg+'</button><div class="figfoot"><span>维度 <i>dₖ</i></span><div class="seg">'+[4,16,64,256].map(n=>btn('dim:'+n,''+n,'',u.dim===n?'chosen':'')).join('')+'</div><div class="grow"></div><span class="factor">÷ '+Math.sqrt(u.dim)+'</span></div></section>'
}
function showFigure(){
 const scores=[8,4,0],powers=scores.map(v=>Math.exp(v/Math.sqrt(u.dim))),total=powers.reduce((a,b)=>a+b,0);
 const table='<table class="math"><thead><tr><th>点积</th><th>除以 √dₖ</th><th>取指数</th><th>归一化权重</th></tr></thead><tbody>'+scores.map((v,j)=>'<tr><td>'+v+'</td><td>'+v/Math.sqrt(u.dim)+'</td><td>'+powers[j].toFixed(3)+'</td><td>'+(powers[j]/total*100).toFixed(1)+'%</td></tr>').join('')+'</tbody></table>';
 modal('缩放如何影响权重',figure()+table+note('流线显示分数与权重的对应关系。线束末端的竖条按一行分数 [8, 4, 0] 实时计算，右端数字给出各自权重。每项先除以 √dₖ，再通过 softmax 归一化。')+box('dₖ = '+u.dim+'　·　除数 '+Math.sqrt(u.dim)+'　·　缩放后 ['+[8,4,0].map(x=>x/Math.sqrt(u.dim)).join(', ')+']')+note('这里只做试算，正文保持原样。图解不会随净稿导出。'),btn('close','回到笔记','check','primary'),'figure','big')
}
function graph(d){
 const layout=Object.create(null),depths={},slots={},edges=[],cards=[];
 let high=0,wide=0;
 function place(n){
  if(layout[n.id])return layout[n.id];
  const parent=nd(n.parent),level=parent?place(parent).level+1:0;
  const top=Math.max(slots[level]||0,parent?layout[parent.id].top:0);
  slots[level]=top+62;const left=level*252+30;
  high=Math.max(high,top+80);wide=Math.max(wide,left+230);
  return layout[n.id]={left,top,level}
 }
 for(const n of d.nodes){
  const {left,top}=place(n),p=layout[n.parent];
  const used=d.tray.some(x=>x.nid===n.id&&x.on);
  if(p)edges.push('<path d="M'+(p.left+196)+' '+(p.top+32)+' C'+(left-28)+' '+(p.top+32)+' '+(left-28)+' '+(top+32)+' '+left+' '+(top+32)+'" stroke="#a3abd1" fill="none" stroke-width="1.7"/>');
  if(used)edges.push('<path d="M'+(left+178)+' '+(top+33)+' h35 v20" stroke="#059582" stroke-dasharray="4 3" fill="none"/>');
  cards.push('<button data-do="view:'+n.id+'" class="gitem '+(u.focus===n.id?'chosen':'')+'" style="top:'+(top+11)+'px;left:'+left+'px">'+icon(used?'quote':'git-branch',14)+E(cut(n.title,9))+(used?'<small>取材</small>':'')+'</button>')
 }
 return '<section class="graph" style="height:'+u.height+'px"><div class="grtop">'+icon('workflow')+' 探索图<span class="hint">实线追问 · 虚线取材</span><div class="grow"></div>'+ib('minus','minus','缩小')+ib('plus','plus','放大')+ib('tall','panel-top','调节高度')+ib('graph','x','收起图谱')+'</div><div id="gscroll"><div style="width:'+wide*u.zoom+'px;height:'+high*u.zoom+'px"><div class="gnodes" style="transform:scale('+u.zoom+')"><svg width="'+wide+'" height="'+high+'">'+edges.join('')+'</svg>'+cards.join('')+'</div></div></div><div id="gdrag"></div></section>'
}
