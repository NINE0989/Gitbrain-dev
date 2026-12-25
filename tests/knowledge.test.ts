import test from 'node:test'
import assert from 'node:assert/strict'
import {commonPhrase,pointAt,resolvePoint,segments,segmentPoint,overlaps} from '@gitbrain/runtime'

const page={topic:'topic',node:'node',title:'分位数',text:'第一组样本均值为 5。\n第二组样本均值为 6。'}
test('a point keeps its own occurrence after insertion and never follows another node or a deleted term',()=>{
  const start=page.text.lastIndexOf('样本均值')
  const p=pointAt(page,start,start+4)
  const prefix='添加条件。\n'
  assert.equal(resolvePoint(p,[{...page,text:prefix+page.text}])?.start,start+prefix.length)
  assert.equal(resolvePoint(p,[{...page,node:'unrelated'}]),undefined)
  assert.equal(resolvePoint(p,[{...page,text:'改写后不含所选文字。'}]),undefined)
  assert.equal(resolvePoint(p,[{...page,text:'第一组样本均值为 5。'}]),undefined)
  assert.equal(resolvePoint({...p,before:'',after:''},[page]),undefined)
})
test('two points can be in the same paragraph, cannot overlap and are bounded before use by a model',()=>{
  const a=resolvePoint(pointAt(page,0,3),[page])!
  const b=resolvePoint(pointAt(page,3,7),[page])!
  assert.equal(overlaps(a,b),false)
  assert.equal(overlaps({...a,end:4},b),true)
  assert.throws(()=>pointAt(page,2,2))
  assert.throws(()=>pointAt({...page,text:'字'.repeat(501)},0,501))
})
test('discovery preserves paragraph and Unicode boundaries, and highlights a concept rather than an entire sentence',()=>{
  const long={...page,text:'第一节\n  '+'前'.repeat(317)+'𠀀𠀀𠀀。参数估计与抽样。'}
  const rows=segments(long)
  for(const row of rows) {
    assert.equal(/[\uD800-\uDFFF]/u.test(row.text),false)
    assert.equal(segmentPoint(row).quote,long.text.slice(row.start,row.start+row.text.length))
  }
  const phrase=commonPhrase('如何理解参数估计','这里用参数估计推断总体特征')
  assert.equal(phrase,'参数估计')
  assert.equal(segmentPoint(rows.at(-1)!,phrase).quote,phrase)
})
