function createBridge(ctx) {
  const messages = {
    path:'请选择 C 盘以外的本机固定磁盘，使用完整路径并避开链接目录。',
    occupied:'请选择一个空文件夹或已有的 GitBrain 笔记目录。',
    locked:'笔记目录正在使用中，请稍后重试。若反复出现，请检查工作区。',
    noteInput:'请检查笔记内容和名称。',
    tooLarge:'这份笔记超过 12 MiB，请减少内容后重试。',
    foreign:'笔记文件不完整或不属于 GitBrain，未覆盖原件。',
    missing:'这份存档已找不到。',
    disk:'无法读写笔记，请检查 D 盘、工作区权限和可用空间。',
    conflict:'这份笔记在别处改过，请先另存一份再重新打开。',
    workspaceChanged:'工作区已切换，请重新打开笔记。',
    offline:'当前 dsh 未连接到笔记服务。你仍可编辑笔记或粘贴回答。',
    timeout:'等待笔记目录超时，请稍后重试。'
  };
  function failure(code) {
    if (code === 'aborted') return new DOMException('已停止回答','AbortError');
    const error = new Error(messages[code] || messages.disk);
    error.code = code;
    return error;
  }
  async function call(name, args, signal) {
    if (signal?.aborted) throw failure('aborted');
    const deadline = AbortSignal.timeout(30000);
    const active = signal ? AbortSignal.any([signal, deadline]) : deadline;
    let reply;
    try {
      reply = await ctx.connection.rpc.call('/api','gitbrainNotebook/'+name,{args},active);
    } catch {}
    if (signal?.aborted) throw failure('aborted');
    if (deadline.aborted) throw failure('timeout');
    if (!reply?.ok || !reply.value) throw failure('offline');
    if (reply.value.error) throw failure(reply.value.error);
    return reply.value;
  }
  let workspaceKey;
  // A cold host may not have finished connecting or checking its drive.
  // Retry only the two idempotent startup reads, never mutations or requests to a model.
  async function readOnceMore(payload) {
    try {return await call('storage',{payload})}
    catch (error) {
      if (!['disk','offline'].includes(error.code)) throw error;
      await new Promise(resolve=>setTimeout(resolve,350));
      return call('storage',{payload});
    }
  }
  async function getWorkspace(){
    const result=await readOnceMore({op:'workspace'});
    workspaceKey=result.key;
    return {path:result.path};
  }
  async function storage(op,params={}){
    if(!workspaceKey)await getWorkspace();
    if(op==='read')return readOnceMore({op,key:workspaceKey,...params});
    return call('storage',{payload:{op,key:workspaceKey,...params}});
  }
  return {
    workspace:getWorkspace,
    async configure(path){
      const result=await storage('configure',{path});
      workspaceKey=result.key;
      return {path:result.path};
    },
    read:sessionId=>storage('read',{sessionId}),
    save:(sessionId,data,etag)=>storage('save',{sessionId,data,etag}),
    async list(){return (await storage('list')).items},
    archive:(title,data)=>storage('archive',{title,data}),
    open:id=>storage('open',{id}),
    remove:id=>storage('remove',{id})
  };
}
