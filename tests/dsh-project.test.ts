import {test} from 'node:test'
import assert from 'node:assert/strict'
import 'fake-indexeddb/auto'

const entry='../apps/dsh/project.mjs'
const {activeProject,prefixFor}=await import(entry)
const a=crypto.randomUUID(), b=crypto.randomUUID()

test('dsh follows the active root session across workspace switches and rejects ambiguous ownership',()=>{
  const row=(id:string,mainView=0)=>({id,retainedBy:{mainView}})
  const byId={one:row('one',1),two:row('two'),side:{...row('side'),origin:'side',parentId:'one'}}
  const first={workspaceId:a,sessionIds:['one']}, second={workspaceId:b,sessionIds:['two']}
  const workspaces={phase:'ready',items:[second,first]}
  const ctx={sessions:{list:{getSnapshot:()=>({byId})}},workspaces:{list:{getSnapshot:()=>workspaces}}}
  assert.equal(activeProject(ctx).workspace,a)
  byId.two.retainedBy.mainView=1
  assert.equal(activeProject(ctx),undefined)
  byId.one.retainedBy.mainView=0
  assert.equal(activeProject(ctx).workspace,b)
  byId.two.retainedBy.mainView=0
  assert.equal(activeProject(ctx),undefined)
  byId.side.retainedBy.mainView=1
  assert.equal(activeProject(ctx).workspace,a)
  assert.equal(activeProject(ctx).session.id,'side')
  second.sessionIds.push('one')
  assert.equal(activeProject(ctx),undefined)
  second.sessionIds.pop()
  workspaces.phase='pending'
  assert.equal(activeProject(ctx),undefined)
  assert.throws(()=>prefixFor('../other'))
})

function storage(){
  const values:Record<string,string>={}
  return Object.setPrototypeOf(values,{
    getItem:(key:string)=>values[key]??null,
    setItem:(key:string,value:string)=>{values[key]=value},
    removeItem:(key:string)=>{delete values[key]}
  })
}

test('dsh panel scopes browser storage, archives, duplicate document names and rollback to one workspace',async()=>{
  const win=Object.assign(new EventTarget(),{
    frameElement:{dataset:{workspace:a}},
    localStorage:storage(),sessionStorage:storage(),
    fetch:(_url:string,{headers}:{headers:Headers})=>headers.get('x-gitbrain-workspace')
  })
  const name='gitbrain-demo-v1'
  const key='gitbrain:recent:demo'
  win.localStorage.setItem(key,'legacy')
  const panel=async (workspace:typeof a)=>{
    win.frameElement.dataset.workspace=workspace
    return import('../apps/dsh/panel-storage.mjs?test='+crypto.randomUUID())
  }
  const original=Object.getOwnPropertyDescriptor(globalThis,'window')
  Object.defineProperty(globalThis,'window',{value:win,configurable:true})
  try {
    const left=await panel(a), right=await panel(b)
    const open=(scope:typeof left)=>scope.openDB(name,1,{
      upgrade(db:IDBDatabase){db.createObjectStore('versions')}
    })
    for(const [scope,project] of [[left,a],[right,b]] as const){
      assert.equal(scope.localStorage.getItem(key),null)
      assert.deepEqual(Object.keys(scope.localStorage),[])
      scope.localStorage.setItem(key,project)
      scope.sessionStorage.setItem('gitbrain:dsh:panel',project)
      assert.equal(scope.projectFetch('./archive',{}),project)
      const db=await open(scope)
      await db.add('versions',project,1)
      db.close()
    }
    right.localStorage.removeItem(key)
    await right.deleteDB(name)
    const restored=await panel(a)
    assert.deepEqual(Object.keys(restored.localStorage),[key])
    assert.equal(restored.localStorage.getItem(key),a)
    assert.equal(restored.sessionStorage.getItem('gitbrain:dsh:panel'),a)
    assert.equal(right.sessionStorage.getItem('gitbrain:dsh:panel'),b)
    const db=await open(restored)
    assert.equal(await db.get('versions',1),a)
    db.close()
    await restored.deleteDB(name)
    assert.equal(win.localStorage.getItem(key),'legacy')
    assert.equal(win.sessionStorage.getItem('gitbrain:dsh:panel'),null)
  } finally {
    if(original)Object.defineProperty(globalThis,'window',original)
    else Reflect.deleteProperty(globalThis,'window')
  }
})
