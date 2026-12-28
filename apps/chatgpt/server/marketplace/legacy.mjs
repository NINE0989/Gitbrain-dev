import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { join } from 'node:path'
import { z } from 'zod'

// Only the local Windows picker supplies paths. Never accept file paths from MCP.
export async function pickDatabase(){
  const file=join(import.meta.dirname,'pick.ps1')
  const exe=join(process.env.SystemRoot,'System32/WindowsPowerShell/v1.0/powershell.exe')
  const {stdout}=await promisify(execFile)(exe,['-NoProfile','-STA','-File',file],{windowsHide:true,timeout:90000})
  return stdout.trim()
}

const boardSchema=z.object({
  workspace:z.uuid(),title:z.string().min(1).max(160),question:z.string(),answer:z.string(),
  revision:z.int().nonnegative(),branches:z.array(z.object({}).passthrough())
}).passthrough()

function copyBoards(db,scope,path){
  const src=new DatabaseSync(path,{readOnly:true})
  try{
    src.exec('PRAGMA trusted_schema=OFF; PRAGMA query_only=ON; BEGIN')
    const tables=src.prepare("SELECT name FROM sqlite_schema WHERE type='table'").all().map(r=>r.name)
    if(!['boards','notes','note_parts'].every(t=>tables.includes(t)))throw Error('schema')
    const exists=db.prepare('SELECT 1 FROM boards WHERE scope=? AND id=?')
    const add=db.prepare('INSERT INTO boards(scope,id,data) VALUES(?,?,?)')
    const track=db.prepare('INSERT INTO legacy_imports(scope,id) VALUES(?,?)')
    const notes=src.prepare("SELECT id,kind,node,revision,request,title,body,stamp FROM notes WHERE scope=? AND workspace=? AND kind NOT LIKE 'pending-%'")
    const parts=src.prepare('SELECT idx,data FROM note_parts WHERE scope=? AND workspace=? AND id=? ORDER BY idx')
    const note=db.prepare('INSERT INTO notes VALUES(?,?,?,?,?,?,?,?,?,?)')
    const part=db.prepare('INSERT INTO note_parts VALUES(?,?,?,?,?)')
    let imported=0,skipped=0
    for(const {id,data} of src.prepare('SELECT id,data FROM boards WHERE scope=? ORDER BY rowid').iterate(scope)){
      if(exists.get(scope,id)){skipped++;continue}
      const board=JSON.parse(data)
      boardSchema.parse(board)
      if(board.workspace!==id)throw Error('id')
      board.key=randomUUID()
      add.run(scope,id,JSON.stringify(board))
      track.run(scope,id)
      for(const n of notes.iterate(scope,id)){
        note.run(scope,id,n.id,n.kind,n.node,n.revision,n.request,n.title,n.body,n.stamp)
        let count=0
        for(const p of parts.iterate(scope,id,n.id)){
          if(p.idx!==count++)throw Error('chunk')
          part.run(scope,id,n.id,p.idx,p.data)
        }
        if(!['version','draft'].includes(n.kind)&&(!count||count!==Number(n.body)))throw Error('attachment')
      }
      imported++
    }
    return {imported,skipped}
  }finally{src.close()}
}

export function legacyLibrary(file,pick=pickDatabase){
  const scope=JSON.stringify(['local','codex'])
  let busy=false
  return async ({token,action,id})=>{
    const db=new DatabaseSync(file)
    try{
      db.exec('PRAGMA busy_timeout=5000')
      const find=db.prepare('SELECT data FROM homes WHERE scope=? AND token=?')
      function current(){
        const h=JSON.parse(find.get(scope,token)?.data??'null')
        if(!h||h.current||h.pending)throw Error('请从空闲的首页打开旧版文稿')
        return h
      }
      current()
      let path
      if(action==='import'){
        if(busy)throw Error('已有文件选择窗口，请先完成选择')
        busy=true
        try{path=await pick()}catch{throw Error('选择文件超时或失败，请重新选择本机的 codex.sqlite')}
        finally{busy=false}
      }
      db.exec('BEGIN IMMEDIATE')
      const home=current()
      db.exec('CREATE TABLE IF NOT EXISTS legacy_imports(scope TEXT,id TEXT,PRIMARY KEY(scope,id))')
      let result={}
      if(path){
        try{result=copyBoards(db,scope,path)}
        catch{throw Error('导入失败，未写入文稿。请核对 v23 数据库和附件是否完整。')}
      }else if(action==='import')result.cancelled=true
      const items=db.prepare("SELECT id,json_extract(data,'$.title') AS title FROM legacy_imports l JOIN boards b USING(scope,id) WHERE scope=? ORDER BY l.rowid DESC").all(scope)
      if(action==='open'){
        const item=items.find(row=>row.id===id)
        if(!item)throw Error('未找到导入的文稿')
        home.recent=[item,...home.recent.filter(r=>r.id!==id)]
        home.current=id
        db.prepare('UPDATE homes SET data=? WHERE scope=? AND token=?').run(JSON.stringify(home),scope,token)
      }
      db.exec('COMMIT')
      return {...result,items}
    }finally{db.close()}
  }
}
