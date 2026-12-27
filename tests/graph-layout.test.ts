import assert from 'node:assert/strict'
import {test} from 'node:test'
import {curve,fitGraph,graphLabels,graphLayout,zoomAt} from '../apps/web/src/features/intelligence/graphLayout.ts'

const nodes=['线性代数','概率论','统计推断','学习笔记'].map((title,i)=>({id:String(i),title}))
const edges=[
  {id:'concept',from:'0',to:'1'},
  {id:'example',from:'1',to:'0'},
  {id:'other',from:'1',to:'1'},
  {id:'reference',from:'1',to:'2'},
  {id:'missing',from:'1',to:'removed'}
]

test('graph keeps isolated topics, draws parallel edges and loops separately, and ignores missing endpoints',()=>{
  const {vertices,links}=graphLayout(nodes,edges)
  assert.equal(vertices.length,4)
  assert.equal(links.length,4)
  assert.equal(vertices[0]?.degree,4)
  assert.equal(vertices.at(-1)?.degree,0)
  assert.ok(vertices[0]!.radius>vertices.at(-1)!.radius)
  const points=new Map(vertices.map(p=>[p.id,p]))
  const paths=links.map(l=>curve(points.get(l.from)!,points.get(l.to)!,l.index,l.count).d)
  assert.equal(new Set(paths).size,4)
  assert.ok(paths.every(d=>!d.includes('NaN')))
  assert.deepEqual(vertices,graphLayout([...nodes].reverse(),edges).vertices)
})

test('fit is finite for empty and single-topic graphs, and zoom preserves the focal point',()=>{
  for(const {vertices} of [graphLayout([],[]),graphLayout(nodes.slice(0,1),[]),graphLayout(nodes,edges)]){
    const view=fitGraph(vertices,340,320)
    assert.ok(Number.isFinite(view.scale) && view.scale>0)
    for(const {x,y} of vertices) {
      const point={x:view.x+x*view.scale,y:view.y+y*view.scale}
      assert.ok(point.x>0 && point.x<340 && point.y>0 && point.y<320)
      const next=zoomAt(view,point,2,.2)
      assert.ok(Math.abs(next.x+x*next.scale-point.x)<1e-6)
      assert.ok(Math.abs(next.y+y*next.scale-point.y)<1e-6)
    }
  }
})

test('labels prioritise the active topic and avoid overlaps on small screens',()=>{
  const {vertices}=graphLayout(nodes,edges)
  const view=fitGraph(vertices,340,320)
  const positions=vertices.map(p=>({...p,x:view.x+p.x*view.scale,y:view.y+p.y*view.scale}))
  const labels=graphLabels(positions,'1',340,320)
  assert.equal(labels.get('1')?.text,'概率论')
  for(const a of labels.values()) for(const b of labels.values()) if(a!==b)
    assert.ok(Math.abs(a.y-b.y)>=24 || Math.abs(a.x-b.x)>=(a.text.length+b.text.length)*7)
})
