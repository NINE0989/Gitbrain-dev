import {randomUUID} from 'node:crypto'
import {mkdirSync,writeFileSync} from 'node:fs'
import {dirname,join,basename} from 'node:path'
import {z} from 'zod'

const uuid=z.uuid()
const node=z.union([uuid,z.enum(['question','answer'])])
const natural=z.int().nonnegative()
export const notebookInput={
  op:z.enum(['list','draft','drop','read','upload','part','finish','chunk']),
  node:node.optional(),id:uuid.optional(),revision:natural.optional(),request:uuid.optional(),
  body:z.string().max(32000).optional(),title:z.string().max(180).optional(),
  kind:z.enum(['pdf','png','jpeg','webp','txt','md','export-md','export-pdf']).optional(),
  index:natural.max(200).optional(),data:z.string().max(80000).optional()
}
export function notebook(db,scope,file){
  db.exec(`CREATE TABLE IF NOT EXISTS notes(
    scope TEXT, workspace TEXT,id TEXT,kind TEXT,node TEXT,revision INTEGER,
    request TEXT,title TEXT,body TEXT,stamp INTEGER,PRIMARY KEY(scope,workspace,id));
    CREATE TABLE IF NOT EXISTS note_parts(
    scope TEXT,workspace TEXT,id TEXT,idx INTEGER,data TEXT,PRIMARY KEY(scope,workspace,id,idx))`)
  const add=db.prepare('INSERT INTO notes VALUES(?,?,?,?,?,?,?,?,?,?)')
  const find=db.prepare('SELECT * FROM notes WHERE scope=? AND workspace=? AND id=?')
  const parts=db.prepare('SELECT idx,data FROM note_parts WHERE scope=? AND workspace=? AND id=? ORDER BY idx')
  function remove(key){
    db.prepare('DELETE FROM note_parts WHERE scope=? AND workspace=? AND id=?').run(...key)
    db.prepare('DELETE FROM notes WHERE scope=? AND workspace=? AND id=?').run(...key)
  }
  function snapshot(board,node,body){
    add.run(scope,board.workspace,randomUUID(),'version',node,board.revision,null,'',body,Date.now())
  }
  function run(board,a){
    const base=[scope,board.workspace],key=[...base,a.id||'']
    const row=find.get(...key)
    const current=a.node==='question'||a.node==='answer'?board[a.node]:board.cards?.[a.node]?.body
    const result={workspace:board.workspace}
    if(a.op==='list'){
      result.items=db.prepare("SELECT id,kind,node,revision,request,title,stamp FROM notes WHERE scope=? AND workspace=? AND kind NOT LIKE 'pending-%' ORDER BY stamp DESC,rowid DESC").all(...base)
    }else if(a.op==='draft'){
      if(!a.id||!current||a.body===undefined||a.revision!==board.revision)throw Error('正文已变化，请保留编辑并刷新核对')
      if(a.request&&!board.branches.some(b=>b.request===a.request&&b.status==='review'&&(b.card||b.node)===a.node))throw Error('审阅已结束')
      if(row&&(row.kind!=='draft'||row.node!==a.node||row.request!==(a.request||null)))throw Error('草稿不匹配')
      if(row)remove(key)
      if(a.request||a.body!==current)add.run(...key,'draft',a.node,a.revision,a.request||null,a.title||'',a.body,Date.now())
    }else if(a.op==='upload'){
      if(!a.kind||!a.title?.trim())throw Error('缺少文件名或格式')
      for(const old of db.prepare("SELECT id FROM notes WHERE scope=? AND workspace=? AND kind LIKE 'pending-%' AND stamp<?").all(...base,Date.now()-86400000))remove([...base,old.id])
      result.id=randomUUID()
      add.run(...base,result.id,'pending-'+a.kind,null,board.revision,null,a.title,'',Date.now())
    }else if(!row)throw Error('记录不存在')
    else if(a.op==='drop'){
      if(row.kind==='version')throw Error('不能删除历史版本')
      remove(key)
    }else if(a.op==='read'){
      result.body=row.body
      result.title=row.title
    }else if(a.op==='part'){
      if(!row.kind.startsWith('pending-')||a.index===undefined||!a.data||a.index>=200||a.data.length%4||!/^[A-Za-z0-9+/]+={0,2}$/.test(a.data))throw Error('附件分片无效')
      db.prepare('INSERT INTO note_parts VALUES(?,?,?,?,?)').run(...key,a.index,a.data)
    }else if(a.op==='chunk'){
      if(row.kind.startsWith('pending-'))throw Error('附件未完成')
      result.data=db.prepare('SELECT data FROM note_parts WHERE scope=? AND workspace=? AND id=? AND idx=?').get(...key,a.index??0)?.data
      result.count=Number(row.body)
    }else if(a.op==='finish'){
      const chunks=parts.all(...key)
      if(!row.kind.startsWith('pending-')||!chunks.length||chunks.length!==a.index||chunks.some((v,i)=>v.idx!==i))throw Error('文件不完整')
      const kind=row.kind.slice(8)
      const bytes=Buffer.concat(chunks.map(c=>Buffer.from(c.data,'base64')))
      if(kind.startsWith('export-')){
        if(basename(file)!=='codex.sqlite')throw Error('仅限本地 Codex 导出')
        const ext=kind.slice(7)
        if(ext==='pdf'&&bytes.subarray(0,5).toString()!=='%PDF-')throw Error('无效的 PDF')
        const folder=join(dirname(file),'exports')
        mkdirSync(folder,{recursive:true})
        const name=row.title.replace(/[^\p{L}\p{N}_-]/gu,'_').slice(0,60)
        result.path=join(folder,'GitBrain-'+name+'-'+row.id.slice(0,8)+'.'+ext)
        writeFileSync(result.path,bytes,{flag:'wx'})
        remove(key)
      }else{
        if(bytes.length>8388608)throw Error('附件超过 8 MB')
        db.prepare('UPDATE notes SET kind=?,body=? WHERE scope=? AND workspace=? AND id=?').run(kind,String(chunks.length),...key)
      }
    }
    return result
  }
  return {run,snapshot}
}
