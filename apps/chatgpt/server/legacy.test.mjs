import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {DatabaseSync} from 'node:sqlite'
import {createStore} from './workspace.mjs'
import {legacyLibrary} from './marketplace/legacy.mjs'

function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'gb-旧稿-'))
  const src=join(dir,'codex.sqlite'),dest=join(dir,'new.sqlite')
  const old=createStore(src,'local','codex'),next=createStore(dest,'local','codex')
  t.after(()=>{old.close();next.close();rmSync(dir,{recursive:true})})
  const home=next.run('open_home',{})
  const library=legacyLibrary(dest,async()=>src)
  const add=title=>old.run('open_workspace',{title,question:'题目',answer:'原文'})
  return {src,dest,old,next,home,library,add}
}

test('导入保留版本、附件和草稿，轮换密钥，跨首页打开，重复导入不覆盖',async t=>{
  const {src,old,next,home,library,add}=setup(t)
  const b=add('旧稿')
  const access={workspace:b.workspace,key:b.key}
  old.run('save_document',{...access,node:'answer',revision:0,body:'新文'})
  const note=(op,opts)=>old.run('notebook',{...access,op,...opts})
  note('draft',{node:'answer',revision:1,id:crypto.randomUUID(),body:'草稿'})
  const {id}=note('upload',{kind:'txt',title:'附件'})
  note('part',{id,index:0,data:'YQ=='})
  note('finish',{id,index:1})
  const before=readFileSync(src)
  const imp=()=>library({...home,action:'import'})
  assert.equal((await imp()).imported,1)
  assert.equal((await imp()).skipped,1)
  const other=next.run('open_home',{})
  assert.equal((await library({...other,action:'list'})).items.length,1)
  await library({...other,action:'open',id:b.workspace})
  const {board}=next.run('get_home',other)
  assert.notEqual(board.key,b.key)
  assert.equal(board.answer,'新文')
  assert.throws(()=>next.run('get_workspace',access))
  const key={...access,key:board.key}
  assert.deepEqual(next.run('notebook',{...key,op:'list'}).items.map(r=>r.kind).sort(),['draft','txt','version'])
  assert.equal(next.run('notebook',{...key,op:'chunk',id}).data,'YQ==')
  next.run('save_document',{...key,node:'answer',revision:1,body:'保留本地'})
  await imp()
  assert.equal(next.run('get_workspace',key).answer,'保留本地')
  assert.deepEqual(readFileSync(src),before)
})
test('取消、失效令牌与损坏旧库不会部分写入',async t=>{
  const {src,dest,home,library,add}=setup(t)
  add('完整')
  const b=add('损坏')
  const db=new DatabaseSync(src)
  db.prepare("UPDATE boards SET data='bad' WHERE id=?").run(b.workspace)
  db.close()
  const cancel=legacyLibrary(dest,async()=>null)
  assert.ok((await cancel({...home,action:'import'})).cancelled)
  await assert.rejects(library({token:'bad',action:'import'}))
  await assert.rejects(library({...home,action:'import'}),/导入失败/)
  assert.deepEqual((await library({...home,action:'list'})).items,[])
  const check=new DatabaseSync(dest)
  assert.equal(check.prepare('SELECT count(*) n FROM boards').get().n,0)
  check.close()
})
