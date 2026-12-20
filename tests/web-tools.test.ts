import {test} from 'node:test'
import assert from 'node:assert/strict'
import {completion,deepseek,sourceNotes} from '../packages/providers/src/web.ts'

const config={endpoint:'https://api.deepseek.com/chat/completions',model:'deepseek-flash'}
const messages=[{role:'system',content:'系统'}]
const text='😄相关事实。'
const annotations=[{type:'url_citation',url_citation:{
  url:'https://example.org/a(b)',title:'[资料](bad)',start_index:1,end_index:5
}}]
test('only an eligible endpoint and model receive native web tools, respecting opt-out',()=>{
  const body=completion(config,true,messages,{instruction:'深度研究'})
  assert.ok('tools' in body)
  assert.deepEqual(body.tools.map(t=>t.type),['deepseek_web_search','deepseek_read_url'])
  assert.equal(body.thinking.type,'enabled')
  for (const [cfg,input] of [
    [config,{instruction:'不要联网'}],
    [config,{instruction:'最近新闻',webMode:'off'}],
    [{...config,model:'other'},{instruction:'新闻'}],
    [{...config,endpoint:'https://api.deepseek.com.example.org'},{instruction:'新闻'}]
  ] as const) assert.equal('tools' in completion(cfg,false,messages,input),false)
})
test('sources use Unicode offsets, safe URLs and Markdown labels, including on final SSE delta',async()=>{
  const sources=deepseek.citations(text,[...annotations,...annotations,
    {type:'url_citation',url_citation:{url:'javascript:alert(1)'}}])
  assert.equal(sources.length,1)
  assert.equal(sources[0]?.excerpt,'相关事实')
  const notes=sourceNotes(text,annotations)
  assert.match(notes,/example.org\/a%28b%29/)
  assert.doesNotMatch(notes,/\]\(bad\)/)
  const path='../packages/providers/src/stream.mjs'
  const {publicTokens}=await import(path)
  const raw=[{server_tool_event:{type:'call_started',signature:'private'}},
    {delta:{content:text}},{delta:{annotations,server_tool_calls:[{signature:'private'}]},finish_reason:'stop'}]
    .map(c=>'data: '+JSON.stringify({choices:[c]})+'\n').join('')
  const phases:string[]=[]
  let value=''
  for await (const delta of publicTokens(new Response(raw).body,(phase:string)=>phases.push(phase))) value+=delta
  assert.deepEqual(phases,['searching'])
  assert.equal(value,text+notes)
  assert.doesNotMatch(value,/private/)
})
