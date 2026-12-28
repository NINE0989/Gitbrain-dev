// Each inline launch has its own recent list. The home capability stays in _meta.
// Only a short-lived, single-use request id crosses into model context.
export function homeStore(db,scope,create,read) {
  db.exec('CREATE TABLE IF NOT EXISTS homes(scope TEXT, token TEXT, data TEXT, PRIMARY KEY(scope,token))')
  const find=db.prepare('SELECT data FROM homes WHERE scope=? AND token=?')
  const pending=db.prepare("SELECT token,data FROM homes WHERE scope=? AND json_extract(data,'$.pending.request')=?")
  const save=db.prepare('INSERT OR REPLACE INTO homes VALUES (?,?,?)')
  function add(home,args) {
    const b=create(args)
    home.recent.unshift({id:b.workspace,title:b.title})
    home.current=b.workspace
    delete home.pending
  }
  return (name,a)=>{
    if(name==='submit_draft' || name==='fail_draft'){
      const row=pending.get(scope,a.request)
      if(!row) throw Error('起稿请求已完成或取消')
      const home=JSON.parse(row.data)
      if(home.pending.reason || Date.now()>=home.pending.expires) throw Error('起稿请求已过期')
      if(name==='fail_draft')home.pending.reason=a.reason
      else add(home,{question:home.pending.prompt,title:a.title,answer:a.answer})
      save.run(scope,row.token,JSON.stringify(home))
      return {saved:name==='submit_draft'}
    }
    if(name==='open_home'){
      const token=crypto.randomUUID()
      save.run(scope,token,JSON.stringify({recent:[]}))
      return {token}
    }
    const home=JSON.parse(find.get(scope,a.token)?.data??'null')
    if(!home) throw Error('首页不可用')
    // Reads expose expired input for recovery without mutating SQLite.
    if(home.pending && Date.now()>=home.pending.expires) home.pending.reason ||= 'timeout'
    if(home.pending && !['read','cancel','start'].includes(a.action)) throw Error('请先处理正在等待的起稿')
    if(a.action==='cancel'){
      if(home.pending?.request!==a.request) throw Error('请求状态已变化，请刷新')
      delete home.pending
    }else if(a.action==='back'){
      delete home.current
    }else if(a.action==='resume'){
      if(!home.recent.some(r=>r.id===a.id)) throw Error('话题不可用')
      home.current=a.id
    }else if(a.action==='start'){
      if(!a.prompt || home.current || home.pending?.request!==a.request) throw Error('请刷新首页后再试')
      home.pending={prompt:a.prompt,request:crypto.randomUUID(),expires:Date.now()+120000}
    }else if(a.action==='blank'||a.action==='demo'){
      if(home.pending||home.current) throw Error('请刷新首页后再试')
      const demo=a.action==='demo'
      const old=demo && home.recent.find(r=>r.demo)
      if(old) home.current=old.id
      else {
        add(home,demo?{title:'GitBrain 产品方案',question:'如何在探索多种方案时保留选择的理由？',
          answer:'## 用户需求\n\n整理一份项目文档时，作者常常会同时探索几种方案。在选定方向后，作者需要把决定写回原稿，并保留作出选择的理由。\n\n## 首期产品形态\n\n第一版将以独立 Web 应用上线，提供分支探索与文稿编辑功能。\n\n## 验收标准\n\n作者可以从不同讨论中选取材料，逐段审阅修改建议。交付时只导出正式文稿，保留本地版本历史。'}
          :{title:'空白写作',question:'未命名文稿',answer:''})
        if(demo)home.recent[0].demo=true
      }
    }
    if(a.action!=='read')save.run(scope,a.token,JSON.stringify(home))
    return {recent:home.recent.filter(r=>!r.demo),pending:home.pending,board:home.current?read(home.current):undefined}
  }
}
