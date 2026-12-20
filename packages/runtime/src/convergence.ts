import type {Decision} from '@gitbrain/core/v1'
import {openBranches, type Branch} from './branch.ts'
import type {AssistInput} from './harness.ts'
import {terms} from '@gitbrain/retrieval'

export type RangeKind='local'|'node'|'global'
export type Goal='knowledge'|'draft'|'decision'
export type SnapshotNode={
  id:string;title:string;revision:number;markdown:string;branches:Branch[]
  parent?:string;origin?:string;locked:boolean
}
export type Anchor={text:string;from:number;to:number;branch?:string;turn?:number}
export type Plan={
  range:RangeKind;goal:Goal;current:string;ids:string[];anchor?:Anchor;includeThreads:boolean
}
export type SourceRef={node:string;revision:number;label:string;text:string;branch?:string}
export type RecordEntry=Decision & {
  scope:RangeKind; node:string; quote?:string; sources:SourceRef[]; timestamp:number
}
export const goals={knowledge:'知识笔记',draft:'文稿',decision:'决策'}
export const ranges={local:'局部',node:'节点',global:'全局'}
export const prompts={
  knowledge:'归纳核心概念、相互关系、成立条件和反例。区分确定的知识、存在分歧的解释与待验证的问题，保留有用公式。',
  draft:'把材料整合成一份可直接使用的连贯 Markdown 文稿，去掉重复与对话痕迹，保持原意和写作风格。若替换局部，只给能接入原段的文字。',
  decision:'给出一项明确的决策建议及适用边界，简述备选方案、取舍和风险。指出与已有决策的冲突，未经确认不能声称已达成共识。'
}

export function collect(nodes:SnapshotNode[],plan:Plan):SourceRef[] {
  const ids=plan.range==='global'?[...new Set(plan.ids)]:[plan.current]
  if (!ids.length) throw Error('请至少选择一个节点。')
  const local=plan.range==='local'
  if (local && !plan.anchor?.text.trim()) throw Error('请先划选需要整理的内容。')
  const result:SourceRef[]=[]
  for (const id of ids) {
    const node=nodes.find(n=>n.id===id)
    if (!node || node.locked) throw Error('来源节点已移除、正在写入或版本待核对，请稍后重新打开。')
    const label=node.title || '未命名文稿'
    const text=local?plan.anchor!.text:node.markdown
    const origin={node:id,revision:node.revision}
    if (text.trim()) result.push({...origin,label:label+(local?' · 选区':''),text})
    if (!plan.includeThreads) continue
    for (const branch of openBranches(node.branches)) {
      if (local && branch.id!==plan.anchor?.branch) continue
      const turns=local && plan.anchor?.turn!==undefined ? branch.turns.slice(0,plan.anchor.turn+1) : branch.turns
      const text=turns.map(t=>(t.quote?'引用：'+t.quote+'\n':'')+'问：'+t.question+'\n答：'+t.answer).join('\n\n')
      if (text.trim()) result.push({...origin,label:label+' · 分支「'+branch.text.slice(0,60)+'」',text,branch:branch.id})
    }
  }
  if (!result.length) throw Error('所选内容为空。')
  return result
}

export function convergenceInput(plan:Plan,refs:SourceRef[],instruction:string):AssistInput {
  const context=refs.map(({label,text})=>({label,text}))
  if (JSON.stringify(context).length>28000) throw Error('材料过长，请减少节点、取消分支或先分段整理。')
  return {action:'converge',goal:plan.goal,text:ranges[plan.range],context,turns:[],
    instruction:instruction.trim() || '请按所选目标整理以上材料。'}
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
