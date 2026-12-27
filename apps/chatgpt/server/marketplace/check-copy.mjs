import {DatabaseSync,backup} from 'node:sqlite'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {isDeepStrictEqual} from 'node:util'
import {createStore} from '../workspace.mjs'
import {legacyLibrary} from './legacy.mjs'

const dir=mkdtempSync(join(tmpdir(),'gb-check-'))
const src=join(dir,'codex.sqlite'),dest=join(dir,'new.sqlite')
const s=createStore(dest,'local','codex')
try{
 const original=new DatabaseSync(process.argv[2],{readOnly:true})
 try{await backup(original,src)}finally{original.close()}
 const run=legacyLibrary(dest,async()=>src)
 const args={...s.run('open_home',{}),action:'import'}
 const r=await run(args)
 if(r.imported!==(await run(args)).skipped)throw Error('not idempotent')
 const check=new DatabaseSync(dest,{readOnly:true})
 const db=new DatabaseSync(src,{readOnly:true})
 try{
 const scope=JSON.stringify(['local','codex'])
 const rows=db.prepare('SELECT id,data FROM boards WHERE scope=?').all(scope)
 if(rows.length!==r.imported)throw Error('missing boards')
 for(const {id,data} of rows){
  const h=s.run('open_home',{})
  await run({...h,action:'open',id})
  const {board}=s.run('get_home',h)
  const b=JSON.parse(data)
  if(board.key===b.key||JSON.stringify({...board,key:b.key})!==JSON.stringify(b))throw Error('content mismatch')
 }
 console.log('reopened and matched',rows.length)
 for(const table of ['notes','note_parts']){
   const sql="SELECT * FROM "+table+" WHERE scope=? AND (workspace,id) IN (SELECT workspace,id FROM notes WHERE scope=? AND kind NOT LIKE 'pending-%') ORDER BY workspace,id"+(table==='note_parts'?',idx':'')
   const read=d=>d.prepare(sql).all(scope,scope)
   if(!isDeepStrictEqual(read(db),read(check)))throw Error('notebook mismatch')
   console.log(table,read(check).length)
 }
 }finally{check.close();db.close()}
}finally{s.close();rmSync(dir,{recursive:true})}
