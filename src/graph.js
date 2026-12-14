// Selection determines what may leave the canvas. Layout and grouping never do.
const Logic=(()=>{
  function resolve(g,sel,ancestors=false){
    const nodes=new Map(g.nodes.map(n=>[n.id,n]));
    const incoming=new Map(), requested=new Map(), pending=[];
    if(ancestors)for(const edge of g.edges){
      if(edge.cut)continue;
      if(!incoming.has(edge.to))incoming.set(edge.to,[]);
      incoming.get(edge.to).push(edge)
    }
    function include(id,parts,text,direct,shallow=false){
      const n=nodes.get(id);
      if(!n||!n.parts.length)return;
      let item=requested.get(id);
      // An explicit component selection must not expand via another selected child.
      if(!direct&&item?.direct)return;
      if(item?.whole){if(ancestors&&!shallow&&!parts?.length&&!text&&!item.expanded){pending.push(id);item.expanded=true}return;}
      const subset=parts?.length?n.parts.filter(p=>parts.includes(p.id)):n.parts;
      if(!subset.length)return;
      if(!item){
        item={direct,whole:false,blocks:new Set(),quotes:new Map()};
        requested.set(id,item)
      }
      if(typeof text==='string'){
        if(!text.trim())return;
        // Excerpts are snapshots, even if the source has since been edited.
        const part=subset.find(p=>p.text.includes(text))||subset[0];
        if(!item.quotes.has(part.id))item.quotes.set(part.id,new Set());
        item.quotes.get(part.id).add(text)
      }else if(parts?.length){
        for(const p of subset)item.blocks.add(p.id)
      }else{
        item.whole=true;
        if(ancestors&&!shallow){pending.push(id);item.expanded=true}
      }
    }
    for(const s of sel)include(s.id,s.part!=null?[s.part]:null,s.text,true);
    // Only a first, unrestricted visit can enqueue a node, even in a cycle.
    while(pending.length){
      const id=pending.pop();
      for(const e of incoming.get(id)||[])include(e.from,e.parts,e.excerpt||undefined,false,!!e.shallow)
    }
    const rows=[];
    for(const n of g.nodes){
      const item=requested.get(n.id);
      if(!item)continue;
      const parts=[];
      for(const p of n.parts){
        const full=item.whole||item.blocks.has(p.id),quotes=item.quotes.get(p.id);
        if(full||quotes?.size)parts.push({id:p.id,text:full?p.text:[...quotes].join('\n'),type:p.type,...(full&&p.label?{label:p.label}:{}),...(full&&p.type==='todo'?{done:!!p.done}:{})})
      }
      if(parts.length)rows.push({id:n.id,title:n.title,rev:n.rev,parts,direct:item.direct,whole:item.whole})
    }
    return rows
  }

  function line(p){return (p.label?p.label+'　':'')+(p.type==='todo'&&p.done!=null?(p.done?'已完成　':'待办　'):'')+p.text}
  function payload(rows,question){
    if(!rows.length)return question;
    const materials=rows.map((row,i)=>{
      const heading='['+(i+1)+']'+(row.whole&&row.title?' '+row.title:'');
      return [heading,...row.parts.map(line)].join('\n')
    });
    return '以下是我选取的材料，请仅作为参考。\n\n'+materials.join('\n\n')+'\n\n我的问题\n'+question
  }

  function valid(g){
    const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
    const str=(x,max)=>typeof x==='string'&&x.length<=max;
    const id=x=>str(x,128)&&/^[a-zA-Z0-9_-]+$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
    const list=(a,max)=>Array.isArray(a)&&a.length<=max;
    const coords=x=>Number.isFinite(x)&&Math.abs(x)<=1e8;
    const index=new Map(),edges=new Set(),groups=new Set();
    let budget=5000000,blocks=32000,refs=64000;
    const text=(s,max)=>str(s,max)&&(budget-=s.length)>=0;
    if(!object(g)||!list(g.nodes,2000)||!list(g.edges,16000)||!list(g.groups,2000))return false;
    for(const n of g.nodes){
      if(!object(n)||!id(n.id)||index.has(n.id)||!text(n.title,2048)||!str(n.kind,64)||
        !Number.isSafeInteger(n.rev)||n.rev<0||!Number.isFinite(n.time)||n.time<0||
        !coords(n.x)||!coords(n.y)||!list(n.parts,256)||!n.parts.length)return false;
      const ids=new Set();
      for(const p of n.parts){
        if(--blocks<0||!object(p)||!id(p.id)||ids.has(p.id)||!str(p.type,64)||!text(p.text,100000))return false;
        ids.add(p.id)
      }
      index.set(n.id,ids)
    }
    function references(values,available,max){
      if(!list(values,max)||(refs-=values.length)<0)return false;
      return values.every(k=>available.has(k))&&new Set(values).size===values.length
    }
    for(const e of g.edges){
      if(!object(e)||!id(e.id)||edges.has(e.id)||e.from===e.to||!index.has(e.from)||!index.has(e.to)||
         typeof e.cut!=='boolean'||(e.shallow!=null&&typeof e.shallow!=='boolean')||(e.parts!=null&&!references(e.parts,index.get(e.from),256))||
         (e.excerpt!=null&&!text(e.excerpt,100000)))return false;
      edges.add(e.id)
    }
    for(const group of g.groups){
      if(!object(group)||!id(group.id)||groups.has(group.id)||!text(group.title,2048)||
        typeof group.folded!=='boolean'||!references(group.members,index,2000))return false;
      groups.add(group.id)
    }
    return true
  }

  function intersect(x1,y1,x2,y2,points){
    if(!Array.isArray(points)||![x1,y1,x2,y2].every(Number.isFinite))return false;
    const orient=(a,b,c,d,x,y)=>{
      const p=(c-a)*(y-b),q=(d-b)*(x-a);
      return Math.abs(p-q)<=Number.EPSILON*8*(Math.abs(p)+Math.abs(q))?0:Math.sign(p-q)
    };
    const overlap=(a,b,c,d)=>Math.min(a,b)<=Math.max(c,d)&&Math.min(c,d)<=Math.max(a,b);
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      if(![a?.x,a?.y,b?.x,b?.y].every(Number.isFinite))continue;
      if(!overlap(x1,x2,a.x,b.x)||!overlap(y1,y2,a.y,b.y))continue;
      if(orient(x1,y1,x2,y2,a.x,a.y)*orient(x1,y1,x2,y2,b.x,b.y)<=0&&
         orient(a.x,a.y,b.x,b.y,x1,y1)*orient(a.x,a.y,b.x,b.y,x2,y2)<=0)return true
    }
    return false
  }
  return {resolve,payload,valid,intersect,line}
})();
