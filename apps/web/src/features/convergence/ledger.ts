import {revise, type RecordEntry} from '@gitbrain/runtime'

const key=(topic:string)=>'gitbrain:decisions:1:'+topic
export function ledgerVersion(topic:string) {
  return localStorage.getItem(key(topic))||'[]'
}
export function ledger(topic:string):RecordEntry[] {
  const data=JSON.parse(ledgerVersion(topic))
  if (!Array.isArray(data)) throw Error('无法读取决策记录。')
  return data
}
export function checkLedger(topic:string,expected:RecordEntry[]) {
  if (JSON.stringify(ledger(topic))!==JSON.stringify(expected))
    throw Error('已有决策变动，请重新打开并核对。')
}
export async function record(entry:RecordEntry,expected:RecordEntry[]) {
  const save=()=>{
    checkLedger(entry.documentId,expected)
    const next=revise(expected,entry)
    localStorage.setItem(key(entry.documentId),JSON.stringify(next))
    return next
  }
  return navigator.locks ? navigator.locks.request(key(entry.documentId),save) : save()
}
