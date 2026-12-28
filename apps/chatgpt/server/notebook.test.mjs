import test from 'node:test'
import assert from 'node:assert/strict'
import {createStore} from './workspace.mjs'
import {randomUUID} from 'node:crypto'
import {mkdtempSync,rmSync,readFileSync} from 'node:fs'
import {join,dirname} from 'node:path'
import {tmpdir} from 'node:os'
function setup(t){
  const dir=mkdtempSync(join(tmpdir(),'gb-nb-'))
  const file=join(dir,'codex.sqlite')
  const store=createStore(file,'test','test')
  t.after(()=>{store.close();rmSync(dir,{recursive:true})})
  const create=()=>store.run('open_workspace',{title:'文稿',question:'问题',answer:'原文'})
  const doc=create()
  const note=(op,args={})=>store.run('notebook',{workspace:doc.workspace,key:doc.key,op,...args})
  return {doc,note,create,store,dir}
}

test('草稿不改正文，版本不可删除，跨工作区读取及过期写入失败',t=>{
  const {doc,note,create,store}=setup(t)
  const id=randomUUID()
  const args={id,node:'answer',revision:0,body:'草稿'}
  note('draft',args)
  assert.equal(note('read',{id}).body,'草稿')
  const other=create()
  assert.throws(()=>note('read',{id,workspace:other.workspace,key:other.key}))
  assert.throws(()=>note('list',{key:other.key}))
  assert.equal(store.run('get_workspace',doc).answer,'原文')
  store.run('save_document',{...doc,node:'answer',body:'新版'})
  assert.throws(()=>note('draft',args),/变化/)
  const old=note('list').items.find(x=>x.kind==='version')
  assert.equal(note('read',{id:old.id}).body,'原文')
  assert.throws(()=>note('drop',{id:old.id}),/历史版本/)
  note('drop',{id})
  assert.equal(note('list').items.length,1)
})

test('附件必须按完整序列提交，分片和删除仅限当前工作区',t=>{
  const {note,create}=setup(t)
  const {id}=note('upload',{kind:'md',title:'测试.md'})
  const data=Buffer.from('文本').toString('base64')
  note('part',{id,index:1,data})
  assert.throws(()=>note('finish',{id,index:2}),/不完整/)
  assert.equal(note('list').items.length,0)
  note('part',{id,index:0,data})
  note('finish',{id,index:2})
  assert.equal(note('chunk',{id,index:1}).data,data)
  const other=create()
  assert.throws(()=>note('drop',{id,workspace:other.workspace,key:other.key}))
  note('drop',{id})
  assert.throws(()=>note('chunk',{id,index:0}))
})

test('Codex 导出文件限定在 exports 目录，重名不覆盖',t=>{
  const {dir,note}=setup(t)
  function save(){
    const {id}=note('upload',{kind:'export-md',title:'../../相同标题'})
    note('part',{id,index:0,data:Buffer.from('清单').toString('base64')})
    return note('finish',{id,index:1}).path
  }
  const first=save()
  assert.equal(dirname(first),join(dir,'exports'))
  assert.notEqual(first,save())
  assert.equal(readFileSync(first,'utf8'),'清单')
  assert.deepEqual(note('list').items,[])
})
