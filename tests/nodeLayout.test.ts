import test from 'node:test'
import assert from 'node:assert/strict'
import { arrange, avoidOverlap, gutter, type Geometry } from '../apps/web/src/nodeLayout.ts'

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

test('dropping a parent only displaces automatic neighbours that it overlaps',()=>{
  const a={...first,resting:true,x:600,y:100}
  const b={...last,resting:true,x:600,y:500}
  const c={...nested,resting:true,x:1200,y:600}
  const free=arrange([{...root,x:-60,y:280},a,b,c])
  for (const n of [a,b,c]) assert.deepEqual(free.get(n.id),n)
  const drop=arrange([{...root,x:520,y:95},a,b,c])
  assert.equal(drop.get('first')!.y,95+root.height+32)
  assert.equal(drop.get('last')!.y,95+root.height+32+a.height+32)
  assert.deepEqual(drop.get('nested'),c)
})

test('V4 drag reflows automatic cards down the same column with no drift',()=>{
  const nodes=[root,card('a',{y:232}),card('b',{y:464}),card('c',{x:600})]
  const drag=(y:number)=>avoidOverlap(nodes,['root'],{x:0,y})
  const preview=drag(90)
  assert.equal(preview.get('a')!.y,322)
  assert.equal(preview.get('b')!.y,554)
  assert.equal(preview.get('c')!.x,600)
  assert.equal(drag(250).get('a')!.y,482)
  const clear=drag(-10)
  for (const n of nodes.slice(1)) {
    assert.equal(clear.get(n.id)!.x,n.x)
    assert.equal(clear.get(n.id)!.y,n.y)
  }
})

test('V4 pins manual positions and reserves the whole selection before reflow',()=>{
  const nodes=[root,card('a',{x:560}),card('b',{x:560,y:232}),card('c',{x:1120})]
  for (const x of [-90,90]) {
    const result=avoidOverlap(nodes,['a','b'],{x,y:10})
    assert.equal(result.get('a')!.x,560+x)
    assert.equal(result.get('b')!.y,242)
    assert.equal(result.get('root')!.x,0)
    assert.equal(result.get('root')!.y,0)
    assert.equal(result.get('c')!.x,1120)
    assert.equal(result.get('c')!.y,x>0?474:0)
  }
})
