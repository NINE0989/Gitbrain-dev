export const preferenceEvent='gitbrain:preferences'
export function enabled(key:'web'|'semantic') {
  try {return localStorage.getItem('gitbrain:'+key)!=='off'} catch {return false}
}
export function setEnabled(key:'web'|'semantic',value:boolean) {
  localStorage.setItem('gitbrain:'+key,value?'on':'off')
  window.dispatchEvent(new Event(preferenceEvent))
}
