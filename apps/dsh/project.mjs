// dsh 0.3.0-rc.4 derives the current workspace from the main-view session.
// Don't guess from the last used workspace, folder name or sidebar order.
export const isWorkspace = id => typeof id === 'string' &&
  /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id)

export function activeProject(ctx) {
  const {byId} = ctx.sessions.list.getSnapshot()
  const {items,phase} = ctx.workspaces.list.getSnapshot()
  const active = Object.values(byId).filter(row => row.retainedBy.mainView > 0)
  if (active.length !== 1 || phase !== 'ready') return
  const session = active[0]
  let owner = session
  const seen = new Set()
  while ((owner.origin === 'side' || owner.origin === 'subagent') && owner.parentId) {
    if (seen.has(owner.id)) return
    seen.add(owner.id)
    owner = byId[owner.parentId]
    if (!owner) return
  }
  const matches = items.filter(item => item.sessionIds.includes(owner.id))
  if (matches.length !== 1 || !isWorkspace(matches[0].workspaceId)) return
  return {workspace:matches[0].workspaceId,session}
}

export function prefixFor(workspace) {
  if (!isWorkspace(workspace)) throw Error('请先在 dsh 选择工作区。')
  return 'gitbrain:dsh:' + workspace + ':'
}

// The Web editor enumerates keys to find recent topics, branches and layouts.
// Expose only this project's logical keys. Keep the browser's Storage intact.
export function storageFor(workspace, storage) {
  const prefix = prefixFor(workspace)
  return new Proxy({
    getItem: key => storage.getItem(prefix + key),
    setItem: (key,value) => storage.setItem(prefix + key,value),
    removeItem: key => storage.removeItem(prefix + key)
  },{
    ownKeys: () => Object.keys(storage).filter(k => k.startsWith(prefix)).map(k => k.slice(prefix.length)),
    getOwnPropertyDescriptor: (_,key) => typeof key === 'string' && storage.getItem(prefix + key) !== null
      ? {enumerable:true,configurable:true} : undefined
  })
}
