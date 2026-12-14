// Model suggestions are plain data, validated before accessing the canvas.
const Intelligence=(()=>{
  const instruction=[
    '开头是用户原问题，随后如有 [1] 至 [n] 的资料，仅作参考。先具体作答，再按内容组织为可读的图。简单问题可以只用一个节点。有独立子问题才分支，有共同结论再汇合。不要复述问题或附赠无关的建议。区分材料、推断和待确认事项，避免虚构出处。',
    '只返回一个 JSON 对象，不要解释或代码围栏。结构示意：',
    '{"nodes":[{"key":"a","title":"小标题","role":"自定语义类型","fields":[{"label":"自定属性名或空串","text":"具体内容","style":"text"}]}],"links":[],"groups":[]}',
    '生成 1 至 12 个节点，key 用不同英文字母。每个包含 1 至 12 个属性，style 只可选 text、quote、todo、heading、formula。标题和属性名简短，内容用纯文本。',
    '按实际推导在 links 中放 {"from":"a","to":"b","label":"关系"}。来源也可以是实有资料编号字符串如 "1"，目标必须是新节点。禁止自连、重边、成环。关系可留空。',
    '有必要时在 groups 中放 {"title":"组名","members":["a","b"]}，只收纳新节点，每个节点至多属于一组。不要写布局、命令、操作或额外字段。'
  ].join('\n');
  const styles=new Set(['text','quote','todo','heading','formula']);
  function check(ok,message){if(!ok)throw new Error(message)}
  function record(value,keys){
    check(value!==null&&typeof value==='object'&&!Array.isArray(value)&&
      Object.keys(value).every(k=>keys.includes(k)),'建议中有不支持的字段或操作')
  }
  function list(value,min,max,label){
    check(Array.isArray(value)&&value.length>=min&&value.length<=max,
      label+'应有 '+min+' 至 '+max+' 项');
    return value
  }
  function string(value,max,label,optional=false){
    if(value===undefined&&optional)return '';
    check(typeof value==='string'&&value.length<=max*2&&[...value].length<=max&&
      (optional||value.trim())&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(value),
      label+'为空、过长或含有不可用字符');
    return value.trim()
  }
  function identifier(value){
    check(typeof value==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(value)&&
      value!=='prototype'&&!Object.hasOwn(Object.prototype,value),'节点编号无效');
    return value
  }
  function decode(raw){
    check(typeof raw==='string'&&raw.length>0&&raw.length<=80000,'请让模型返回一张较小的图');
    const text=raw.trim(),fence='\x60\x60\x60';
    const source=text.startsWith(fence)&&text.endsWith(fence)?
      text.slice(3,-3).replace(/^json\b/i,'').trim():text;
    let value;
    try{value=JSON.parse(source)}catch{throw new Error('模型返回的图不完整，请重新生成')}
    // JSON.parse otherwise silently keeps just the last occurrence of each key.
    const stack=[];
    for(const token of source.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)){
      if(token[0]==='{')stack.push(new Set());
      else if(token[0]==='}')stack.pop();
      else if(stack.length&&/^\s*:/.test(source.slice(token.index+token[0].length))){
        const key=JSON.parse(token[0]),keys=stack.at(-1);
        check(!keys.has(key),'同一对象含重复字段');
        keys.add(key)
      }
    }
    return value
  }
  function parse(raw,materialCount=0){
    check(Number.isSafeInteger(materialCount)&&materialCount>=0,'资料数量无效');
    const value=decode(raw);
    record(value,['nodes','links','groups']);
    const map=new Map();
    const nodes=list(value.nodes,1,12,'节点').map(n=>{
      record(n,['key','title','role','fields']);
      const key=identifier(n.key);
      check(!map.has(key),'节点编号重复');
      const fields=list(n.fields,1,12,'节点属性').map(field=>{
        record(field,['label','text','style']);
        const style=field.style===undefined?'text':field.style;
        check(styles.has(style),'属性的显示方式不受支持');
        return {label:string(field.label,40,'属性名',true),text:string(field.text,4000,'属性内容'),style}
      });
      const node={key,title:string(n.title,100,'节点标题'),role:string(n.role,32,'节点类型'),fields,level:0};
      map.set(key,node);
      return node
    });
    const indegree=new Map(nodes.map(n=>[n.key,0])),children=new Map(nodes.map(n=>[n.key,[]]));
    const pairs=new Set();
    const links=list(value.links===undefined?[]:value.links,0,96,'连线').map(link=>{
      record(link,['from','to','label']);
      const {from,to}=link;
      check(map.has(to),'连线只能指向新节点');
      check(from!==to,'节点不能连接自己');
      const reference=typeof from==='string'&&/^[1-9][0-9]*$/.test(from)&&Number(from)<=materialCount;
      check(reference||map.has(from),'连线引用了不存在的资料或节点');
      const pair=from+'>'+to;
      check(!pairs.has(pair),'两项之间有重复连线');
      pairs.add(pair);
      if(!reference){
        children.get(from).push(to);
        indegree.set(to,indegree.get(to)+1)
      }
      return {from,to,label:string(link.label,40,'关系',true)}
    });
    // Each level follows the deepest preceding node. Ties preserve model order.
    const queue=nodes.filter(n=>!indegree.get(n.key));
    for(let i=0;i<queue.length;i++){
      const parent=queue[i];
      for(const to of children.get(parent.key)){
        const child=map.get(to);
        child.level=Math.max(child.level,parent.level+1);
        indegree.set(to,indegree.get(to)-1);
        if(!indegree.get(to))queue.push(child)
      }
    }
    check(queue.length===nodes.length,'新节点的连线形成了循环');
    const grouped=new Set();
    const groups=list(value.groups===undefined?[]:value.groups,0,12,'分组').map(group=>{
      record(group,['title','members']);
      const members=list(group.members,1,12,'组内节点').map(k=>{
        check(map.has(k)&&!grouped.has(k),'分组引用了未知或已分组的节点');
        grouped.add(k);
        return k
      });
      return {title:string(group.title,80,'组名'),members}
    });
    return {nodes:nodes.sort((a,b)=>a.level-b.level),links,groups}
  }
  return {instruction,parse}
})();
