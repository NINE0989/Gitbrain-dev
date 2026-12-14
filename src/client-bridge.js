function createBridge(ctx) {
  const messages = {
    path:'请选择 C 盘以外的本机固定磁盘，使用完整路径并避开链接目录。',
    occupied:'请选择一个空文件夹或已有的 GitBrain 笔记目录。',
    locked:'笔记目录正在使用中，请稍后重试。若反复出现，请检查工作区。',
    noteInput:'请检查笔记内容和名称。',
    tooLarge:'这份画布超过 12 MiB，请减少内容后重试。',
    foreign:'笔记文件不完整或不属于 GitBrain，未覆盖原件。',
    missing:'这份存档已找不到。',
    disk:'无法读写笔记，请检查 D 盘、工作区权限和可用空间。',
    conflict:'这份画布在别处改过，请先另存一份再重新打开。',
    workspaceChanged:'工作区已切换，请重新打开画布。',
    offline:'当前 dsh 未连接到画布服务。你仍可编辑画布或粘贴回答。',
    catalog:'暂时读不到模型列表，请稍后再试。',
    owner:'只有本机 dsh 的所有者可以使用此功能。',
    route:'这个模型已不可用，请重新选择。',
    input:'请填写问题并选择模型。',
    auth:'请先在 dsh 的模型设置中登录或配置所选模型。',
    limit:'请求过于频繁或余额不足，请检查模型账户。',
    large:'本次内容过长，请减少选中的文字。',
    busy:'正在回答另一个问题，请稍后再问。',
    tool:'模型要求调用工具，画布不会执行。请换一种问法。',
    partial:'回答不完整，请缩小问题后重试。',
    empty:'模型没有返回文字，请换一种问法。',
    provider:'没有收到回答，请检查 dsh 的模型设置或稍后再试。',
    timeout:'等待回答超时，请稍后重试。'
  };
  function failure(code) {
    if (code === 'aborted') return new DOMException('已停止回答','AbortError');
    const error = new Error(messages[code] || messages.provider);
    error.code = code;
    return error;
  }
  async function call(name, args, signal) {
    if (signal?.aborted) throw failure('aborted');
    const deadline = AbortSignal.timeout(name === 'models' ? 15000 : 125000);
    const active = signal ? AbortSignal.any([signal, deadline]) : deadline;
    let reply;
    try {
      reply = await ctx.connection.rpc.call('/api','gitbrainCanvas/'+name,{args},active);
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
    async models(){
      const value = await call('models',{});
      if (!Array.isArray(value.models)) throw failure('catalog');
      return value.models;
    },
    async ask({provider,model,text}, signal){
      const value = await call('ask',{payload:{provider,model,text}},signal);
      if (typeof value.text !== 'string' || !value.text.trim()) throw failure('empty');
      return value.text;
    }
  };
}
