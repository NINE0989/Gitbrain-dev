import test from 'node:test'
import assert from 'node:assert/strict'
import { arrange, gutter, type Geometry } from '../apps/web/src/nodeLayout.ts'

function card(id:string,props:Partial<Geometry>={}):Geometry {
  return {id,x:0,y:0,width:500,height:200,entry:60,source:100,rank:0,auto:true,parent:'root',...props}
}
const root=card('root',{parent:undefined,auto:false})
const first=card('first',{rank:1}),last=card('last',{source:600,rank:2})
const nested=card('nested',{parent:'last',source:150})

test('source order wins over creation order and resolves folded ties',()=>{
  const folded=arrange([root,{...last,source:100},first])
  assert.ok(folded.get('first')!.y+first.height < folded.get('last')!.y)
  const open=arrange([root,last,first])
  for (const child of [first,last]) assert.equal(open.get(child.id)!.y+child.entry,child.source)
})

test('growth moves only obstructed nodes and their descendants, then reverses',()=>{
  const normal=arrange([root,nested,last,first])
  const large=arrange([root,nested,last,{...first,height:900}])
  assert.ok(large.get('first')!.y+900 < large.get('last')!.y)
  assert.equal(large.get('nested')!.y,large.get('last')!.y+90)
  assert.deepEqual(arrange([root,nested,last,first]),normal)
  const wide=arrange([{...root,width:1100},last,{...first,width:700}])
  assert.equal(wide.get('first')!.x-350,550+gutter)
  assert.equal(wide.get('last')!.x-250,550+gutter)
})

test('later manual obstacles stay fixed, including after removing a parent',()=>{
  const fixed=card('fixed',{x:620,y:130,auto:false})
  for (const items of [[root,last,first,fixed],[last,first,fixed]]) {
    const placed=arrange(items)
    assert.deepEqual(placed.get(fixed.id),fixed)
    for (const a of placed.values()) for (const b of placed.values()) {
      if (a===b || Math.abs(a.x-b.x)>=(a.width+b.width)/2) continue
      assert.ok(a.y+a.height<=b.y || b.y+b.height<=a.y)
    }
  }
})
