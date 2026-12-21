import type {Decision} from '@gitbrain/core/v1'
import {openBranches, type Branch} from './branch.ts'
import type {AssistInput} from './harness.ts'
import {numbered,type TargetBlock} from './integration.ts'
import {terms} from '@gitbrain/retrieval'

export type RangeKind='local'|'node'|'global'
export type Goal='knowledge'|'draft'|'decision'
export type SnapshotNode={
  id:string;title:string;revision:number;markdown:string;branches:Branch[]
  parent?:string;origin?:string;locked:boolean
}
export type Anchor={text:string;from:number;to:number;branch?:string;turn?:number}
export type Plan={
  range:RangeKind;goal:Goal|'auto';current:string;ids:string[];anchor?:Anchor;includeThreads:boolean
  promoted?:string[]
}
export type SourceRef={node:string;revision:number;label:string;text:string;branch?:string}
export type RecordEntry=Decision & {
  scope:RangeKind; node:string; quote?:string; sources:SourceRef[]; timestamp:number
}
export const goals={knowledge:'知识笔记',draft:'文稿',decision:'决策'}
export const ranges={local:'局部',node:'节点',global:'全局'}
export const prompts={
  auto:'根据本次要求、材料用途和目标原文，灵活融合知识笔记、文稿和决策分析，同一篇可以兼有三者。学习时澄清概念、条件、反例和公式，写作时保持结构、语气与逻辑，涉及取舍时说明理由、边界与未决分歧。不要强行分栏、输出分类标签，或把建议说成已确认的决定。直接输出可写入的 Markdown，不加前言和包裹全文的围栏。',
  knowledge:'归纳核心概念、相互关系、成立条件和反例。区分确定的知识、存在分歧的解释与待验证的问题，保留有用公式。',
  draft:'把材料整合成一份可直接使用的连贯 Markdown 文稿，去掉重复与对话痕迹，保持原意和写作风格。若替换局部，只给能接入原段的文字。',
  decision:'给出一项明确的决策建议及适用边界，简述备选方案、取舍和风险。指出与已有决策的冲突，未经确认不能声称已达成共识。'
}

export type ConvergenceIntent =
  | {kind:'local';id:string;anchor:Anchor;quote?:string}
  | {kind:'absorb'|'merge';id:string}
  | {kind:'selection';ids:string[]}
export type ConvergenceLink={id:string;parent?:string;branch?:string;deleted?:boolean}

// Resolve edges before reading any document. A folded card is still a source,
// a removed card cuts the path to its descendants. The target always goes first.
export function planFor(graph:readonly ConvergenceLink[],intent:ConvergenceIntent):Plan {
  const visible=graph.filter(n=>!n.deleted)
  const ids=intent.kind==='selection'?[...new Set(intent.ids)]:[intent.id]
  if (!ids.length || ids.some(id=>!visible.some(n=>n.id===id))) throw Error('请先选择画布上的节点。')
  if (intent.kind==='merge') {
    const parent=visible.find(n=>n.id===intent.id)?.parent
    if (!parent || parent===intent.id || !visible.some(n=>n.id===parent)) throw Error('找不到上一级节点。')
    ids.unshift(parent)
  }
  if (intent.kind==='absorb') {
    const included=new Set(ids)
    for (const id of ids) {
      for (const child of visible) if (child.parent===id && !included.has(child.id)) {
        included.add(child.id)
        ids.push(child.id)
      }
    }
    if (ids.length===1) throw Error('没有可吸纳的子节点。')
  }
  const range=intent.kind==='local'?'local':intent.kind==='selection' && ids.length>1?'global':'node'
  return {goal:'auto',current:ids[0]!,ids,range,anchor:intent.kind==='local'?intent.anchor:undefined,
    includeThreads:ids.length===1,
    promoted:range==='node' && ids.length===1?graph.flatMap(c=>c.parent===ids[0] && c.branch?[c.branch]:[]):[]}
}

export function collect(nodes:SnapshotNode[],plan:Plan):SourceRef[] {
  const ids=plan.range==='global' || plan.goal==='auto'?[...new Set(plan.ids)]:[plan.current]
  if (!ids.length) throw Error('请至少选择一个节点。')
  const local=plan.range==='local'
  if (local && !plan.anchor?.text.trim()) throw Error('请先划选需要整理的内容。')
  const result:SourceRef[]=[]
  for (const id of ids) {
    const node=nodes.find(n=>n.id===id)
    if (!node || node.locked) throw Error('来源节点已移除、正在写入或版本待核对，请稍后重新打开。')
    let label=node.title || '未命名文稿'
    if (plan.goal==='auto' && !local) {
      const parent=node.parent && ids.includes(node.parent)?nodes.find(n=>n.id===node.parent):undefined
      const origin=parent && openBranches(parent.branches).find(b=>b.id===node.origin)
      const role=plan.range==='global'?'所选节点':id===plan.current?'目标原文':'待整合节点'
      label=role+' · '+label+(origin?' · 出自「'+origin.text.slice(0,100)+'」':'')
    }
    const text=local?plan.anchor!.text:node.markdown
    const origin={node:id,revision:node.revision}
    if (text.trim()) result.push({...origin,label:label+(local?' · 选区':''),text})
    if (!plan.includeThreads) continue
    for (const branch of openBranches(node.branches)) {
      if ((local && branch.id!==plan.anchor?.branch) || plan.promoted?.includes(branch.id)) continue
      const turns=local && plan.anchor?.turn!==undefined ? branch.turns.slice(0,plan.anchor.turn+1) : branch.turns
      const text=turns.map(t=>(t.quote?'引用：'+t.quote+'\n':'')+'问：'+t.question+'\n答：'+t.answer).join('\n\n')
      if (text.trim()) result.push({...origin,label:label+' · 分支「'+branch.text.slice(0,60)+'」',text,branch:branch.id})
    }
  }
  if (!result.length) throw Error('所选内容为空。')
  return result
}

export function convergenceInput(plan:Plan,refs:SourceRef[],instruction:string,blocks?:TargetBlock[]):AssistInput {
  let context=refs.map(({label,text})=>({label,text}))
  if (plan.goal==='auto' && plan.range==='node' && plan.ids.length>1 && !blocks) throw Error('请先提供母节点的原文分块。')
  if (blocks) {
    if (!blocks.length || plan.range!=='node' || plan.ids.length<2 || plan.ids.some(id=>id!==plan.current && !refs.some(r=>r.node===id)))
      throw Error('待整合的节点内容为空，请检查后重试。')
    const target=refs.find(r=>r.node===plan.current)
    context=[{label:target?.label??'目标原文',text:numbered(blocks)},...context.filter((_,i)=>refs[i]!==target)]
  }
  if (JSON.stringify(context).length>28000) throw Error('材料过长，请减少节点或先分段整理。')
  return {action:'converge',integration:blocks?true:undefined,goal:plan.goal,text:ranges[plan.range],context,turns:[],
    instruction:instruction.trim() || (blocks?'仅根据材料将分支内容融入原文，按指定指令格式输出局部修改。':
      plan.goal==='auto'?'请结合上下文整合材料，去重并保留重要细节。':'请按所选目标整理以上材料。')}
}

export function currentEntries(log:RecordEntry[]) {
  const latest=new Map<string,RecordEntry>()
  for(const item of log) latest.set(item.id,item)
  return [...latest.values()].reverse()
}
export function applies(item:RecordEntry,node:string,focus:string) {
  return item.status==='active' && (item.scope==='global' ||
    (item.node===node && (item.scope==='node' || (!!item.quote && focus.includes(item.quote)))))
}

// Append-only decision history. Corrections and withdrawals supersede prior revisions.
export function revise(log:RecordEntry[],entry:RecordEntry):RecordEntry[] {
  const prior=currentEntries(log).find(x=>x.id===entry.id)
  if (entry.revision!==(prior?.revision??0)+1 || prior?.status==='withdrawn' ||
      (prior && prior.documentId!==entry.documentId) || (!prior && entry.status==='withdrawn'))
    throw Error('这项决策已有变动，请刷新后核对。')
  if (!entry.value.trim() || !entry.reason.trim()) throw Error('请填写决定和理由。')
  return [...log,entry]
}

export function decisionContext(log:RecordEntry[],nodes:string[],focus:string) {
  const active=currentEntries(log).filter(x=>nodes.some(id=>applies(x,id,focus)))
  return active.map(x=>({label:'已确认的'+ranges[x.scope]+'决策（第 '+x.revision+' 版）',
    text:x.value+'\n理由：'+x.reason}))
}

// This is a review hint, never an automatic contradiction verdict.
export function reviewCandidates(text:string,log:RecordEntry[]) {
  const tokens=terms(text)
  return currentEntries(log).filter(x=>x.status==='active' && [...terms(x.value)].some(t=>tokens.has(t)))
}
