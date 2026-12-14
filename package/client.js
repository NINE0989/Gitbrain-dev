// DSH 0.3.0-rc.1. The host owns the conversation, its scroll tree and its composer.
window.__ModuleLoader__.load({
  id:'dsh-gitbrain-canvas',
  factory(require){
    const {createElement:h,createContext,useContext,useRef,useState,useLayoutEffect}=require('react');
    const id='dsh-gitbrain-canvas',FrameContext=createContext(null);
    const frames=new Map(),anchors=new Map();
    const action={display:'inline-flex',alignItems:'center',gap:5,padding:'5px 8px',borderRadius:8,
      color:'var(--dsw-alias-label-primary)',background:'transparent',border:0,fontSize:13,cursor:'pointer'};
    let api,sidebar;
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

    function mountCanvas(container,connection){
      const ICONS={
 "activity": "<path d=\"M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2\"/>",
 "alarm-clock": "<circle cx=\"12\" cy=\"13\" r=\"8\"/><path d=\"M12 9v4l2 2\"/><path d=\"M5 3 2 6\"/><path d=\"m22 6-3-3\"/><path d=\"M6.38 18.7 4 21\"/><path d=\"M17.64 18.67 20 21\"/>",
 "align-justify": "<path d=\"M3 12h18\"/><path d=\"M3 18h18\"/><path d=\"M3 6h18\"/>",
 "align-left": "<path d=\"M15 12H3\"/><path d=\"M17 18H3\"/><path d=\"M21 6H3\"/>",
 "archive": "<rect width=\"20\" height=\"5\" x=\"2\" y=\"3\" rx=\"1\"/><path d=\"M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8\"/><path d=\"M10 12h4\"/>",
 "arrow-down": "<path d=\"M12 5v14\"/><path d=\"m19 12-7 7-7-7\"/>",
 "arrow-down-to-line": "<path d=\"M12 17V3\"/><path d=\"m6 11 6 6 6-6\"/><path d=\"M19 21H5\"/>",
 "arrow-left": "<path d=\"m12 19-7-7 7-7\"/><path d=\"M19 12H5\"/>",
 "arrow-right": "<path d=\"M5 12h14\"/><path d=\"m12 5 7 7-7 7\"/>",
 "arrow-up": "<path d=\"m5 12 7-7 7 7\"/><path d=\"M12 19V5\"/>",
 "arrow-up-right": "<path d=\"M7 7h10v10\"/><path d=\"M7 17 17 7\"/>",
 "asterisk": "<path d=\"M12 6v12\"/><path d=\"M17.196 9 6.804 15\"/><path d=\"m6.804 9 10.392 6\"/>",
 "at-sign": "<circle cx=\"12\" cy=\"12\" r=\"4\"/><path d=\"M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8\"/>",
 "audio-lines": "<path d=\"M2 10v3\"/><path d=\"M6 6v11\"/><path d=\"M10 3v18\"/><path d=\"M14 8v7\"/><path d=\"M18 5v13\"/><path d=\"M22 10v3\"/>",
 "badge-check": "<path d=\"M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z\"/><path d=\"m9 12 2 2 4-4\"/>",
 "badge-info": "<path d=\"M3.85 8.62a4 4 0 0 1 4.78-4.77 4 4 0 0 1 6.74 0 4 4 0 0 1 4.78 4.78 4 4 0 0 1 0 6.74 4 4 0 0 1-4.77 4.78 4 4 0 0 1-6.75 0 4 4 0 0 1-4.78-4.77 4 4 0 0 1 0-6.76Z\"/><line x1=\"12\" x2=\"12\" y1=\"16\" y2=\"12\"/><line x1=\"12\" x2=\"12.01\" y1=\"8\" y2=\"8\"/>",
 "between-horizontal-start": "<rect width=\"13\" height=\"7\" x=\"8\" y=\"3\" rx=\"1\"/><path d=\"m2 9 3 3-3 3\"/><rect width=\"13\" height=\"7\" x=\"8\" y=\"14\" rx=\"1\"/>",
 "book-open": "<path d=\"M12 7v14\"/><path d=\"M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z\"/>",
 "book-open-text": "<path d=\"M12 7v14\"/><path d=\"M16 12h2\"/><path d=\"M16 8h2\"/><path d=\"M3 18a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h5a4 4 0 0 1 4 4 4 4 0 0 1 4-4h5a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z\"/><path d=\"M6 12h2\"/><path d=\"M6 8h2\"/>",
 "bookmark": "<path d=\"m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z\"/>",
 "bot": "<path d=\"M12 8V4H8\"/><rect width=\"16\" height=\"12\" x=\"4\" y=\"8\" rx=\"2\"/><path d=\"M2 14h2\"/><path d=\"M20 14h2\"/><path d=\"M15 13v2\"/><path d=\"M9 13v2\"/>",
 "boxes": "<path d=\"M2.97 12.92A2 2 0 0 0 2 14.63v3.24a2 2 0 0 0 .97 1.71l3 1.8a2 2 0 0 0 2.06 0L12 19v-5.5l-5-3-4.03 2.42Z\"/><path d=\"m7 16.5-4.74-2.85\"/><path d=\"m7 16.5 5-3\"/><path d=\"M7 16.5v5.17\"/><path d=\"M12 13.5V19l3.97 2.38a2 2 0 0 0 2.06 0l3-1.8a2 2 0 0 0 .97-1.71v-3.24a2 2 0 0 0-.97-1.71L17 10.5l-5 3Z\"/><path d=\"m17 16.5-5-3\"/><path d=\"m17 16.5 4.74-2.85\"/><path d=\"M17 16.5v5.17\"/><path d=\"M7.97 4.42A2 2 0 0 0 7 6.13v4.37l5 3 5-3V6.13a2 2 0 0 0-.97-1.71l-3-1.8a2 2 0 0 0-2.06 0l-3 1.8Z\"/><path d=\"M12 8 7.26 5.15\"/><path d=\"m12 8 4.74-2.85\"/><path d=\"M12 13.5V8\"/>",
 "brackets": "<path d=\"M16 3h3v18h-3\"/><path d=\"M8 21H5V3h3\"/>",
 "brain": "<path d=\"M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z\"/><path d=\"M12 5a3 3 0 1 1 5.997.125 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z\"/><path d=\"M15 13a4.5 4.5 0 0 1-3-4 4.5 4.5 0 0 1-3 4\"/><path d=\"M17.599 6.5a3 3 0 0 0 .399-1.375\"/><path d=\"M6.003 5.125A3 3 0 0 0 6.401 6.5\"/><path d=\"M3.477 10.896a4 4 0 0 1 .585-.396\"/><path d=\"M19.938 10.5a4 4 0 0 1 .585.396\"/><path d=\"M6 18a4 4 0 0 1-1.967-.516\"/><path d=\"M19.967 17.484A4 4 0 0 1 18 18\"/>",
 "brain-circuit": "<path d=\"M12 5a3 3 0 1 0-5.997.125 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z\"/><path d=\"M9 13a4.5 4.5 0 0 0 3-4\"/><path d=\"M6.003 5.125A3 3 0 0 0 6.401 6.5\"/><path d=\"M3.477 10.896a4 4 0 0 1 .585-.396\"/><path d=\"M6 18a4 4 0 0 1-1.967-.516\"/><path d=\"M12 13h4\"/><path d=\"M12 18h6a2 2 0 0 1 2 2v1\"/><path d=\"M12 8h8\"/><path d=\"M16 8V5a2 2 0 0 1 2-2\"/><circle cx=\"16\" cy=\"13\" r=\".5\"/><circle cx=\"18\" cy=\"3\" r=\".5\"/><circle cx=\"20\" cy=\"21\" r=\".5\"/><circle cx=\"20\" cy=\"8\" r=\".5\"/>",
 "check": "<path d=\"M20 6 9 17l-5-5\"/>",
 "check-check": "<path d=\"M18 6 7 17l-5-5\"/><path d=\"m22 10-7.5 7.5L13 16\"/>",
 "chevron-down": "<path d=\"m6 9 6 6 6-6\"/>",
 "chevron-left": "<path d=\"m15 18-6-6 6-6\"/>",
 "chevron-right": "<path d=\"m9 18 6-6-6-6\"/>",
 "chevron-up": "<path d=\"m18 15-6-6-6 6\"/>",
 "chevrons-up-down": "<path d=\"m7 15 5 5 5-5\"/><path d=\"m7 9 5-5 5 5\"/>",
 "circle": "<circle cx=\"12\" cy=\"12\" r=\"10\"/>",
 "circle-alert": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><line x1=\"12\" x2=\"12\" y1=\"8\" y2=\"12\"/><line x1=\"12\" x2=\"12.01\" y1=\"16\" y2=\"16\"/>",
 "circle-check": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"m9 12 2 2 4-4\"/>",
 "circle-dashed": "<path d=\"M10.1 2.182a10 10 0 0 1 3.8 0\"/><path d=\"M13.9 21.818a10 10 0 0 1-3.8 0\"/><path d=\"M17.609 3.721a10 10 0 0 1 2.69 2.7\"/><path d=\"M2.182 13.9a10 10 0 0 1 0-3.8\"/><path d=\"M20.279 17.609a10 10 0 0 1-2.7 2.69\"/><path d=\"M21.818 10.1a10 10 0 0 1 0 3.8\"/><path d=\"M3.721 6.391a10 10 0 0 1 2.7-2.69\"/><path d=\"M6.391 20.279a10 10 0 0 1-2.69-2.7\"/>",
 "circle-help": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3\"/><path d=\"M12 17h.01\"/>",
 "circle-plus": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M8 12h8\"/><path d=\"M12 8v8\"/>",
 "circle-stop": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><rect x=\"9\" y=\"9\" width=\"6\" height=\"6\" rx=\"1\"/>",
 "circuit-board": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M11 9h4a2 2 0 0 0 2-2V3\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"M7 21v-4a2 2 0 0 1 2-2h4\"/><circle cx=\"15\" cy=\"15\" r=\"2\"/>",
 "clipboard": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"/>",
 "clipboard-check": "<rect width=\"8\" height=\"4\" x=\"8\" y=\"2\" rx=\"1\" ry=\"1\"/><path d=\"M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2\"/><path d=\"m9 14 2 2 4-4\"/>",
 "clock": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><polyline points=\"12 6 12 12 16 14\"/>",
 "clock-3": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><polyline points=\"12 6 12 12 16.5 12\"/>",
 "cloud": "<path d=\"M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z\"/>",
 "cloud-off": "<path d=\"m2 2 20 20\"/><path d=\"M5.782 5.782A7 7 0 0 0 9 19h8.5a4.5 4.5 0 0 0 1.307-.193\"/><path d=\"M21.532 16.5A4.5 4.5 0 0 0 17.5 10h-1.79A7.008 7.008 0 0 0 10 5.07\"/>",
 "columns-2": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M12 3v18\"/>",
 "command": "<path d=\"M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3\"/>",
 "compass": "<path d=\"m16.24 7.76-1.804 5.411a2 2 0 0 1-1.265 1.265L7.76 16.24l1.804-5.411a2 2 0 0 1 1.265-1.265z\"/><circle cx=\"12\" cy=\"12\" r=\"10\"/>",
 "copy": "<rect width=\"14\" height=\"14\" x=\"8\" y=\"8\" rx=\"2\" ry=\"2\"/><path d=\"M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2\"/>",
 "corner-down-left": "<polyline points=\"9 10 4 15 9 20\"/><path d=\"M20 4v7a4 4 0 0 1-4 4H4\"/>",
 "corner-down-right": "<polyline points=\"15 10 20 15 15 20\"/><path d=\"M4 4v7a4 4 0 0 0 4 4h12\"/>",
 "corner-up-left": "<polyline points=\"9 14 4 9 9 4\"/><path d=\"M20 20v-7a4 4 0 0 0-4-4H4\"/>",
 "database": "<ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\"/><path d=\"M3 5V19A9 3 0 0 0 21 19V5\"/><path d=\"M3 12A9 3 0 0 0 21 12\"/>",
 "download": "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><polyline points=\"7 10 12 15 17 10\"/><line x1=\"12\" x2=\"12\" y1=\"15\" y2=\"3\"/>",
 "ellipsis": "<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"19\" cy=\"12\" r=\"1\"/><circle cx=\"5\" cy=\"12\" r=\"1\"/>",
 "ellipsis-vertical": "<circle cx=\"12\" cy=\"12\" r=\"1\"/><circle cx=\"12\" cy=\"5\" r=\"1\"/><circle cx=\"12\" cy=\"19\" r=\"1\"/>",
 "expand": "<path d=\"m21 21-6-6m6 6v-4.8m0 4.8h-4.8\"/><path d=\"M3 16.2V21m0 0h4.8M3 21l6-6\"/><path d=\"M21 7.8V3m0 0h-4.8M21 3l-6 6\"/><path d=\"M3 7.8V3m0 0h4.8M3 3l6 6\"/>",
 "external-link": "<path d=\"M15 3h6v6\"/><path d=\"M10 14 21 3\"/><path d=\"M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6\"/>",
 "eye": "<path d=\"M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
 "eye-off": "<path d=\"M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49\"/><path d=\"M14.084 14.158a3 3 0 0 1-4.242-4.242\"/><path d=\"M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143\"/><path d=\"m2 2 20 20\"/>",
 "file": "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\"/><path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/>",
 "file-check": "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\"/><path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/><path d=\"m9 15 2 2 4-4\"/>",
 "file-clock": "<path d=\"M16 22h2a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v3\"/><path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/><circle cx=\"8\" cy=\"16\" r=\"6\"/><path d=\"M9.5 17.5 8 16.25V14\"/>",
 "file-code-2": "<path d=\"M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4\"/><path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/><path d=\"m5 12-3 3 3 3\"/><path d=\"m9 18 3-3-3-3\"/>",
 "file-down": "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\"/><path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/><path d=\"M12 18v-6\"/><path d=\"m9 15 3 3 3-3\"/>",
 "file-input": "<path d=\"M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4\"/><path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/><path d=\"M2 15h10\"/><path d=\"m9 18 3-3-3-3\"/>",
 "file-output": "<path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/><path d=\"M4 7V4a2 2 0 0 1 2-2 2 2 0 0 0-2 2\"/><path d=\"M4.063 20.999a2 2 0 0 0 2 1L18 22a2 2 0 0 0 2-2V7l-5-5H6\"/><path d=\"m5 11-3 3\"/><path d=\"m5 17-3-3h10\"/>",
 "file-plus-2": "<path d=\"M4 22h14a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v4\"/><path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/><path d=\"M3 15h6\"/><path d=\"M6 12v6\"/>",
 "file-text": "<path d=\"M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z\"/><path d=\"M14 2v4a2 2 0 0 0 2 2h4\"/><path d=\"M10 9H8\"/><path d=\"M16 13H8\"/><path d=\"M16 17H8\"/>",
 "files": "<path d=\"M20 7h-3a2 2 0 0 1-2-2V2\"/><path d=\"M9 18a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h7l4 4v10a2 2 0 0 1-2 2Z\"/><path d=\"M3 7.6v12.8A1.6 1.6 0 0 0 4.6 22h9.8\"/>",
 "filter": "<polygon points=\"22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3\"/>",
 "fingerprint": "<path d=\"M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4\"/><path d=\"M14 13.12c0 2.38 0 6.38-1 8.88\"/><path d=\"M17.29 21.02c.12-.6.43-2.3.5-3.02\"/><path d=\"M2 12a10 10 0 0 1 18-6\"/><path d=\"M2 16h.01\"/><path d=\"M21.8 16c.2-2 .131-5.354 0-6\"/><path d=\"M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2\"/><path d=\"M8.65 22c.21-.66.45-1.32.57-2\"/><path d=\"M9 6.8a6 6 0 0 1 9 5.2v2\"/>",
 "flask-conical": "<path d=\"M14 2v6a2 2 0 0 0 .245.96l5.51 10.08A2 2 0 0 1 18 22H6a2 2 0 0 1-1.755-2.96l5.51-10.08A2 2 0 0 0 10 8V2\"/><path d=\"M6.453 15h11.094\"/><path d=\"M8.5 2h7\"/>",
 "folder": "<path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\"/>",
 "folder-closed": "<path d=\"M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z\"/><path d=\"M2 10h20\"/>",
 "folder-open": "<path d=\"m6 14 1.5-2.9A2 2 0 0 1 9.24 10H20a2 2 0 0 1 1.94 2.5l-1.54 6a2 2 0 0 1-1.95 1.5H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h3.9a2 2 0 0 1 1.69.9l.81 1.2a2 2 0 0 0 1.67.9H18a2 2 0 0 1 2 2v2\"/>",
 "forward": "<polyline points=\"15 17 20 12 15 7\"/><path d=\"M4 18v-2a4 4 0 0 1 4-4h12\"/>",
 "git-branch": "<line x1=\"6\" x2=\"6\" y1=\"3\" y2=\"15\"/><circle cx=\"18\" cy=\"6\" r=\"3\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><path d=\"M18 9a9 9 0 0 1-9 9\"/>",
 "git-commit-horizontal": "<circle cx=\"12\" cy=\"12\" r=\"3\"/><line x1=\"3\" x2=\"9\" y1=\"12\" y2=\"12\"/><line x1=\"15\" x2=\"21\" y1=\"12\" y2=\"12\"/>",
 "git-compare": "<circle cx=\"18\" cy=\"18\" r=\"3\"/><circle cx=\"6\" cy=\"6\" r=\"3\"/><path d=\"M13 6h3a2 2 0 0 1 2 2v7\"/><path d=\"M11 18H8a2 2 0 0 1-2-2V9\"/>",
 "git-fork": "<circle cx=\"12\" cy=\"18\" r=\"3\"/><circle cx=\"6\" cy=\"6\" r=\"3\"/><circle cx=\"18\" cy=\"6\" r=\"3\"/><path d=\"M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9\"/><path d=\"M12 12v3\"/>",
 "git-merge": "<circle cx=\"18\" cy=\"18\" r=\"3\"/><circle cx=\"6\" cy=\"6\" r=\"3\"/><path d=\"M6 21V9a9 9 0 0 0 9 9\"/>",
 "graduation-cap": "<path d=\"M21.42 10.922a1 1 0 0 0-.019-1.838L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.832l8.57 3.908a2 2 0 0 0 1.66 0z\"/><path d=\"M22 10v6\"/><path d=\"M6 12.5V16a6 3 0 0 0 12 0v-3.5\"/>",
 "grip-vertical": "<circle cx=\"9\" cy=\"12\" r=\"1\"/><circle cx=\"9\" cy=\"5\" r=\"1\"/><circle cx=\"9\" cy=\"19\" r=\"1\"/><circle cx=\"15\" cy=\"12\" r=\"1\"/><circle cx=\"15\" cy=\"5\" r=\"1\"/><circle cx=\"15\" cy=\"19\" r=\"1\"/>",
 "hash": "<line x1=\"4\" x2=\"20\" y1=\"9\" y2=\"9\"/><line x1=\"4\" x2=\"20\" y1=\"15\" y2=\"15\"/><line x1=\"10\" x2=\"8\" y1=\"3\" y2=\"21\"/><line x1=\"16\" x2=\"14\" y1=\"3\" y2=\"21\"/>",
 "heading": "<path d=\"M6 12h12\"/><path d=\"M6 20V4\"/><path d=\"M18 20V4\"/>",
 "highlighter": "<path d=\"m9 11-6 6v3h9l3-3\"/><path d=\"m22 12-4.6 4.6a2 2 0 0 1-2.8 0l-5.2-5.2a2 2 0 0 1 0-2.8L14 4\"/>",
 "history": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/><path d=\"M12 7v5l4 2\"/>",
 "house": "<path d=\"M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8\"/><path d=\"M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z\"/>",
 "image": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\" ry=\"2\"/><circle cx=\"9\" cy=\"9\" r=\"2\"/><path d=\"m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21\"/>",
 "inbox": "<polyline points=\"22 12 16 12 14 15 10 15 8 12 2 12\"/><path d=\"M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z\"/>",
 "infinity": "<path d=\"M12 12c-2-2.67-4-4-6-4a4 4 0 1 0 0 8c2 0 4-1.33 6-4Zm0 0c2 2.67 4 4 6 4a4 4 0 0 0 0-8c-2 0-4 1.33-6 4Z\"/>",
 "info": "<circle cx=\"12\" cy=\"12\" r=\"10\"/><path d=\"M12 16v-4\"/><path d=\"M12 8h.01\"/>",
 "iteration-ccw": "<path d=\"M20 10c0-4.4-3.6-8-8-8s-8 3.6-8 8 3.6 8 8 8h8\"/><polyline points=\"16 14 20 18 16 22\"/>",
 "key-round": "<path d=\"M2.586 17.414A2 2 0 0 0 2 18.828V21a1 1 0 0 0 1 1h3a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h1a1 1 0 0 0 1-1v-1a1 1 0 0 1 1-1h.172a2 2 0 0 0 1.414-.586l.814-.814a6.5 6.5 0 1 0-4-4z\"/><circle cx=\"16.5\" cy=\"7.5\" r=\".5\" fill=\"currentColor\"/>",
 "layers": "<path d=\"M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z\"/><path d=\"M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12\"/><path d=\"M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17\"/>",
 "layers-2": "<path d=\"m16.02 12 5.48 3.13a1 1 0 0 1 0 1.74L13 21.74a2 2 0 0 1-2 0l-8.5-4.87a1 1 0 0 1 0-1.74L7.98 12\"/><path d=\"M13 13.74a2 2 0 0 1-2 0L2.5 8.87a1 1 0 0 1 0-1.74L11 2.26a2 2 0 0 1 2 0l8.5 4.87a1 1 0 0 1 0 1.74Z\"/>",
 "library": "<path d=\"m16 6 4 14\"/><path d=\"M12 6v14\"/><path d=\"M8 8v12\"/><path d=\"M4 4v16\"/>",
 "lightbulb": "<path d=\"M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5\"/><path d=\"M9 18h6\"/><path d=\"M10 22h4\"/>",
 "link": "<path d=\"M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71\"/><path d=\"M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71\"/>",
 "link-2": "<path d=\"M9 17H7A5 5 0 0 1 7 7h2\"/><path d=\"M15 7h2a5 5 0 1 1 0 10h-2\"/><line x1=\"8\" x2=\"16\" y1=\"12\" y2=\"12\"/>",
 "list": "<path d=\"M3 12h.01\"/><path d=\"M3 18h.01\"/><path d=\"M3 6h.01\"/><path d=\"M8 12h13\"/><path d=\"M8 18h13\"/><path d=\"M8 6h13\"/>",
 "list-filter": "<path d=\"M3 6h18\"/><path d=\"M7 12h10\"/><path d=\"M10 18h4\"/>",
 "list-tree": "<path d=\"M21 12h-8\"/><path d=\"M21 6H8\"/><path d=\"M21 18h-8\"/><path d=\"M3 6v4c0 1.1.9 2 2 2h3\"/><path d=\"M3 10v6c0 1.1.9 2 2 2h3\"/>",
 "loader-circle": "<path d=\"M21 12a9 9 0 1 1-6.219-8.56\"/>",
 "lock": "<rect width=\"18\" height=\"11\" x=\"3\" y=\"11\" rx=\"2\" ry=\"2\"/><path d=\"M7 11V7a5 5 0 0 1 10 0v4\"/>",
 "lock-keyhole": "<circle cx=\"12\" cy=\"16\" r=\"1\"/><rect x=\"3\" y=\"10\" width=\"18\" height=\"12\" rx=\"2\"/><path d=\"M7 10V7a5 5 0 0 1 10 0v3\"/>",
 "log-out": "<path d=\"M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4\"/><polyline points=\"16 17 21 12 16 7\"/><line x1=\"21\" x2=\"9\" y1=\"12\" y2=\"12\"/>",
 "maximize": "<path d=\"M8 3H5a2 2 0 0 0-2 2v3\"/><path d=\"M21 8V5a2 2 0 0 0-2-2h-3\"/><path d=\"M3 16v3a2 2 0 0 0 2 2h3\"/><path d=\"M16 21h3a2 2 0 0 0 2-2v-3\"/>",
 "maximize-2": "<polyline points=\"15 3 21 3 21 9\"/><polyline points=\"9 21 3 21 3 15\"/><line x1=\"21\" x2=\"14\" y1=\"3\" y2=\"10\"/><line x1=\"3\" x2=\"10\" y1=\"21\" y2=\"14\"/>",
 "menu": "<line x1=\"4\" x2=\"20\" y1=\"12\" y2=\"12\"/><line x1=\"4\" x2=\"20\" y1=\"6\" y2=\"6\"/><line x1=\"4\" x2=\"20\" y1=\"18\" y2=\"18\"/>",
 "message-circle": "<path d=\"M7.9 20A9 9 0 1 0 4 16.1L2 22Z\"/>",
 "message-circle-plus": "<path d=\"M7.9 20A9 9 0 1 0 4 16.1L2 22Z\"/><path d=\"M8 12h8\"/><path d=\"M12 8v8\"/>",
 "message-square": "<path d=\"M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z\"/>",
 "messages-square": "<path d=\"M14 9a2 2 0 0 1-2 2H6l-4 4V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2z\"/><path d=\"M18 9h2a2 2 0 0 1 2 2v11l-4-4h-6a2 2 0 0 1-2-2v-1\"/>",
 "minimize": "<path d=\"M8 3v3a2 2 0 0 1-2 2H3\"/><path d=\"M21 8h-3a2 2 0 0 1-2-2V3\"/><path d=\"M3 16h3a2 2 0 0 1 2 2v3\"/><path d=\"M16 21v-3a2 2 0 0 1 2-2h3\"/>",
 "minimize-2": "<polyline points=\"4 14 10 14 10 20\"/><polyline points=\"20 10 14 10 14 4\"/><line x1=\"14\" x2=\"21\" y1=\"10\" y2=\"3\"/><line x1=\"3\" x2=\"10\" y1=\"21\" y2=\"14\"/>",
 "minus": "<path d=\"M5 12h14\"/>",
 "mouse-pointer-2": "<path d=\"M4.037 4.688a.495.495 0 0 1 .651-.651l16 6.5a.5.5 0 0 1-.063.947l-6.124 1.58a2 2 0 0 0-1.438 1.435l-1.579 6.126a.5.5 0 0 1-.947.063z\"/>",
 "move": "<path d=\"M12 2v20\"/><path d=\"m15 19-3 3-3-3\"/><path d=\"m19 9 3 3-3 3\"/><path d=\"M2 12h20\"/><path d=\"m5 9-3 3 3 3\"/><path d=\"m9 5 3-3 3 3\"/>",
 "navigation-2": "<polygon points=\"12 2 19 21 12 17 5 21 12 2\"/>",
 "network": "<rect x=\"16\" y=\"16\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"2\" y=\"16\" width=\"6\" height=\"6\" rx=\"1\"/><rect x=\"9\" y=\"2\" width=\"6\" height=\"6\" rx=\"1\"/><path d=\"M5 16v-3a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v3\"/><path d=\"M12 12V8\"/>",
 "notebook-pen": "<path d=\"M13.4 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7.4\"/><path d=\"M2 6h4\"/><path d=\"M2 10h4\"/><path d=\"M2 14h4\"/><path d=\"M2 18h4\"/><path d=\"M21.378 5.626a1 1 0 1 0-3.004-3.004l-5.01 5.012a2 2 0 0 0-.506.854l-.837 2.87a.5.5 0 0 0 .62.62l2.87-.837a2 2 0 0 0 .854-.506z\"/>",
 "notebook-tabs": "<path d=\"M2 6h4\"/><path d=\"M2 10h4\"/><path d=\"M2 14h4\"/><path d=\"M2 18h4\"/><rect width=\"16\" height=\"20\" x=\"4\" y=\"2\" rx=\"2\"/><path d=\"M15 2v20\"/><path d=\"M15 7h5\"/><path d=\"M15 12h5\"/><path d=\"M15 17h5\"/>",
 "octagon-alert": "<path d=\"M12 16h.01\"/><path d=\"M12 8v4\"/><path d=\"M15.312 2a2 2 0 0 1 1.414.586l4.688 4.688A2 2 0 0 1 22 8.688v6.624a2 2 0 0 1-.586 1.414l-4.688 4.688a2 2 0 0 1-1.414.586H8.688a2 2 0 0 1-1.414-.586l-4.688-4.688A2 2 0 0 1 2 15.312V8.688a2 2 0 0 1 .586-1.414l4.688-4.688A2 2 0 0 1 8.688 2z\"/>",
 "origami": "<path d=\"M12 12V4a1 1 0 0 1 1-1h6.297a1 1 0 0 1 .651 1.759l-4.696 4.025\"/><path d=\"m12 21-7.414-7.414A2 2 0 0 1 4 12.172V6.415a1.002 1.002 0 0 1 1.707-.707L20 20.009\"/><path d=\"m12.214 3.381 8.414 14.966a1 1 0 0 1-.167 1.199l-1.168 1.163a1 1 0 0 1-.706.291H6.351a1 1 0 0 1-.625-.219L3.25 18.8a1 1 0 0 1 .631-1.781l4.165.027\"/>",
 "panel-left": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M9 3v18\"/>",
 "panel-left-close": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M9 3v18\"/><path d=\"m16 15-3-3 3-3\"/>",
 "panel-left-open": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M9 3v18\"/><path d=\"m14 9 3 3-3 3\"/>",
 "panel-right": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M15 3v18\"/>",
 "panel-right-close": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M15 3v18\"/><path d=\"m8 9 3 3-3 3\"/>",
 "panel-right-open": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M15 3v18\"/><path d=\"m10 15-3-3 3-3\"/>",
 "panel-top": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M3 9h18\"/>",
 "parentheses": "<path d=\"M8 21s-4-3-4-9 4-9 4-9\"/><path d=\"M16 3s4 3 4 9-4 9-4 9\"/>",
 "pause": "<rect x=\"14\" y=\"4\" width=\"4\" height=\"16\" rx=\"1\"/><rect x=\"6\" y=\"4\" width=\"4\" height=\"16\" rx=\"1\"/>",
 "pen-line": "<path d=\"M12 20h9\"/><path d=\"M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z\"/>",
 "pencil": "<path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\"/><path d=\"m15 5 4 4\"/>",
 "pencil-line": "<path d=\"M12 20h9\"/><path d=\"M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z\"/><path d=\"m15 5 3 3\"/>",
 "pin": "<path d=\"M12 17v5\"/><path d=\"M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z\"/>",
 "pin-off": "<path d=\"M12 17v5\"/><path d=\"M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89\"/><path d=\"m2 2 20 20\"/><path d=\"M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11\"/>",
 "play": "<polygon points=\"6 3 20 12 6 21 6 3\"/>",
 "plug": "<path d=\"M12 22v-5\"/><path d=\"M9 8V2\"/><path d=\"M15 8V2\"/><path d=\"M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8Z\"/>",
 "plug-zap": "<path d=\"M6.3 20.3a2.4 2.4 0 0 0 3.4 0L12 18l-6-6-2.3 2.3a2.4 2.4 0 0 0 0 3.4Z\"/><path d=\"m2 22 3-3\"/><path d=\"M7.5 13.5 10 11\"/><path d=\"M10.5 16.5 13 14\"/><path d=\"m18 3-4 4h6l-4 4\"/>",
 "plus": "<path d=\"M5 12h14\"/><path d=\"M12 5v14\"/>",
 "quote": "<path d=\"M16 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z\"/><path d=\"M5 3a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2 1 1 0 0 1 1 1v1a2 2 0 0 1-2 2 1 1 0 0 0-1 1v2a1 1 0 0 0 1 1 6 6 0 0 0 6-6V5a2 2 0 0 0-2-2z\"/>",
 "redo-2": "<path d=\"m15 14 5-5-5-5\"/><path d=\"M20 9H9.5A5.5 5.5 0 0 0 4 14.5A5.5 5.5 0 0 0 9.5 20H13\"/>",
 "refresh-cw": "<path d=\"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8\"/><path d=\"M21 3v5h-5\"/><path d=\"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16\"/><path d=\"M8 16H3v5\"/>",
 "replace": "<path d=\"M14 4a2 2 0 0 1 2-2\"/><path d=\"M16 10a2 2 0 0 1-2-2\"/><path d=\"M20 2a2 2 0 0 1 2 2\"/><path d=\"M22 8a2 2 0 0 1-2 2\"/><path d=\"m3 7 3 3 3-3\"/><path d=\"M6 10V5a3 3 0 0 1 3-3h1\"/><rect x=\"2\" y=\"14\" width=\"8\" height=\"8\" rx=\"2\"/>",
 "reply": "<polyline points=\"9 17 4 12 9 7\"/><path d=\"M20 18v-2a4 4 0 0 0-4-4H4\"/>",
 "rotate-ccw": "<path d=\"M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8\"/><path d=\"M3 3v5h5\"/>",
 "route": "<circle cx=\"6\" cy=\"19\" r=\"3\"/><path d=\"M9 19h8.5a3.5 3.5 0 0 0 0-7h-11a3.5 3.5 0 0 1 0-7H15\"/><circle cx=\"18\" cy=\"5\" r=\"3\"/>",
 "save": "<path d=\"M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z\"/><path d=\"M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7\"/><path d=\"M7 3v4a1 1 0 0 0 1 1h7\"/>",
 "scan": "<path d=\"M3 7V5a2 2 0 0 1 2-2h2\"/><path d=\"M17 3h2a2 2 0 0 1 2 2v2\"/><path d=\"M21 17v2a2 2 0 0 1-2 2h-2\"/><path d=\"M7 21H5a2 2 0 0 1-2-2v-2\"/>",
 "scan-text": "<path d=\"M3 7V5a2 2 0 0 1 2-2h2\"/><path d=\"M17 3h2a2 2 0 0 1 2 2v2\"/><path d=\"M21 17v2a2 2 0 0 1-2 2h-2\"/><path d=\"M7 21H5a2 2 0 0 1-2-2v-2\"/><path d=\"M7 8h8\"/><path d=\"M7 12h10\"/><path d=\"M7 16h6\"/>",
 "scissors": "<circle cx=\"6\" cy=\"6\" r=\"3\"/><path d=\"M8.12 8.12 12 12\"/><path d=\"M20 4 8.12 15.88\"/><circle cx=\"6\" cy=\"18\" r=\"3\"/><path d=\"M14.8 14.8 20 20\"/>",
 "search": "<circle cx=\"11\" cy=\"11\" r=\"8\"/><path d=\"m21 21-4.3-4.3\"/>",
 "send": "<path d=\"M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z\"/><path d=\"m21.854 2.147-10.94 10.939\"/>",
 "send-horizontal": "<path d=\"M3.714 3.048a.498.498 0 0 0-.683.627l2.843 7.627a2 2 0 0 1 0 1.396l-2.842 7.627a.498.498 0 0 0 .682.627l18-8.5a.5.5 0 0 0 0-.904z\"/><path d=\"M6 12h16\"/>",
 "settings": "<path d=\"M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z\"/><circle cx=\"12\" cy=\"12\" r=\"3\"/>",
 "settings-2": "<path d=\"M20 7h-9\"/><path d=\"M14 17H5\"/><circle cx=\"17\" cy=\"17\" r=\"3\"/><circle cx=\"7\" cy=\"7\" r=\"3\"/>",
 "shapes": "<path d=\"M8.3 10a.7.7 0 0 1-.626-1.079L11.4 3a.7.7 0 0 1 1.198-.043L16.3 8.9a.7.7 0 0 1-.572 1.1Z\"/><rect x=\"3\" y=\"14\" width=\"7\" height=\"7\" rx=\"1\"/><circle cx=\"17.5\" cy=\"17.5\" r=\"3.5\"/>",
 "share": "<path d=\"M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8\"/><polyline points=\"16 6 12 2 8 6\"/><line x1=\"12\" x2=\"12\" y1=\"2\" y2=\"15\"/>",
 "share-2": "<circle cx=\"18\" cy=\"5\" r=\"3\"/><circle cx=\"6\" cy=\"12\" r=\"3\"/><circle cx=\"18\" cy=\"19\" r=\"3\"/><line x1=\"8.59\" x2=\"15.42\" y1=\"13.51\" y2=\"17.49\"/><line x1=\"15.41\" x2=\"8.59\" y1=\"6.51\" y2=\"10.49\"/>",
 "shield": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/>",
 "shield-check": "<path d=\"M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z\"/><path d=\"m9 12 2 2 4-4\"/>",
 "shuffle": "<path d=\"m18 14 4 4-4 4\"/><path d=\"m18 2 4 4-4 4\"/><path d=\"M2 18h1.973a4 4 0 0 0 3.3-1.7l5.454-8.6a4 4 0 0 1 3.3-1.7H22\"/><path d=\"M2 6h1.972a4 4 0 0 1 3.6 2.2\"/><path d=\"M22 18h-6.041a4 4 0 0 1-3.3-1.8l-.359-.45\"/>",
 "sigma": "<path d=\"M18 7V5a1 1 0 0 0-1-1H6.5a.5.5 0 0 0-.4.8l4.5 6a2 2 0 0 1 0 2.4l-4.5 6a.5.5 0 0 0 .4.8H17a1 1 0 0 0 1-1v-2\"/>",
 "sliders-horizontal": "<line x1=\"21\" x2=\"14\" y1=\"4\" y2=\"4\"/><line x1=\"10\" x2=\"3\" y1=\"4\" y2=\"4\"/><line x1=\"21\" x2=\"12\" y1=\"12\" y2=\"12\"/><line x1=\"8\" x2=\"3\" y1=\"12\" y2=\"12\"/><line x1=\"21\" x2=\"16\" y1=\"20\" y2=\"20\"/><line x1=\"12\" x2=\"3\" y1=\"20\" y2=\"20\"/><line x1=\"14\" x2=\"14\" y1=\"2\" y2=\"6\"/><line x1=\"8\" x2=\"8\" y1=\"10\" y2=\"14\"/><line x1=\"16\" x2=\"16\" y1=\"18\" y2=\"22\"/>",
 "sparkles": "<path d=\"M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z\"/><path d=\"M20 3v4\"/><path d=\"M22 5h-4\"/><path d=\"M4 17v2\"/><path d=\"M5 18H3\"/>",
 "split": "<path d=\"M16 3h5v5\"/><path d=\"M8 3H3v5\"/><path d=\"M12 22v-8.3a4 4 0 0 0-1.172-2.872L3 3\"/><path d=\"m15 9 6-6\"/>",
 "square": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/>",
 "square-arrow-out-up-right": "<path d=\"M21 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h6\"/><path d=\"m21 3-9 9\"/><path d=\"M15 3h6v6\"/>",
 "square-check": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"m9 12 2 2 4-4\"/>",
 "square-dashed-mouse-pointer": "<path d=\"M12.034 12.681a.498.498 0 0 1 .647-.647l9 3.5a.5.5 0 0 1-.033.943l-3.444 1.068a1 1 0 0 0-.66.66l-1.067 3.443a.5.5 0 0 1-.943.033z\"/><path d=\"M5 3a2 2 0 0 0-2 2\"/><path d=\"M19 3a2 2 0 0 1 2 2\"/><path d=\"M5 21a2 2 0 0 1-2-2\"/><path d=\"M9 3h1\"/><path d=\"M9 21h2\"/><path d=\"M14 3h1\"/><path d=\"M3 9v1\"/><path d=\"M21 9v2\"/><path d=\"M3 14v1\"/>",
 "square-pen": "<path d=\"M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7\"/><path d=\"M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z\"/>",
 "square-plus": "<rect width=\"18\" height=\"18\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M8 12h8\"/><path d=\"M12 8v8\"/>",
 "star": "<path d=\"M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z\"/>",
 "sticky-note": "<path d=\"M16 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8Z\"/><path d=\"M15 3v4a2 2 0 0 0 2 2h4\"/>",
 "table-2": "<path d=\"M9 3H5a2 2 0 0 0-2 2v4m6-6h10a2 2 0 0 1 2 2v4M9 3v18m0 0h10a2 2 0 0 0 2-2V9M9 21H5a2 2 0 0 1-2-2V9m0 0h18\"/>",
 "telescope": "<path d=\"m10.065 12.493-6.18 1.318a.934.934 0 0 1-1.108-.702l-.537-2.15a1.07 1.07 0 0 1 .691-1.265l13.504-4.44\"/><path d=\"m13.56 11.747 4.332-.924\"/><path d=\"m16 21-3.105-6.21\"/><path d=\"M16.485 5.94a2 2 0 0 1 1.455-2.425l1.09-.272a1 1 0 0 1 1.212.727l1.515 6.06a1 1 0 0 1-.727 1.213l-1.09.272a2 2 0 0 1-2.425-1.455z\"/><path d=\"m6.158 8.633 1.114 4.456\"/><path d=\"m8 21 3.105-6.21\"/><circle cx=\"12\" cy=\"13\" r=\"2\"/>",
 "text": "<path d=\"M17 6.1H3\"/><path d=\"M21 12.1H3\"/><path d=\"M15.1 18H3\"/>",
 "text-cursor-input": "<path d=\"M5 4h1a3 3 0 0 1 3 3 3 3 0 0 1 3-3h1\"/><path d=\"M13 20h-1a3 3 0 0 1-3-3 3 3 0 0 1-3 3H5\"/><path d=\"M5 16H4a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h1\"/><path d=\"M13 8h7a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-7\"/><path d=\"M9 7v10\"/>",
 "text-select": "<path d=\"M5 3a2 2 0 0 0-2 2\"/><path d=\"M19 3a2 2 0 0 1 2 2\"/><path d=\"M21 19a2 2 0 0 1-2 2\"/><path d=\"M5 21a2 2 0 0 1-2-2\"/><path d=\"M9 3h1\"/><path d=\"M9 21h1\"/><path d=\"M14 3h1\"/><path d=\"M14 21h1\"/><path d=\"M3 9v1\"/><path d=\"M21 9v1\"/><path d=\"M3 14v1\"/><path d=\"M21 14v1\"/><line x1=\"7\" x2=\"15\" y1=\"8\" y2=\"8\"/><line x1=\"7\" x2=\"17\" y1=\"12\" y2=\"12\"/><line x1=\"7\" x2=\"13\" y1=\"16\" y2=\"16\"/>",
 "timer": "<line x1=\"10\" x2=\"14\" y1=\"2\" y2=\"2\"/><line x1=\"12\" x2=\"15\" y1=\"14\" y2=\"11\"/><circle cx=\"12\" cy=\"14\" r=\"8\"/>",
 "toggle-left": "<rect width=\"20\" height=\"12\" x=\"2\" y=\"6\" rx=\"6\" ry=\"6\"/><circle cx=\"8\" cy=\"12\" r=\"2\"/>",
 "toggle-right": "<rect width=\"20\" height=\"12\" x=\"2\" y=\"6\" rx=\"6\" ry=\"6\"/><circle cx=\"16\" cy=\"12\" r=\"2\"/>",
 "trash-2": "<path d=\"M3 6h18\"/><path d=\"M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6\"/><path d=\"M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2\"/><line x1=\"10\" x2=\"10\" y1=\"11\" y2=\"17\"/><line x1=\"14\" x2=\"14\" y1=\"11\" y2=\"17\"/>",
 "triangle-alert": "<path d=\"m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3\"/><path d=\"M12 9v4\"/><path d=\"M12 17h.01\"/>",
 "type": "<polyline points=\"4 7 4 4 20 4 20 7\"/><line x1=\"9\" x2=\"15\" y1=\"20\" y2=\"20\"/><line x1=\"12\" x2=\"12\" y1=\"4\" y2=\"20\"/>",
 "undo-2": "<path d=\"M9 14 4 9l5-5\"/><path d=\"M4 9h10.5a5.5 5.5 0 0 1 5.5 5.5a5.5 5.5 0 0 1-5.5 5.5H11\"/>",
 "unlink": "<path d=\"m18.84 12.25 1.72-1.71h-.02a5.004 5.004 0 0 0-.12-7.07 5.006 5.006 0 0 0-6.95 0l-1.72 1.71\"/><path d=\"m5.17 11.75-1.71 1.71a5.004 5.004 0 0 0 .12 7.07 5.006 5.006 0 0 0 6.95 0l1.71-1.71\"/><line x1=\"8\" x2=\"8\" y1=\"2\" y2=\"5\"/><line x1=\"2\" x2=\"5\" y1=\"8\" y2=\"8\"/><line x1=\"16\" x2=\"16\" y1=\"19\" y2=\"22\"/><line x1=\"19\" x2=\"22\" y1=\"16\" y2=\"16\"/>",
 "unlink-2": "<path d=\"M15 7h2a5 5 0 0 1 0 10h-2m-6 0H7A5 5 0 0 1 7 7h2\"/>",
 "upload": "<path d=\"M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4\"/><polyline points=\"17 8 12 3 7 8\"/><line x1=\"12\" x2=\"12\" y1=\"3\" y2=\"15\"/>",
 "user": "<path d=\"M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2\"/><circle cx=\"12\" cy=\"7\" r=\"4\"/>",
 "user-round": "<circle cx=\"12\" cy=\"8\" r=\"5\"/><path d=\"M20 21a8 8 0 0 0-16 0\"/>",
 "users": "<path d=\"M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2\"/><circle cx=\"9\" cy=\"7\" r=\"4\"/><path d=\"M22 21v-2a4 4 0 0 0-3-3.87\"/><path d=\"M16 3.13a4 4 0 0 1 0 7.75\"/>",
 "variable": "<path d=\"M8 21s-4-3-4-9 4-9 4-9\"/><path d=\"M16 3s4 3 4 9-4 9-4 9\"/><line x1=\"15\" x2=\"9\" y1=\"9\" y2=\"15\"/><line x1=\"9\" x2=\"15\" y1=\"9\" y2=\"15\"/>",
 "wand-sparkles": "<path d=\"m21.64 3.64-1.28-1.28a1.21 1.21 0 0 0-1.72 0L2.36 18.64a1.21 1.21 0 0 0 0 1.72l1.28 1.28a1.2 1.2 0 0 0 1.72 0L21.64 5.36a1.2 1.2 0 0 0 0-1.72\"/><path d=\"m14 7 3 3\"/><path d=\"M5 6v4\"/><path d=\"M19 14v4\"/><path d=\"M10 2v2\"/><path d=\"M7 8H3\"/><path d=\"M21 16h-4\"/><path d=\"M11 3H9\"/>",
 "waypoints": "<circle cx=\"12\" cy=\"4.5\" r=\"2.5\"/><path d=\"m10.2 6.3-3.9 3.9\"/><circle cx=\"4.5\" cy=\"12\" r=\"2.5\"/><path d=\"M7 12h10\"/><circle cx=\"19.5\" cy=\"12\" r=\"2.5\"/><path d=\"m13.8 17.7 3.9-3.9\"/><circle cx=\"12\" cy=\"19.5\" r=\"2.5\"/>",
 "whole-word": "<circle cx=\"7\" cy=\"12\" r=\"3\"/><path d=\"M10 9v6\"/><circle cx=\"17\" cy=\"12\" r=\"3\"/><path d=\"M14 7v8\"/><path d=\"M22 17v1c0 .5-.5 1-1 1H3c-.5 0-1-.5-1-1v-1\"/>",
 "workflow": "<rect width=\"8\" height=\"8\" x=\"3\" y=\"3\" rx=\"2\"/><path d=\"M7 11v4a2 2 0 0 0 2 2h4\"/><rect width=\"8\" height=\"8\" x=\"13\" y=\"13\" rx=\"2\"/>",
 "wrap-text": "<line x1=\"3\" x2=\"21\" y1=\"6\" y2=\"6\"/><path d=\"M3 12h15a3 3 0 1 1 0 6h-4\"/><polyline points=\"16 16 14 18 16 20\"/><line x1=\"3\" x2=\"10\" y1=\"18\" y2=\"18\"/>",
 "x": "<path d=\"M18 6 6 18\"/><path d=\"m6 6 12 12\"/>",
 "zoom-in": "<circle cx=\"11\" cy=\"11\" r=\"8\"/><line x1=\"21\" x2=\"16.65\" y1=\"21\" y2=\"16.65\"/><line x1=\"11\" x2=\"11\" y1=\"8\" y2=\"14\"/><line x1=\"8\" x2=\"14\" y1=\"11\" y2=\"11\"/>",
 "zoom-out": "<circle cx=\"11\" cy=\"11\" r=\"8\"/><line x1=\"21\" x2=\"16.65\" y1=\"21\" y2=\"16.65\"/><line x1=\"8\" x2=\"14\" y1=\"11\" y2=\"11\"/>"
}
;
const CSS="*{box-sizing:border-box} [hidden]{display:none!important}\n:host{display:block;width:100%;height:100%;color-scheme:light dark;container-type:inline-size}\n#world{--bg:light-dark(#f4f6f9,#101216);--dot:light-dark(#cdd3df,#292c35);--surface:light-dark(#fff,#1c1f25);--float:light-dark(#fff,#22252c);--t:light-dark(#191e2a,#f2f4f7);--weak:light-dark(#657081,#acb3c1);--rule:light-dark(#172c531c,#dfe7ff20);--soft:light-dark(#2336570b,#d0daff0f);--ink:light-dark(#fff,#17181c);--blue:light-dark(#2864c4,#8fbcff);--iris:light-dark(#6953c2,#b7a4ff);--peach:light-dark(#af561b,#f8af80);--jade:light-dark(#08775a,#75dabc);--gold:light-dark(#896015,#f0cb72);--shade:0 6px 24px #070e1e0b,0 2px 4px #070e1e08;--shadow:0 12px 50px #050c221a,0 3px 9px #050c2210;position:relative;isolation:isolate;color:var(--t);background:var(--bg);font:14px/1.5 Inter,\"Segoe UI\",\"PingFang SC\",\"Microsoft YaHei\",sans-serif;overflow:hidden;width:100%;height:100%;user-select:none;overscroll-behavior:none;color-scheme:inherit;text-align:left}\n#world *{box-sizing:border-box} button,textarea,input,select{font:inherit;color:inherit;background:none;border:none;outline:none;margin:0;max-width:100%}button{display:inline-flex;align-items:center;justify-content:center;border-radius:9px;padding:7px 10px;gap:7px;cursor:pointer;font-weight:500;transition:background .16s,color .16s}button:hover,button.on{background:var(--soft)}button:active{scale:.98}button:disabled{opacity:.35;cursor:default}button:focus-visible,.cell:focus-visible{outline:2px solid var(--blue);outline-offset:2px}.ico{width:33px;height:33px;padding:0;flex:none}svg{flex:none;display:block;pointer-events:none}h1,h2,h3,p{padding:0;margin:0}i{height:16px;border-left:1px solid var(--rule);margin:0 7px}small{font-size:12px;color:var(--weak)}strong,b{font-weight:600}\n#bed,#viewport,#thread,#__none{position:absolute;inset:0;width:100%;height:100%}\n#bed{background-image:radial-gradient(circle,var(--dot) 1px,transparent 1.25px);mask-image:linear-gradient(transparent,#000 14%,#000 82%,transparent)}#viewport{outline:none;overflow:hidden;touch-action:none}#viewport[data-tool=pan]{cursor:grab}#viewport[data-tool=knife]{cursor:crosshair}\nheader,.tray,.crumb,.tools,#selection,#selection>div,.row,#commands,.meta,.meta span,footer{display:flex;align-items:center}header{position:absolute;top:19px;left:24px;right:24px;justify-content:space-between;pointer-events:none}header>*{pointer-events:auto}.crumb{gap:6px;min-width:0}.crumb b{font-size:19px;letter-spacing:-.9px}.brand{color:var(--t)}#title{font-weight:550;font-size:15px;padding:6px;overflow:hidden;text-align:left;white-space:nowrap}#title small{background:var(--soft);border:1px solid var(--rule);border-radius:6px;padding:1px 6px;font-size:11px}.tools{gap:4px;color:var(--weak);flex-shrink:0}.tools,.crumb{background:color-mix(in srgb,var(--bg) 90%,transparent);border-radius:12px;backdrop-filter:blur(10px)}\n#space{position:absolute;top:0;left:0;transform-origin:0 0}#net,#cells{position:absolute;inset:0;overflow:visible}\n.jade{--tone:var(--jade)}.iris{--tone:var(--iris)}.peach{--tone:var(--peach)}.blue{--tone:var(--blue)}.gold{--tone:var(--gold)}\n.cell{--a:color-mix(in srgb,var(--tone) 23%,var(--rule));position:absolute;top:0;left:0;width:308px;padding:19px 22px 22px;border-radius:25px;border:1px solid var(--a);background:linear-gradient(135deg,color-mix(in srgb,var(--tone) 6%,var(--surface)),var(--surface) 58%);box-shadow:var(--shade);cursor:grab;transition:box-shadow .25s,border-color .22s;isolation:isolate}\n.cell.selected{z-index:2;box-shadow:0 0 0 4px color-mix(in srgb,var(--tone) 12%,transparent),0 12px 34px color-mix(in srgb,var(--tone) 8%,transparent);border-color:var(--tone)}\n.cell.selected:before,.cell.selected:after{content:\"\";position:absolute;inset:-15px -13px;border:1px solid color-mix(in srgb,var(--tone) 30%,transparent);border-radius:13% 24% 14% 16% / 24% 20% 20% 30%;pointer-events:none;z-index:-1;animation:breath 9s ease-in-out infinite alternate}\n.cell.selected:after{inset:-10px -18px;opacity:.56;animation-direction:alternate-reverse;animation-duration:7s}\n@keyframes breath{0%{border-radius:22% 12% 20% 13% / 15% 26% 17% 26%;rotate:-1deg}100%{border-radius:10% 24% 14% 25% / 25% 17% 25% 15%;rotate:1deg}}\n.cell:hover{border-color:var(--tone);z-index:3}.meta{gap:10px;font-size:12px;line-height:20px;color:var(--weak);height:20px}.meta span{gap:5px;color:var(--tone);font-weight:600}.meta time{font-variant-numeric:tabular-nums;font-size:12px}.meta .more{margin-left:auto;margin-right:-9px;opacity:0}.cell:is(:focus-within,:hover) .more,.cell.selected .more{opacity:1}\n.cell h2{font-size:19px;line-height:1.46;letter-spacing:-.45px;margin:13px 0 10px;font-weight:650;overflow-wrap:anywhere}.content{max-height:294px;overflow:auto;scrollbar-width:thin;scrollbar-color:var(--rule) transparent;padding:4px 6px;margin:-4px -6px}\n.part{user-select:text;font-size:15px;line-height:1.8;cursor:text;overflow-wrap:anywhere;white-space:pre-wrap;color:color-mix(in srgb,var(--t) 87%,var(--weak));border-radius:6px}.part:hover,.part.chosen{background:color-mix(in srgb,var(--tone) 11%,transparent);box-shadow:0 0 0 4px color-mix(in srgb,var(--tone) 11%,transparent)}.part.chosen{outline:1.5px solid var(--tone);outline-offset:3px}.part+.part{margin-top:12px}.part.quote{color:var(--tone);border-left:2px solid var(--tone);padding-left:11px;font-size:14px;border-radius:0}.formula{font:italic 17px/1.75 Cambria,serif;text-align:center;background:var(--soft);padding:5px}.part.heading{font-weight:600;font-size:16px}.todo{display:flex;align-items:start}.todo .ico{height:26px}.done{text-decoration:line-through;opacity:.6}.part.rays,.part.bars{color:var(--weak);font-size:12px;text-align:center;letter-spacing:1px}.bars{display:flex;gap:3px;height:12px;margin-bottom:5px}.bars b{border-radius:4px}\n.port{position:absolute;top:50%;transform:translateY(-50%);border:2px solid var(--tone);background:var(--surface);border-radius:50%;width:11px;height:11px;padding:0;opacity:0;transition:scale .13s,opacity .12s;transform-origin:50% 0}.port:before{content:\"\";position:absolute;inset:-10px}.port.in{left:-6px}.port.out{right:-6px}.cell:is(:hover,:focus-within,.selected) .port,.drawing .port{opacity:1}.port:hover{scale:1.45;background:var(--tone)}.stamp{margin-top:12px;color:var(--tone);background:var(--soft)}\n.link{color:var(--tone);opacity:.68;pointer-events:all;cursor:pointer}.link.active,.link:hover{opacity:1}.link circle{fill:var(--surface);stroke:currentColor;stroke-width:1.6}.link path{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.link .hit{stroke:transparent;stroke-width:25;pointer-events:stroke}.link .arrow{stroke-width:2.6}.link:hover .track,.link.hot .track{stroke-width:4}.link.cut .track{stroke-dasharray:5 7}.link.cut{color:var(--weak);opacity:.65}.link.hot{color:var(--peach);opacity:1}\n#thread line{stroke:var(--blue);stroke-width:2;stroke-dasharray:5 4}#box{position:absolute;pointer-events:none;border-radius:7px;background:color-mix(in srgb,var(--blue) 10%,transparent);border:1px solid var(--blue)}\n.group{position:absolute;border-radius:38px 46px 52px 44px;border:1px solid color-mix(in srgb,var(--blue) 32%,transparent);background:color-mix(in srgb,var(--blue) 5%,transparent);color:var(--blue);display:flex;align-items:start;cursor:grab;gap:3px;padding:13px 21px;pointer-events:none}.group button{pointer-events:auto}.group.folded{display:block;padding:14px 19px 22px;width:303px;pointer-events:auto;border-radius:20px;box-shadow:0 7px 0 -2px var(--float),0 8px 0 -2px var(--rule);background:var(--float);color:var(--t)}.group p{padding:0 9px;line-height:1.8;overflow-wrap:anywhere;color:var(--weak)}.group.selected{border-color:var(--blue)}.far .content{visibility:hidden}.far .cell h2{font-size:23px}.far .cell{max-height:174px}.far .meta{font-size:16px}\n#empty{position:absolute;width:440px;left:-66px;text-align:center;top:10px}#empty .brand{margin:0 auto 12px;width:46px;height:46px;color:var(--blue)}#empty h2{font-size:24px}#empty p{margin:9px auto 20px;color:var(--weak)}#empty button{background:var(--surface);box-shadow:var(--shade)}\n.tray{position:absolute;bottom:23px;padding:4px;background:var(--surface);border:1px solid var(--rule);box-shadow:var(--shade);border-radius:15px;color:var(--weak);gap:1px}#tools{left:23px}#camera{right:23px}#zoom{font-variant-numeric:tabular-nums;width:46px;font-size:12px}.on{color:var(--blue)!important;background:color-mix(in srgb,var(--blue) 13%,transparent)!important}\n#composer{position:absolute;bottom:22px;left:50%;transform:translateX(-50%);width:min(650px,100% - 430px);min-width:min(400px,100% - 18px);border-radius:25px;background:var(--surface);border:1px solid var(--rule);box-shadow:var(--shadow);transition:border-color .18s}\n#composer:focus-within{border-color:color-mix(in srgb,var(--blue) 50%,var(--rule))}\n#selection{border-bottom:1px solid var(--rule);background:var(--soft);border-radius:24px 24px 0 0;padding:5px 12px 5px 18px;justify-content:space-between;font-size:13px;color:var(--weak);gap:8px;min-height:44px}\n#selection>div{gap:6px;min-width:0}#selection strong{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;color:var(--t)}#selection button{font-size:12px;gap:4px;padding:5px 7px;flex:none}\n#input{display:block;font-size:16px;resize:none;padding:14px 20px 7px;width:100%;field-sizing:content;max-height:105px;min-height:47px;line-height:1.55}\n#input::placeholder{color:var(--weak);opacity:.9}.row{padding:4px 13px 12px;gap:6px;justify-content:space-between}.row button{color:var(--weak);font-size:13px}.row .with{color:var(--blue)}.row .mode{padding-right:5px}#commands>svg{margin-left:-3px;color:var(--weak)}#go{width:36px;height:36px;padding:0;border-radius:50%;background:var(--t);color:var(--ink);flex:none}#go:hover{opacity:.85}\n@media(prefers-reduced-motion:no-preference){#flow:not([hidden]),#pop:not([hidden]),.group{animation:open .22s ease-out}@keyframes open{from{opacity:0;translate:0 5px}}}\n@media(prefers-reduced-motion:reduce){#world *{animation:none!important;transition:none!important}}\n@container(max-width:855px){#composer{bottom:9px;width:min(630px,100% - 18px)}header{left:10px;right:10px;top:10px}.crumb b,.crumb i{display:none}.tools{gap:0}.tray{bottom:auto;top:58px;scale:.88}#tools{left:2px;transform-origin:0 0}#camera{right:2px;transform-origin:100% 0}#bed{mask-image:none}}\n@container(max-width:540px){#title{max-width:38vw;font-size:13px;white-space:normal;line-height:1.3}#title small,#selection>div:nth-child(2) svg,.tools [data-cmd=redo]{display:none}#selection button{padding:5px}.row button{padding:6px}.tray{scale:.8}#selection>div:nth-child(2){gap:2px}.row .mode{font-size:12px}#bubble{top:108px;width:max-content}}\n\n\n#guide{position:absolute;top:19px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:8px;white-space:nowrap;font-size:13px;color:var(--weak);background:var(--surface);border:1px solid var(--rule);box-shadow:var(--shade);border-radius:20px;padding:0 6px 0 14px}#guide .ico{width:26px}#guide svg{width:15px}#world:has(#bubble.show) #guide{opacity:0;pointer-events:none}\n.bud{position:absolute;top:-34px;left:-34px;width:68px;height:68px;pointer-events:none;border-radius:48% 52% 43% 57%;background:radial-gradient(ellipse at 55% 46%,var(--tone),transparent 72%);border:1px solid var(--tone);z-index:4}\n@container(max-width:920px){#guide{top:auto;bottom:174px;font-size:12px;box-shadow:none}#world:has(#selection[hidden]) #guide{bottom:129px}}\n@container(max-width:640px){#guide{top:106px;bottom:auto!important}}\n#world:has(#flow:not([hidden])) #guide{display:none}\n#world:has(#viewport[data-tool=knife]) .cell{pointer-events:none}\n.cell .part.todo .ico{height:25px}\n#viewport[data-tool=pan] .part{cursor:grab;user-select:none}\n#viewport[data-tool=knife] .part{cursor:crosshair;user-select:none}\n#world:has(#viewport.drawing) .cell:before,#world:has(#viewport.drawing) .cell:after{animation-play-state:paused}\n#world.far .cell{overflow:hidden}.far .content,.far .stamp{display:none}\n.entry .ico{width:29px}\n\n\n/* One composer, including context review, tools and workspace settings. */\n#composer{width:min(678px,100% - 386px);background:color-mix(in srgb,var(--surface) 96%,transparent);backdrop-filter:blur(20px);z-index:6}\n#flow,#pop{white-space:normal;font-size:14px;overflow-wrap:anywhere;line-height:1.65;user-select:text}\n#flow:not([hidden])~#selection,#flow:not([hidden])~#ask,#pop:not([hidden])~#selection{display:none}\n#flow{padding:12px 19px 14px}\n.head,.flex,footer,#pop{display:flex;align-items:center;gap:6px;flex-wrap:wrap}.head{margin:0 0 6px}.head h2,.flex b{flex:1;font-size:15px;font-weight:600}\n#flow .body{max-height:min(32vh,300px);overflow:auto;scrollbar-width:thin;overscroll-behavior:contain;padding-right:4px}\n#flow p,#flow label,#flow summary{color:var(--weak);white-space:pre-wrap;line-height:1.7}#flow summary{cursor:pointer;color:var(--blue);padding-block:5px}#flow p+p{margin-top:9px}\n#flow textarea,#flow input,#flow select{display:block;field-sizing:content;background:none;resize:none;overflow:auto;color:var(--t);padding:7px 2px;width:100%;line-height:1.6;font:inherit}#flow select{width:auto;max-width:100%}\n#flow textarea{min-height:72px;max-height:172px}#flow textarea:focus,#flow input:focus{box-shadow:0 1px var(--rule)}\n#flow .pad{margin:12px 0;padding:0 0 0 12px;border-left:2px solid var(--rule)}\nfooter{margin-top:8px;justify-content:flex-end}footer .primary{background:var(--t);color:var(--ink);border-radius:20px;padding-inline:18px}\n#pop{padding:9px 14px 7px;gap:1px;max-height:30vh;overflow:auto}#pop button{color:var(--weak);font-size:13px;gap:6px;padding-inline:9px}#pop button:hover{color:var(--t)}#pop .danger{color:var(--peach)}#pop button:last-child{margin-left:auto}#flow .linkText{color:var(--blue)}\n#bubble{display:none}#bubble.show{display:flex;align-items:center;gap:9px;color:var(--weak);padding:10px 17px 2px;font-size:13px;max-height:72px;overflow:auto}#bubble button{padding:0;color:var(--blue)}\n#guide{display:none}\n#world{--bg:light-dark(#f9fafb,#111214);--surface:light-dark(#fff,#1e1f22);--t:light-dark(#1d2025,#f1f2f5);--weak:light-dark(#606572,#a8abb3);--dot:light-dark(#c3c5d044,#4144513b)}\n#bed{opacity:.6}#world .tray{background:transparent;box-shadow:none;border:none}\n#world .cell{border:none;background:none;box-shadow:none;border-radius:34px;padding:22px 24px;transition:background .25s}\n#world .cell:hover{background:var(--soft)}\n#world .cell.selected{background:radial-gradient(ellipse at 40% 50%,color-mix(in srgb,var(--tone) 9%,transparent),transparent 82%)}\n#world .cell.selected:before{inset:0;border-color:color-mix(in srgb,var(--tone) 39%,transparent);border-radius:26px 44px 30px 40px;animation-duration:14s}\n#world .cell.selected:after{inset:-5px;opacity:.35;animation-duration:12s}\n.cell .direct{display:block;cursor:text;user-select:text;outline:none;box-shadow:0 1px var(--tone);white-space:pre-wrap;caret-color:var(--tone)}\n#world .part:has(.direct){box-shadow:none;background:none;outline:none}\n.cell:has(.direct):before,.cell:has(.direct):after{animation-play-state:paused}\n#world .link .track{stroke-width:1.35}#world .link .hit{pointer-events:stroke}\n#world .link:hover .track{stroke-width:3}#world .link:not(:hover):not(.hot) circle{opacity:.4;r:2.8px}\n.cell .meta{font-size:12px}.meta time{opacity:0}.cell:hover .meta time{opacity:1}\n#world .cell .part.quote{border:none;padding-left:0;color:var(--tone)}\n#world .part .attribute{display:block;color:var(--tone);font-size:12px;font-weight:550;letter-spacing:.4px}\n#world .meta .more{opacity:0}.cell:hover .meta .more,#world .cell:focus-within .meta .more{opacity:1}\n#selection{background:transparent;border:none;padding:7px 14px 0 19px;min-height:35px}#selection strong{font-size:13px;color:var(--weak)}#input{padding-top:9px}\n#selection:empty{display:none}.row{padding-bottom:10px}#tools,#camera{bottom:20px}\n#world .group:not(.folded){border:0;background:color-mix(in srgb,var(--blue) 5%,transparent);border-radius:50px 82px 64px 60px}\n#world .group.folded{background:var(--surface)}\n@container(max-width:920px){#composer{width:min(650px,100% - 22px)}#tools,#camera{bottom:auto;top:53px}}\n\n\n#world.opening .cell{width:min(470px,86vw);background:none;padding:6px 10px;text-align:left}\n#world.opening .cell.selected:before,#world.opening .cell.selected:after,#world.opening .meta,#world.opening .port,#world.opening .rays span,#world.opening #tools,#world.opening #camera{display:none}\n#world.opening .cell h2{font-size:clamp(25px,3vw,34px);font-weight:600;letter-spacing:-.85px;margin:0 0 14px}\n#world.opening .cell .part{font-size:16px;line-height:1.9;color:var(--weak)}\n#world.opening #bed{opacity:.45}\n.horizon{width:100%;height:auto;max-height:146px}\n#world.opening .cell .content{max-height:none;overflow:visible}\n#world.opening .emerge{display:flex;gap:10px;color:var(--blue);padding-left:0;font-weight:500;margin-top:6px;font-size:15px}\n.emerge:after{content:'→';transition:translate .18s}.emerge:hover:after{translate:6px 0}\n#world .link text{fill:var(--weak);font:12px \"Microsoft YaHei\",sans-serif;stroke:var(--bg);stroke-width:5px;paint-order:stroke}\n#world .loading{opacity:.5}#world.loading :is(#viewport,#composer,.tray,.crumb){visibility:hidden}\n#world.loading:after{content:'正在打开工作区…';position:absolute;left:50%;top:48%;transform:translateX(-50%);color:var(--weak)}\n#world.opening #input{padding-top:17px}\n#world #guide:not([hidden]){top:20px;bottom:auto;border:none;background:transparent;box-shadow:none}\n@container(max-width:880px){#world #guide:not([hidden]){top:82px;bottom:auto}#world.opening .cell{width:min(390px,86vw)}}\n@media(prefers-reduced-motion:no-preference){.horizon g{animation:scatter 6s ease-in-out alternate infinite;transform-origin:138px 66px}.horizon g+g{animation-direction:alternate-reverse}@keyframes scatter{from{scale:1 .94;opacity:.78}to{scale:1 1.04;opacity:1}}}\n\n\n#world.blank #empty{width:min(480px,86vw);left:154px;translate:-50% 0}\n#empty button{box-shadow:none;color:var(--blue);background:transparent}\n#empty button:hover{background:var(--soft)}\n#world.blank :is(#tools,#camera){display:none}\n#world.blank #input{padding-top:16px}\n#flow input[type=checkbox]{display:inline-block;vertical-align:middle;width:auto}\n#world .cell .todo .attribute{flex-shrink:0}\n#world .cell .part.todo{align-items:baseline;flex-wrap:wrap;row-gap:3px}\n#world .cell .part.todo .attribute{flex-basis:100%}\n#world .cell .part.todo span{flex:1;min-width:0}\n#world.blank #empty p{line-height:1.7}\n\n\n.seed-mark{width:192px;max-width:65%;margin:0 auto 12px;overflow:visible}\n#world.blank #empty{top:-34px}\n#world.blank #empty h2{font-size:clamp(25px,3.1cqw,32px);letter-spacing:-.6px}\n#world.blank #empty p{font-size:15px;margin:10px 0 16px}\n@media (prefers-reduced-motion:no-preference){\n .seed-mark g{transform-origin:108px 44px;animation:seed-sway 4s ease-in-out infinite alternate}\n @keyframes seed-sway{from{transform:scaleY(.74) rotate(1deg)}to{transform:scaleY(1.12) rotate(-2deg)}}\n}\n@container(max-height:560px){#world.blank #empty{top:12px}.seed-mark{display:none}}\n";
// Selection determines what may leave the canvas. Layout and grouping never do.
const Logic=(()=>{
  function resolve(g,sel,ancestors=false){
    const nodes=new Map(g.nodes.map(n=>[n.id,n]));
    const incoming=new Map(), requested=new Map(), pending=[];
    if(ancestors)for(const edge of g.edges){
      if(edge.cut)continue;
      if(!incoming.has(edge.to))incoming.set(edge.to,[]);
      incoming.get(edge.to).push(edge)
    }
    function include(id,parts,text,direct,shallow=false){
      const n=nodes.get(id);
      if(!n||!n.parts.length)return;
      let item=requested.get(id);
      // An explicit component selection must not expand via another selected child.
      if(!direct&&item?.direct)return;
      if(item?.whole){if(ancestors&&!shallow&&!parts?.length&&!text&&!item.expanded){pending.push(id);item.expanded=true}return;}
      const subset=parts?.length?n.parts.filter(p=>parts.includes(p.id)):n.parts;
      if(!subset.length)return;
      if(!item){
        item={direct,whole:false,blocks:new Set(),quotes:new Map()};
        requested.set(id,item)
      }
      if(typeof text==='string'){
        if(!text.trim())return;
        // Excerpts are snapshots, even if the source has since been edited.
        const part=subset.find(p=>p.text.includes(text))||subset[0];
        if(!item.quotes.has(part.id))item.quotes.set(part.id,new Set());
        item.quotes.get(part.id).add(text)
      }else if(parts?.length){
        for(const p of subset)item.blocks.add(p.id)
      }else{
        item.whole=true;
        if(ancestors&&!shallow){pending.push(id);item.expanded=true}
      }
    }
    for(const s of sel)include(s.id,s.part!=null?[s.part]:null,s.text,true);
    // Only a first, unrestricted visit can enqueue a node, even in a cycle.
    while(pending.length){
      const id=pending.pop();
      for(const e of incoming.get(id)||[])include(e.from,e.parts,e.excerpt||undefined,false,!!e.shallow)
    }
    const rows=[];
    for(const n of g.nodes){
      const item=requested.get(n.id);
      if(!item)continue;
      const parts=[];
      for(const p of n.parts){
        const full=item.whole||item.blocks.has(p.id),quotes=item.quotes.get(p.id);
        if(full||quotes?.size)parts.push({id:p.id,text:full?p.text:[...quotes].join('\n'),type:p.type,...(full&&p.label?{label:p.label}:{}),...(full&&p.type==='todo'?{done:!!p.done}:{})})
      }
      if(parts.length)rows.push({id:n.id,title:n.title,rev:n.rev,parts,direct:item.direct,whole:item.whole})
    }
    return rows
  }

  function line(p){return (p.label?p.label+'　':'')+(p.type==='todo'&&p.done!=null?(p.done?'已完成　':'待办　'):'')+p.text}
  function payload(rows,question){
    if(!rows.length)return question;
    const materials=rows.map((row,i)=>{
      const heading='['+(i+1)+']'+(row.whole&&row.title?' '+row.title:'');
      return [heading,...row.parts.map(line)].join('\n')
    });
    return '以下是我选取的材料，请仅作为参考。\n\n'+materials.join('\n\n')+'\n\n我的问题\n'+question
  }

  function valid(g){
    const object=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
    const str=(x,max)=>typeof x==='string'&&x.length<=max;
    const id=x=>str(x,128)&&/^[a-zA-Z0-9_-]+$/.test(x)&&!['__proto__','constructor','prototype'].includes(x);
    const list=(a,max)=>Array.isArray(a)&&a.length<=max;
    const coords=x=>Number.isFinite(x)&&Math.abs(x)<=1e8;
    const index=new Map(),edges=new Set(),groups=new Set();
    let budget=5000000,blocks=32000,refs=64000;
    const text=(s,max)=>str(s,max)&&(budget-=s.length)>=0;
    if(!object(g)||!list(g.nodes,2000)||!list(g.edges,16000)||!list(g.groups,2000))return false;
    for(const n of g.nodes){
      if(!object(n)||!id(n.id)||index.has(n.id)||!text(n.title,2048)||!str(n.kind,64)||
        !Number.isSafeInteger(n.rev)||n.rev<0||!Number.isFinite(n.time)||n.time<0||
        !coords(n.x)||!coords(n.y)||!list(n.parts,256)||!n.parts.length)return false;
      const ids=new Set();
      for(const p of n.parts){
        if(--blocks<0||!object(p)||!id(p.id)||ids.has(p.id)||!str(p.type,64)||!text(p.text,100000))return false;
        ids.add(p.id)
      }
      index.set(n.id,ids)
    }
    function references(values,available,max){
      if(!list(values,max)||(refs-=values.length)<0)return false;
      return values.every(k=>available.has(k))&&new Set(values).size===values.length
    }
    for(const e of g.edges){
      if(!object(e)||!id(e.id)||edges.has(e.id)||e.from===e.to||!index.has(e.from)||!index.has(e.to)||
         typeof e.cut!=='boolean'||(e.shallow!=null&&typeof e.shallow!=='boolean')||(e.parts!=null&&!references(e.parts,index.get(e.from),256))||
         (e.excerpt!=null&&!text(e.excerpt,100000)))return false;
      edges.add(e.id)
    }
    for(const group of g.groups){
      if(!object(group)||!id(group.id)||groups.has(group.id)||!text(group.title,2048)||
        typeof group.folded!=='boolean'||!references(group.members,index,2000))return false;
      groups.add(group.id)
    }
    return true
  }

  function intersect(x1,y1,x2,y2,points){
    if(!Array.isArray(points)||![x1,y1,x2,y2].every(Number.isFinite))return false;
    const orient=(a,b,c,d,x,y)=>{
      const p=(c-a)*(y-b),q=(d-b)*(x-a);
      return Math.abs(p-q)<=Number.EPSILON*8*(Math.abs(p)+Math.abs(q))?0:Math.sign(p-q)
    };
    const overlap=(a,b,c,d)=>Math.min(a,b)<=Math.max(c,d)&&Math.min(c,d)<=Math.max(a,b);
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      if(![a?.x,a?.y,b?.x,b?.y].every(Number.isFinite))continue;
      if(!overlap(x1,x2,a.x,b.x)||!overlap(y1,y2,a.y,b.y))continue;
      if(orient(x1,y1,x2,y2,a.x,a.y)*orient(x1,y1,x2,y2,b.x,b.y)<=0&&
         orient(a.x,a.y,b.x,b.y,x1,y1)*orient(a.x,a.y,b.x,b.y,x2,y2)<=0)return true
    }
    return false
  }
  return {resolve,payload,valid,intersect,line}
})();

// Model suggestions are plain data, validated before accessing the canvas.
const Intelligence=(()=>{
  const instruction=[
    '开头是用户原问题，随后如有 [1] 至 [n] 的资料，仅作参考。先具体作答，再按内容组织为可读的图。简单问题可以只用一个节点。有独立子问题才分支，有共同结论再汇合。不要复述问题或附赠无关的建议。区分材料、推断和待确认事项，避免虚构出处。',
    '只返回一个 JSON 对象，不要解释或代码围栏。结构示意：',
    '{"nodes":[{"key":"a","title":"小标题","role":"自定语义类型","fields":[{"label":"自定属性名或空串","text":"具体内容","style":"text"}]}],"links":[],"groups":[]}',
    '生成 1 至 12 个节点，key 用不同英文字母。每个包含 1 至 12 个属性，style 只可选 text、quote、todo、heading、formula。标题和属性名简短，内容用纯文本。',
    '按实际推导在 links 中放 {"from":"a","to":"b","label":"关系"}。来源也可以是实有资料编号字符串如 "1"，目标必须是新节点。禁止自连、重边、成环。关系可留空。',
    '有必要时在 groups 中放 {"title":"组名","members":["a","b"]}，只收纳新节点，每个节点至多属于一组。不要写布局、命令、操作或额外字段。'
  ].join('\n');
  const styles=new Set(['text','quote','todo','heading','formula']);
  function check(ok,message){if(!ok)throw new Error(message)}
  function record(value,keys){
    check(value!==null&&typeof value==='object'&&!Array.isArray(value)&&
      Object.keys(value).every(k=>keys.includes(k)),'建议中有不支持的字段或操作')
  }
  function list(value,min,max,label){
    check(Array.isArray(value)&&value.length>=min&&value.length<=max,
      label+'应有 '+min+' 至 '+max+' 项');
    return value
  }
  function string(value,max,label,optional=false){
    if(value===undefined&&optional)return '';
    check(typeof value==='string'&&value.length<=max*2&&[...value].length<=max&&
      (optional||value.trim())&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(value),
      label+'为空、过长或含有不可用字符');
    return value.trim()
  }
  function identifier(value){
    check(typeof value==='string'&&/^[A-Za-z][A-Za-z0-9_-]{0,31}$/.test(value)&&
      value!=='prototype'&&!Object.hasOwn(Object.prototype,value),'节点编号无效');
    return value
  }
  function decode(raw){
    check(typeof raw==='string'&&raw.length>0&&raw.length<=80000,'请让模型返回一张较小的图');
    const text=raw.trim(),fence='\x60\x60\x60';
    const source=text.startsWith(fence)&&text.endsWith(fence)?
      text.slice(3,-3).replace(/^json\b/i,'').trim():text;
    let value;
    try{value=JSON.parse(source)}catch{throw new Error('模型返回的图不完整，请重新生成')}
    // JSON.parse otherwise silently keeps just the last occurrence of each key.
    const stack=[];
    for(const token of source.matchAll(/"(?:[^"\\]|\\.)*"|[{}]/g)){
      if(token[0]==='{')stack.push(new Set());
      else if(token[0]==='}')stack.pop();
      else if(stack.length&&/^\s*:/.test(source.slice(token.index+token[0].length))){
        const key=JSON.parse(token[0]),keys=stack.at(-1);
        check(!keys.has(key),'同一对象含重复字段');
        keys.add(key)
      }
    }
    return value
  }
  function parse(raw,materialCount=0){
    check(Number.isSafeInteger(materialCount)&&materialCount>=0,'资料数量无效');
    const value=decode(raw);
    record(value,['nodes','links','groups']);
    const map=new Map();
    const nodes=list(value.nodes,1,12,'节点').map(n=>{
      record(n,['key','title','role','fields']);
      const key=identifier(n.key);
      check(!map.has(key),'节点编号重复');
      const fields=list(n.fields,1,12,'节点属性').map(field=>{
        record(field,['label','text','style']);
        const style=field.style===undefined?'text':field.style;
        check(styles.has(style),'属性的显示方式不受支持');
        return {label:string(field.label,40,'属性名',true),text:string(field.text,4000,'属性内容'),style}
      });
      const node={key,title:string(n.title,100,'节点标题'),role:string(n.role,32,'节点类型'),fields,level:0};
      map.set(key,node);
      return node
    });
    const indegree=new Map(nodes.map(n=>[n.key,0])),children=new Map(nodes.map(n=>[n.key,[]]));
    const pairs=new Set();
    const links=list(value.links===undefined?[]:value.links,0,96,'连线').map(link=>{
      record(link,['from','to','label']);
      const {from,to}=link;
      check(map.has(to),'连线只能指向新节点');
      check(from!==to,'节点不能连接自己');
      const reference=typeof from==='string'&&/^[1-9][0-9]*$/.test(from)&&Number(from)<=materialCount;
      check(reference||map.has(from),'连线引用了不存在的资料或节点');
      const pair=from+'>'+to;
      check(!pairs.has(pair),'两项之间有重复连线');
      pairs.add(pair);
      if(!reference){
        children.get(from).push(to);
        indegree.set(to,indegree.get(to)+1)
      }
      return {from,to,label:string(link.label,40,'关系',true)}
    });
    // Each level follows the deepest preceding node. Ties preserve model order.
    const queue=nodes.filter(n=>!indegree.get(n.key));
    for(let i=0;i<queue.length;i++){
      const parent=queue[i];
      for(const to of children.get(parent.key)){
        const child=map.get(to);
        child.level=Math.max(child.level,parent.level+1);
        indegree.set(to,indegree.get(to)-1);
        if(!indegree.get(to))queue.push(child)
      }
    }
    check(queue.length===nodes.length,'新节点的连线形成了循环');
    const grouped=new Set();
    const groups=list(value.groups===undefined?[]:value.groups,0,12,'分组').map(group=>{
      record(group,['title','members']);
      const members=list(group.members,1,12,'组内节点').map(k=>{
        check(map.has(k)&&!grouped.has(k),'分组引用了未知或已分组的节点');
        grouped.add(k);
        return k
      });
      return {title:string(group.title,80,'组名'),members}
    });
    return {nodes:nodes.sort((a,b)=>a.level-b.level),links,groups}
  }
  return {instruction,parse}
})();

function startCanvas(root,host){
'use strict'
const $=s=>root.querySelector(s),all=s=>Array.from(root.querySelectorAll(s))
const E=x=>String(x??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&#39;'}[c]))
const uid=()=>crypto.randomUUID?.().replaceAll('-','')||Math.random().toString(36).slice(2)+Date.now().toString(36)
const clone=x=>JSON.parse(JSON.stringify(x)), clip=(x,n=24)=>[...x].length>n?[...x].slice(0,n).join('')+'…':x
const icon=(name,size=17)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]||ICONS.circle}</svg>`
const btn=(act,label,name='',css='',title='')=>`<button type="button" data-cmd="${E(act)}" class="${css}" ${title?'title="'+E(title)+'" aria-label="'+E(title)+'"':''}>${name?icon(name):''}${label}</button>`
const ib=(a,tip,i,c='')=>btn(a,'',i,'ico '+c,tip)
const mark=`<svg class="brand" width="30" height="30" viewBox="0 0 36 36" fill="none"><path d="M19 31C7 31 2 23 6 16L11 8Q16 1 23 5Q27 8 23 14L13 23C6 29 2 14 15 11L26 10C35 10 35 22 27 26L19 31Z" stroke="currentColor" stroke-width="2.7"/><circle cx="13" cy="23" r="3" fill="currentColor"/></svg>`
const kinds={note:['笔记','notebook-pen'],ask:['追问','message-circle'],reply:['回答','sparkles'],clip:['摘录','quote'],draft:['草稿','pen-line'],final:['定稿','check-check']}
const parts={text:'正文',quote:'引用',todo:'待办',formula:'公式',rays:'光线示意',heading:'小标题',bars:'占比图'}
const part=(text,type='text')=>({id:uid(),text,type})
const cell=(title,kind,blocks,x,y,time=Date.now())=>({id:uid(),title,kind,parts:blocks.map(b=>typeof b==='string'?part(b):b),x,y,time,rev:1})
const wire=(from,to,other={})=>({id:uid(),from,to,cut:false,time:Date.now(),...other})
const key=host?.sessionId||'offline'
const day=t=>new Date(t).toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit',hour12:false})
function sample(science=false){
 const g={title:science?'缩放点积注意力':'天空的颜色',example:true,nodes:[],edges:[],groups:[]}
 const tm=i=>new Date(2026,5,8,10,12+i).getTime()
 const a=science?[
  ['注意力是怎么算的？',[part('查询、键和值，分别起什么作用？'),part('Q · K    →    权重    →    V','formula')]],
  ['为什么要缩放？',['当分量独立、均值为 0 且方差为 1 时，点积的方差随维度增大。',part('除以 √dₖ，让分数更稳定。','quote')]],
  ['softmax 做什么？',['把分数转换为一组非负的权重，加起来等于 1。',part('15 30 55','bars')]],
  ['缩放点积注意力',['先缩放点积，用 softmax 得到权重，最后对值向量加权求和。',part('softmax(QKᵀ / √dₖ) V','formula')]]
 ]:[
  ['天空为什么是蓝的？',['太阳光看起来是白色的，穿过大气时发生了什么？',part('阳光 → 大气 → 眼睛','rays')]],
  ['白天，蓝光去了哪？',['空气分子更容易把短波长的蓝光散射到各个方向。',part('从四面八方进入眼睛','quote')]],
  ['为什么日落偏红？',['太阳靠近地平线时，阳光穿过的大气更厚。',part('更多蓝光离开了原来的方向。','quote')]],
  ['同一片天空，两种颜色',['白天，我们从天空各处看到散射的蓝光。','日落时，直达眼睛的阳光走了更远的路，剩下的红橙光更显眼。']]
 ]
 const pos=[[0,138],[415,0],[415,288],[830,138]]
 g.nodes=a.map(([title,p],i)=>cell(title,['note','reply','ask','final'][i],p,...pos[i],tm([0,2,4,6][i])))
 g.edges=[[0,1],[0,2],[1,3],[2,3]].map(([a,b])=>wire(g.nodes[a].id,g.nodes[b].id,{time:g.nodes[b].time}))
 return g
}
function opening(){
 const g=sample()
 g.nodes=g.nodes.slice(0,1);g.edges=[]
 g.nodes[0].parts=[part('空气分子把阳光里的蓝光散射到四面八方。抬头时，正是这些散射光进入了我们的眼睛。'),part('蓝光散向四周','rays')]
 g.nodes[0].seed=true
 return g
}
const blank=()=>({title:'新画布',example:false,nodes:[],edges:[],groups:[]})
let g,sel=[],anc=true,undo=[],redo=[],gesture,tool='pick',view={x:0,y:0,z:1},prior=null,revision=0
let activeMenu='',pending=null,busy=null,model=null,flashTimer,mode='ask',cold=true,visited=false
const owned=new AbortController(),on=(el,ev,fn,options={})=>el.addEventListener(ev,fn,{signal:owned.signal,...options})
const node=id=>g.nodes.find(n=>n.id===id),byId=id=>root.getElementById(id)
const picked=()=>[...new Set(sel.map(x=>x.id))].map(node).filter(Boolean)
const resolve=()=>Logic.resolve(g,sel,anc)
const record=()=>({g:clone(g),sel:clone(sel),anc,view:{...view}})
const W=308
const isOpening=()=>g.example&&g.nodes.length===1&&g.nodes[0]?.seed
root.innerHTML=`<style>${CSS}</style><main id="world">
 <div id="bed"></div>
 <div id="viewport" tabindex="0" aria-label="笔记画布">
  <div id="space"><svg id="net" width="1" height="1"></svg><div id="cells"></div></div>
  <div id="box" hidden></div><svg id="thread"></svg>
 </div>
 <header><div class="crumb">${mark}<b>GitBrain</b><i></i><button data-cmd="boards" id="title"></button></div>
 <div class="tools">${ib('find','查找笔记  Ctrl K','search')}${ib('undo','撤销  Ctrl Z','undo-2')}${ib('redo','重做  Ctrl Shift Z','redo-2')}${host?'<i></i>'+ib('exit','退出画布，回到 dsh','x') : ib('help','画布操作','circle-help')}</div></header>
 <div id="tools" class="tray">${ib('pick','框选 · 按住空格平移','square-dashed-mouse-pointer')}${ib('pan','拖动画布','move')}${ib('knife','划过连线来断开或接回','scissors')}<i></i>${ib('layout','按时间或类别整理','waypoints')}</div>
 <div id="camera" class="tray"><button id="zoom" data-cmd="actual" title="实际大小">100%</button>${ib('fit','查看全图  F','maximize')}</div>
 <div id="composer"><div id="bubble" role="status"></div><section id="flow" hidden aria-labelledby="dialogTitle"></section><div id="pop" hidden></div><div id="selection"></div>
 <form id="ask"><textarea id="input" aria-label="输入问题或画布指令" rows="1" maxlength="24000"></textarea>
 <div class="row"><div id="commands"></div><button id="go" type="submit" title="继续" aria-label="继续">${icon('arrow-up',20)}</button></div></form></div>
 <div id="guide" hidden></div><input id="file" type="file" accept=".json" hidden>
</main>`
const world=$('#world'),space=$('#space'),board=$('#viewport'),input=$('#input'),dialog=$('#flow'),pop=$('#pop')
function notice(text,cmd='',label=''){
 clearTimeout(flashTimer)
 if(!text){$('#bubble').classList.remove('show');return}
 $('#bubble').innerHTML=E(text)+(cmd?btn(cmd,E(label)):'');$('#bubble').classList.add('show')
 flashTimer=setTimeout(()=>$('#bubble').classList.remove('show'),3900)
}
function restore(){
 g=host?blank():opening();sel=host?[]:[{id:g.nodes[0].id}];anc=true;return false
}
function change(label,fn,options={}){
 const before=record(),oldGraph=g,originalInput=input.value
 fn()
 if(g===oldGraph&&g.example&&['已记下','已收到回答','已添加笔记','已合写，原文保留','已应用建议','已加入这次回答','已保存','已定稿','已拆分，原文保留'].includes(label))g.example=false
 if(!Logic.valid(g)){g=before.g;sel=before.sel;anc=before.anc;input.value=originalInput;paint();notice('内容太长或连接无效，保留了修改前的画布');return false}
 undo.push({...before,label});redo=[];if(undo.length>40)undo.shift()
 revision++;prior=null;hide();paint()
 if(options.focus)reveal(picked().at(-1))
 if(options.fit)fit()
 animateChange(before)
 if(label&&!['已记下','已添加笔记','已收到回答','已保存','已成组','已合写，原文保留','已加入摘录','已重新排列','已拆分，原文保留','已更新待办'].includes(label))notice(label,'undo','撤销')
 save();return true
}
function travel(back){
 const src=back?undo:redo,dst=back?redo:undo
 if(!src.length)return
 dst.push(record());({g,sel,anc,view}=src.pop());revision++;prior=null;hide();paint();save();notice(back?'已撤销':'已重做')
}
function select(items,expand=items.length===1&&!items[0]?.part&&!items[0]?.text){
 if(writing?.id&&items[0]?.id!==writing.id)writing=null
 sel=items;anc=expand;visited=true;hide();highlight();save()
}
function addItem(item,add){
 let list=add?sel.slice():[]
 const exists=list.some(x=>x.id===item.id&&x.part===item.part)
 list=list.filter(x=>x.id!==item.id||item.part&&x.part&&x.part!==item.part)
 if(!exists)list.push(item)
 select(list)
}
function checkFresh(base){
 if(base!==revision){notice('画布刚有改动，请重新预览');return false}return true
}
function later(n){
 if(!n.history)n.history=[]
 n.history.push(clone({title:n.title,kind:n.kind,parts:n.parts,rev:n.rev,source:n.source,time:Date.now()}));n.rev++
}
function linksFor(items,id,shallow){
 const out=[]
 for(const x of items){
  const e=out.find(t=>t.from===x.id)
  if(e&&x.part&&!x.text&&!e.excerpt){e.parts=[...new Set([...(e.parts||[]),x.part])];continue}
  out.push(wire(x.id,id,{shallow,...(x.part?{parts:[x.part]}:{}),...(x.text?{excerpt:x.text}:{})}))
 }
 return out
}
let restored=restore()

const elOf=n=>byId('cell-'+n.id),rect=n=>({x:n.x,y:n.y,w:elOf(n)?.offsetWidth||W,h:elOf(n)?.offsetHeight||215})
const bound=rs=>{
 if(!rs.length)return {x:0,y:0,w:W,h:180}
 const x=Math.min(...rs.map(p=>p.x)),y=Math.min(...rs.map(p=>p.y))
 return {x,y,w:Math.max(...rs.map(p=>p.x+p.w))-x,h:Math.max(...rs.map(p=>p.y+p.h))-y}
}
const tint=n=>n.tone||({note:'blue',ask:'peach',reply:'iris',final:'jade',draft:'gold',clip:'blue'})[n.kind]||'blue'
function groupFor(id){return g.groups.find(a=>a.members.includes(id))}
function skyline(){
 const paths=[]
 for(let i=0;i<38;i++){
  const y=33+i*1.65,angle=i/37
  const hue=218-26*angle
  paths.push('<path d="M-8 '+(62+i*.3)+' Q84 '+(62+i*.25)+' 138 66 C198 '+(66-150*angle)+' 264 '+(94-90*angle)+' 418 '+(18+i*2.7)+'" stroke="hsl('+hue+' 89% 66%)" opacity="'+(.36+angle*.5)+'"/>')
 }
 return '<svg class="horizon" viewBox="0 0 410 128"><defs><radialGradient id="bloom"><stop stop-color="#ffd6a1" stop-opacity=".38"/><stop offset="1" stop-color="#ff944c" stop-opacity="0"/></radialGradient></defs><circle cx="140" cy="66" r="63" fill="url(#bloom)"/><g fill="none" stroke-width=".88">'+paths.join('')+'</g><g fill="none" stroke-width=".9">'+Array.from({length:20},(_,i)=>'<path opacity=".82" stroke="hsl('+(14+i*1.65)+' 98% 70%)" d="M-5 '+(65+i*.34)+' L138 66 Q245 '+(72+i*3.7)+' 414 '+(84+i*1.55)+'"/>').join('')+'</g><circle cx="138" cy="66" r="6" fill="#ffe7b3"/></svg>'
}
function mini(p){
 if(p.type==='rays'&&isOpening())return skyline()
 if(p.type==='rays')return `<svg class="rays" viewBox="0 0 258 73" aria-hidden="true">
 <defs><linearGradient id="sun-${p.id}"><stop stop-color="#9898ff"/><stop offset=".32" stop-color="#52afff"/><stop offset=".58" stop-color="#41dfac"/><stop offset=".77" stop-color="#ffda7b"/><stop offset="1" stop-color="#ff8757"/></linearGradient></defs>
 ${Array.from({length:18},(_,i)=>`<path d="M2 37 Q55 ${26+i*1.2} 108 37 C160 ${38+(i-8)*.4} 166 ${6+i*3.7} 256 ${5+i*3.7}" fill="none" stroke="${['#7b92ff','#69a3ff','#59c9f9','#45d8c5','#ffc264','#ff8866'][Math.floor(i/3)]}" stroke-width="1.4" opacity=".86"/>`).join('')}
 <circle cx="108" cy="37" r="30" fill="none" stroke="url(#sun-${p.id})" stroke-opacity=".6"/><circle cx="108" cy="37" r="5" fill="currentColor"/></svg>`
 if(p.type==='bars'){
  const weights=(p.text.match(/\d+(\.\d+)?/g)||[]).slice(0,12).map(x=>Number(x)).filter(x=>isFinite(x)&&x>0)
  return '<div class="bars">'+weights.map((x,i)=>`<b style="flex:${x};background:var(--${['iris','jade','peach'][i%3]})"></b>`).join('')+'</div>'
 }
 return ''
}
function card(n){
 const candidate=n.addTarget&&node(n.addTarget)
 const parent=candidate&&!candidate.source?.some(r=>r.id===n.id&&r.rev===n.rev)?candidate:null

 const [category,i]=kinds[n.kind]||kinds.note,name=E(n.kind==='final'&&!g.example?'已定稿':n.role||category)
 return `<article id="cell-${n.id}" data-node="${n.id}" class="cell ${tint(n)}" style="transform:translate(${n.x}px,${n.y}px)" tabindex="0" aria-label="${E(n.title)}">
 <div class="meta"><span>${icon(i,15)}${name}</span><time>${day(n.time)}</time><div class="more">${ib('node:'+n.id,'编辑与更多操作','ellipsis')}</div></div>
 <h2>${E(n.title)}</h2>
 <div class="content">${n.parts.map(p=>`<div class="part ${p.type}" data-part="${p.id}" title="单击选取，双击编辑">${mini(p)}${p.label?'<b class="attribute">'+E(p.label)+'</b>':''}${p.type==='todo'?ib('tick:'+n.id+':'+p.id,p.done?'标为未完成':'完成',p.done?'square-check':'square'):''}<span ${p.done?'class="done"':''}>${E(p.text)}</span></div>`).join('')}</div>
 ${n.seed&&isOpening()?btn('sky','那为什么日落又变红了？','git-branch','emerge'):''}
 ${n.kind==='draft'?(parent?btn('addTo:'+n.id+':'+parent.id,'补到原笔记','plus','stamp'):'')+btn('approve:'+n.id,'定稿','check','stamp'):''}
 <button class="port in" title="向这里连线" aria-label="接入上文"></button><button class="port out" title="拖到另一条笔记，或点击继续写" aria-label="从这里继续"></button></article>`
}
const members=a=>a.members.map(node).filter(Boolean)
function cluster(a){
 const r=bound(members(a).map(rect))
 return `<div class="group ${a.folded?'folded':''}" data-group="${a.id}" style="left:${r.x-24}px;top:${r.y-64}px;${!a.folded?'width:'+(r.w+48)+'px;height:'+(r.h+91)+'px':''}"><button data-cmd="fold:${a.id}">${icon(a.folded?'chevron-right':'chevron-down',14)}${E(a.title)} <small>${a.members.length}</small></button>${ib('ungroup:'+a.id,'取消分组','unlink','gpX')}${a.folded?'<p>'+E(members(a).map(n=>n.title).join(' · '))+'</p>':''}</div>`
}
function seedMark(){
 // Trace the same split and reunion that the first question will make.
 const lanes=Array.from({length:34},(_,i)=>{
  const t=i/33, y=44+(t-.5)*20, h=50*Math.sin(Math.PI*t)
  return '<path d="M1 '+y+' C55 '+y+' 60 '+(44-h)+' 108 44 S175 '+(44+h)+' 219 '+y+'" opacity="'+(.2+.35*Math.sin(t*Math.PI))+'"/>'
 }).join('')
 return '<svg class="seed-mark" aria-hidden="true" viewBox="0 0 220 88"><defs><linearGradient id="skyInk" x1="0" x2="1"><stop stop-color="var(--blue)" stop-opacity="0"/><stop offset=".26" stop-color="var(--blue)"/><stop offset=".56" stop-color="var(--iris)"/><stop offset=".8" stop-color="var(--jade)"/><stop offset="1" stop-color="var(--jade)" stop-opacity="0"/></linearGradient></defs><g fill="none" stroke="url(#skyInk)" stroke-width=".78">'+lanes+'</g><circle fill="var(--iris)" cx="108" cy="44" r="3"/></svg>'
}
function paint(){
 world.classList.toggle('opening',!!isOpening())
 $('#title').innerHTML=E(clip(g.title,18))+icon('chevron-down',14)+(g.example?'<small>示例</small>':'')
 $('#cells').innerHTML=g.nodes.filter(n=>!groupFor(n.id)?.folded).map(card).join('')
 if(!g.nodes.length)$('#cells').innerHTML='<div id="empty">'+seedMark()+'<h2>想弄明白什么？</h2><p>'+(host?'从一个问题开始，沿着回答追问，最后合成自己的笔记。':'写下想法，或粘贴一段已有的对话。')+'</p>'+btn('skyStart','看看蓝天和日落的例子','git-branch')+'</div>'
 $('#cells').insertAdjacentHTML('afterbegin',g.groups.map(cluster).join(''))
 $('[data-cmd=undo]').disabled=!undo.length;$('[data-cmd=redo]').disabled=!redo.length
 world.classList.toggle('blank',!g.nodes.length)
 highlight();transform()
}
function highlight(){
 const rows=resolve(),selected=new Set(sel.map(x=>x.id))
 for(const n of g.nodes){
  const el=elOf(n);if(!el)continue
  el.classList.toggle('selected',selected.has(n.id))
  el.classList.toggle('related',rows.some(x=>x.id===n.id))
  for(const p of el.querySelectorAll('.part'))p.classList.toggle('chosen',sel.some(x=>x.id===n.id&&x.part===p.dataset.part))
 }
 all('.group').forEach(el=>el.classList.toggle('selected',members(g.groups.find(a=>a.id===el.dataset.group)).some(n=>selected.has(n.id))))
 draw();controls();navigationHint()
}
const endpoints=new Map()
function edgeRect(n){
 const a=groupFor(n.id);if(!a?.folded)return rect(n)
 const el=$('[data-group="'+a.id+'"]')
 return {x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight}
}
function draw(){
 const edges=[],rows=new Set(resolve().map(x=>x.id)),pairs=new Set(g.edges.map(e=>e.from+'>'+e.to))
 endpoints.clear()
 for(const e of g.edges){
  const a=node(e.from),b=node(e.to)
  if(!a||!b||groupFor(a.id)?.folded&&groupFor(a.id)===groupFor(b.id))continue
  const r=edgeRect(a),s=edgeRect(b),lr=(s.x>=r.x)?1:-1
  let x=lr===1?r.x+r.w:r.x,y=r.y+r.h/2,X=lr===1?s.x:s.x+s.w,Y=s.y+s.h/2
  let dx=Math.max(54,Math.abs(X-x)*.46)*lr
  const twin=pairs.has(e.to+'>'+e.from)
  if(twin){y+=lr*16;Y+=lr*16}
  const knots=[{x,y},{x:x+dx,y},{x:X-dx,y:Y},{x:X,y:Y}]
  if(Math.abs(s.x-r.x)<W*.8){
   const above=s.y>r.y
   x=r.x+r.w/2+(twin?(above?18:-18):0);X=s.x+s.w/2+(twin?(above?18:-18):0)
   y=above?r.y+r.h:r.y;Y=above?s.y:s.y+s.h
   dx=Math.max(38,Math.abs(Y-y)*.44)*(above?1:-1)
   knots.splice(0,4,{x,y},{x,y:y+dx},{x:X,y:Y-dx},{x:X,y:Y})
  }
  const curve=(key,t)=>knots.reduce((v,p,i)=>v+[1,3,3,1][i]*(1-t)**(3-i)*t**i*p[key],0)
  const pts=Array.from({length:25},(_,i)=>({x:curve('x',i/24),y:curve('y',i/24)}))
  endpoints.set(e.id,pts)
  const path=knots.map((p,i)=>(i===0?'M':i===1?'C':' ')+p.x+' '+p.y).join('')
  const m=pts[12],angle=Math.atan2(pts[13].y-m.y,pts[13].x-m.x)*180/Math.PI
  const hue=tint(b.kind==='final'||b.kind==='draft'?a:b)
  edges.push(`<g class="link ${hue} ${e.cut?'cut':rows.has(a.id)&&rows.has(b.id)?'active':''}" data-edge="${e.id}">
  <title>${E(a.title+' → '+b.title+' · '+(e.label?e.label+' · ':'')+(e.cut?'点击重新连接':'点击断开上文'))}</title>
  <path d="${path}" class="track"/><path d="${path}" class="hit"/>
  <circle cx="${x}" cy="${y}" r="4.2"/><circle cx="${X}" cy="${Y}" r="4.2"/>
  ${e.label?'<text x="'+m.x+'" y="'+(m.y-15)+'" text-anchor="middle">'+E(clip(e.label,8))+'</text>':''}
  <g transform="translate(${m.x} ${m.y}) rotate(${angle})"><path class="arrow" d="${e.cut?'M-3 -6L0 6M2 -6L5 6':'M-4 -5L2 0L-4 5'}"/></g></g>`)
 }
 $('#net').innerHTML=edges.join('')
}
function controls(){
 const n=picked(),count=resolve().length,small=sel.some(x=>x.part),selCount=sel.length
 const verbs=selCount>1?btn('merge','合写','git-merge')+btn('group','成组','layers')+ib('tidy','对齐','align-left'):selCount===1?
  (small?btn('split','拆分','split'):btn('lineage','来历','history'))+ib('node:'+n[0].id,'更多操作','ellipsis'):''
 $('#selection').innerHTML=selCount?'<div>'+icon('git-branch',15)+'<strong>'+E(selCount>1?'已选 '+selCount+' 项':clip(sel[0]?.text||(small?n[0].parts.find(p=>p.id===sel[0].part)?.text:n[0].title)||'',16))+'</strong>'+ib('clear','清除选择','x')+'</div><div>'+verbs+'</div>':''
 $('#selection').hidden=!selCount||isOpening()
 $('#commands').innerHTML=ib('add','新建或续写笔记','plus')+
  btn('context',count?'带上 '+count+' 条':'不带上文','layers-2',count?'with':'')+
  btn('mode',mode==='note'?'写笔记':mode==='ai'?'AI 整理':host?'问 AI':'提问',mode==='note'?'pen-line':mode==='ai'?'sparkles':'message-circle','mode')+icon('chevron-down',13)
 input.placeholder=mode==='note'?'写下要留下的内容…':mode==='ai'?'告诉 AI 怎么整理选中的内容…':selCount?'接着问，或说说你想怎么改…':'提一个问题，或输入 / 新建笔记…'
 if(isOpening()&&mode==='ask')input.placeholder=host?'接着问，或让 AI 帮你整理想法…':'试着输入「为什么日落偏红？」'
 if(!g.nodes.length&&mode==='ask')input.placeholder='比如，为什么空调房里也会觉得闷？'
 $('#go').innerHTML=icon(busy?'square':mode==='note'?'check':'arrow-up',20)
 $('#go').setAttribute('aria-label',busy?'停止':mode==='note'?'写入新笔记':'预览问题')
 for(const name of ['knife','pan','pick'])$('[data-cmd='+name+']').classList.toggle('on',tool===name)
 board.dataset.tool=tool
}
const locationRecord=()=>({view:{...view},sel:clone(sel),anc})
function backView(){
 if(!prior)return
 view=prior.view;sel=prior.sel.filter(x=>node(x.id)&&(!x.part||node(x.id).parts.some(p=>p.id===x.part)));anc=prior.anc
 prior=null;transform();highlight();save()
}
function navigationHint(){
 const el=$('#guide')
 if(prior)el.innerHTML=btn('backView','回到刚才的位置','corner-up-left')
 else if(!g.nodes.length||g.nodes.some(n=>{const r=edgeRect(n),x=r.x*view.z+view.x,y=r.y*view.z+view.y;return x+r.w*view.z>0&&y+r.h*view.z>55&&x<world.clientWidth&&y<world.clientHeight-90})){el.hidden=true;return}
 else el.innerHTML=btn('fit','找回全部笔记','compass')
 el.hidden=false
}
function transform(){
 space.style.transform=`translate(${view.x}px,${view.y}px) scale(${view.z})`
 const gap=view.z<.43?64:26
 $('#bed').style.backgroundSize=gap*view.z+'px '+gap*view.z+'px'
 $('#bed').style.backgroundPosition=`${view.x}px ${view.y}px`
 $('#zoom').textContent=Math.round(view.z*100)+'%'
 const changed=world.classList.contains('far')!==(view.z<.55)
 world.classList.toggle('far',view.z<.55)
 if(changed)draw()
 navigationHint()
}
function fit(){
 if(!world.clientWidth)return
 if(!g.nodes.length){view={x:world.clientWidth/2-154,y:(world.clientHeight-$('#composer').offsetHeight)/2-80,z:1};transform();return}
 const r=bound([...g.nodes.filter(n=>elOf(n)).map(rect),...all('.group').map(el=>({x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight}))])
 const width=world.clientWidth,height=world.clientHeight,top=width<856?112:76,rest=$('#composer').offsetHeight+42
 const z=Math.max(.045,Math.min(1.2,(width-86)/r.w,(height-top-rest)/r.h))
 view={x:(width-r.w*z)/2-r.x*z,y:top+(height-top-rest-r.h*z)/2-r.y*z,z}
 transform()
}
function center(r,z=view.z){
 view={x:world.clientWidth/2-(r.x+r.w/2)*z,y:(world.clientHeight-$('#composer').offsetHeight)/2+14-(r.y+r.h/2)*z,z};transform()
}
function reveal(n,force=false){
 if(!n)return
 const r=edgeRect(n),{x,y,z}=view
 if(force||z<.56||x+r.x*z<16||x+(r.x+r.w)*z>world.clientWidth-16||y+r.y*z<62||y+(r.y+r.h)*z>world.clientHeight-$('#composer').offsetHeight-22){
  prior=locationRecord();center(r,Math.min(1,Math.max(.74,z),(world.clientWidth-38)/W))
 }
}
function zoom(z,x=world.clientWidth/2,y=world.clientHeight/2){
 z=Math.min(2.5,Math.max(.04,z))
 view.x=x-(x-view.x)*z/view.z;view.y=y-(y-view.y)*z/view.z;view.z=z;transform()
}
function vacant(x,y){
 for(let i=0;i<g.nodes.length+1;i++){
  const occupied=g.nodes.find(n=>n.x<x+W+34&&n.x+W+34>x&&n.y<y+225&&n.y+rect(n).h+36>y)
  if(!occupied)break
  y=occupied.y+rect(occupied).h+65
 }
 return {x,y}
}
function nextPoint(){
 const parents=picked(),r=bound(parents.map(edgeRect))
 return parents.length?vacant(r.x+r.w+108,r.y+r.h/2-104):vacant((board.clientWidth/2-view.z*W/2-view.x)/view.z,(board.clientHeight*.43-view.y)/view.z-104)
}

function animateChange(before){
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return
 const old=new Map(before.g.nodes.map(n=>[n.id,n]))
 const wires=new Set(before.g.edges.map(e=>e.id))
 for(const line of all('.link')){
  if(wires.has(line.dataset.edge))continue
  const path=line.querySelector('.track'),length=path.getTotalLength()
  path.animate([{strokeDasharray:length+' '+length,strokeDashoffset:length},{strokeDasharray:length+' '+length,strokeDashoffset:0}],{duration:420,easing:'ease-out'})
 }
 for(const n of g.nodes){
  const el=elOf(n)
  if(!el)continue
  if(old.has(n.id)&&!before.g.groups.some(a=>a.folded&&a.members.includes(n.id))){
   const o=old.get(n.id)
   if((o.x!==n.x||o.y!==n.y)&&g.nodes.length<100)el.animate([{translate:(o.x-n.x)+'px '+(o.y-n.y)+'px'},{translate:'0 0'}],{duration:290,easing:'cubic-bezier(.2,.7,.2,1)'})
   continue
  }
  const from=g.edges.filter(e=>e.to===n.id).map(e=>old.get(e.from)||node(e.from)).filter(Boolean)
  const sources=from.length?from:[n]
  const duration=390
  for(const s of sources.slice(0,6)){
   const orb=document.createElement('span');orb.className='bud '+tint(s)
   const p=old.has(n.id)?{x:s.x,y:s.y-40}:{x:s.x+W/2,y:s.y+100}
   space.appendChild(orb)
   const anim=orb.animate([{transform:'translate('+p.x+'px,'+p.y+'px) scale(.2)',opacity:0},{opacity:.52,offset:.34},{transform:'translate('+(n.x+W/2)+'px,'+(n.y+100)+'px) scale(2)',opacity:0}],{duration,easing:'cubic-bezier(.2,.54,.33,1)'})
   anim.onfinish=()=>orb.remove()
  }
  el.animate([{opacity:0,scale:.87,borderRadius:'76px',translate:'-12px 0'},{opacity:1,scale:1.025,offset:.8},{opacity:1,scale:1,translate:'0 0'}],{duration,delay:75,fill:'backwards',easing:'ease-out'})
 }
}

// Workspaces are owned by the host. The demo deliberately keeps its state in memory.
let folder='',etag='',loaded=!host,changed=false,timer=null,saving=null,blocked=false,readyItem=null
const serial=()=>JSON.stringify({g,view,sel,anc,mode,input:input.value,visited})
function save(){
 if(!host||!loaded)return
 changed=true
 if(blocked)return
 clearTimeout(timer);timer=setTimeout(flush,360)
}
function storageError(e){
 blocked=true
 if(world.isConnected)notice((e.message||'请检查工作区位置')+' 当前内容尚未保存。','shelf','工作区')
}
async function flush(){
 if(saving)return saving
 if(!host||!loaded||blocked||!changed)return
 clearTimeout(timer)
 saving=(async()=>{
  while(changed&&!blocked){
   changed=false
   try{etag=(await host.bridge.save(key,serial(),etag)).etag}
   catch(e){changed=true;storageError(e)}
  }
 })()
 try{await saving}finally{saving=null}
}
async function loadSpace(){
 if(!host)return
 loaded=false
 try{
  const loc=await host.bridge.workspace();folder=loc.path
  const saved=await host.bridge.read(key)
  if(owned.signal.aborted)return
  etag=saved.etag;blocked=false
  if(saved.data){
   const d=JSON.parse(saved.data)
   validated(d.g)
   if(!d.view||![d.view.x,d.view.y,d.view.z].every(Number.isFinite)||d.view.z<.04||d.view.z>2.5||!Array.isArray(d.sel))throw Error('画布视图损坏')
   g=d.g;sel=d.sel.filter(x=>node(x.id)&&(!x.part||node(x.id).parts.some(y=>y.id===x.part)))
   anc=!!d.anc;view=d.view;visited=true;input.value=String(d.input||'');mode=d.mode==='note'?'note':'ask';restored=true
  }else if(!cold){restore();restored=false}
  undo=[];redo=[];prior=null;changed=false
 }catch(e){storageError(e)}
 finally{
  loaded=true;world.classList.remove('loading')
  if(!owned.signal.aborted){paint();if(!restored)fit();else if(!g.nodes.length||isOpening())fit();if(readyItem){const it=readyItem;readyItem=null;receive(it)}}
 }
}
async function shelf(){
 hide()
 if(!host)return flow('网页体验','<p>内容只留在当前页面。请使用「另存为」选择非系统盘位置。安装插件后可设置长期工作区。</p>','另存为',download)
 flow('工作区','<p id="location">正在读取…</p><div class="list" id="books"></div>','保留副本',archive,false,btn('configure','更改目录','folder'))
 const el=$('#location')
 try{
  const {path}=await host.bridge.workspace()
  el.textContent=path+(blocked?' · 尚未保存':changed||saving?' · 正在保存':' · 按对话自动保存')
  const list=await host.bridge.list()
  if(!el.isConnected)return
  $('#books').innerHTML=list.map(r=>btn('load:'+r.id,E(clip(r.title,25))+'　<small>'+E(new Date(r.time).toLocaleString('zh-CN'))+'</small>','notebook-pen')).join('')
 }catch(e){el.textContent=e.message}
}
function configure(){
 flow('更改工作区目录','<p>请选择非系统盘的空目录或已有画布目录。原目录保留，切换后读取目标目录中的笔记。</p><input id="path" autofocus aria-label="工作区路径" value="'+E(folder||'D:/GitBrain/Notes')+'">','切换',async()=>{
  const path=$('#path').value.trim()
  if(saving||changed&&!blocked){await flush();if(blocked)return}
  if(blocked&&changed&&!$('#acceptSwitch')){
   $('#flow .body').insertAdjacentHTML('beforeend','<label><input type="checkbox" id="acceptSwitch"> 已另存当前内容，继续切换</label>');return
  }
  if(blocked&&changed&&!$('#acceptSwitch').checked)return notice('请先另存当前画布')
  try{
   const result=await host.bridge.configure(path)
   folder=result.path;hide();writing=null;input.value='';mode='ask';world.classList.add('loading')
   await loadSpace()
   if(!blocked)notice('当前工作区　'+folder)
  }catch(e){notice(e.message)}
 },false,btn('download','另存当前画布','download'))
}
async function archive(){
 try{
  await host.bridge.archive(g.title,JSON.stringify({version:1,board:g}))
  hide();notice('已在工作区保留副本','shelf','查看')
 }catch(e){notice(e.message)}
}
async function loadBook(id){
 try{replaceBoard(validated(JSON.parse((await host.bridge.open(id)).data).board))}
 catch(e){notice(e.message||'此副本无法读取')}
}


async function leaveCanvas(){
 if(!loaded){host.close();return}
 if(inline)finishEdit()
 if(changed||saving)await flush()
 if(owned.signal.aborted)return
 if(blocked&&changed)return flow('这次修改还没有保存','<p>可以另存一份文件，再关闭画布。</p>','仍然关闭',()=>host.close(),false,btn('download','另存为','download'))
 host.close()
}

// Roles, attributes, groups and edges arrive with the answer. No executable
// model output is inserted into the DOM, evaluated or sent to dsh tools.
function grow(plan,items,rows,question,example=false){
 const first=!g.nodes.length&&!example
 const centre=example?{x:415,y:0}:nextPoint(),map=new Map(),levels=new Map(),made=[]
 const baseX=centre.x+(first?438:0)
 const oldCenter=bound(picked().map(edgeRect))
 const baseY=items.length?oldCenter.y+oldCenter.h/2:centre.y+100
 const colors=['iris','peach','jade','blue','gold']
 for(const n of plan.nodes)levels.set(n.level,(levels.get(n.level)||0)+1)
 const seen=new Map()
 change(example?'':'已生成草稿',()=>{
  if(!g.nodes.length&&g.title==='新画布')g.title=clip(question,26)
  if(first){
   const q=cell('我的问题','ask',[question],centre.x,centre.y)
   g.nodes.push(q);made.push(q)
   items=[{id:q.id}];rows=Logic.resolve(g,items,false)
  }
  for(const item of plan.nodes){
   const i=seen.get(item.level)||0
   const blocks=item.fields.map(f=>({...part(f.text,f.style),label:f.label}))
   const row=cell(item.title,'draft',blocks,0,0)
   if(example)row.kind=item.level?'final':'reply';row.role=item.role;row.tone=colors[(item.level+i)%colors.length]
   row.prompt=question
   if(!example&&!first&&items.length===1&&/加|补|扩充|完善|续写/.test(question))row.addTarget=items[0].id
   const count=levels.get(item.level)
   const point=example?{x:item.level?830:415,y:item.level?134:i*262}:vacant(baseX+item.level*465,baseY-118+(i-(count-1)/2)*417)
   row.x=point.x;row.y=point.y
   const incoming=plan.links.filter(l=>l.to===item.key)
   const sources=incoming.filter(l=>/^\d+$/.test(l.from)).map(l=>rows[Number(l.from)-1]).filter(Boolean)
   row.source=clone(sources)
   for(const link of incoming){
    const parent=map.get(link.from)
    if(parent){
     g.edges.push(wire(parent.id,row.id,{label:link.label}))
     row.source.push({id:parent.id,rev:1,whole:true,title:parent.title,parts:clone(parent.parts)})
    }else{
     const r=rows[Number(link.from)-1];if(!r)continue
     const selPart=items.find(x=>x.id===r.id&&x.text)
     g.edges.push(wire(r.id,row.id,{shallow:true,label:link.label,...(!r.whole?{parts:r.parts.map(p=>p.id)}:{}),...(selPart?{excerpt:selPart.text}:{})}))
    }
   }
   if(!incoming.length&&rows.length){
    row.source=clone(rows)
    g.edges.push(...linksFor(items,row.id,!anc))
   }
   map.set(item.key,row);made.push(row);g.nodes.push(row)
   seen.set(item.level,i+1)
  }
  for(const group of plan.groups){
   g.groups.push({id:uid(),title:group.title,members:group.members.map(k=>map.get(k).id),folded:false})
  }
  const ends=made.filter(n=>!g.edges.some(e=>e.from===n.id))
  sel=ends.map(n=>({id:n.id}));anc=ends.length===1
  input.value='';mode='ask'
  if(!example)g.example=false
 },{focus:made.length===1})
 if(made.length>1&&!example&&made.every(n=>node(n.id))){
  prior=locationRecord()
  const range=bound(made.map(rect))
  const zoom=Math.min(1.1,(world.clientWidth-104)/range.w,(world.clientHeight-260)/range.h)
  if(zoom<.63)reveal(made.at(-1),true);else center(range,zoom)
  save()
 }
}
function skyExample(){
 const plan={nodes:[
  {key:'day',level:0,title:'太阳还很高',role:'白天',fields:[{text:'日光经过的空气较少。空气分子把蓝光散向四周。',style:'text',label:'蓝光散射'}]},
  {key:'late',level:0,title:'太阳靠近地平线',role:'傍晚',fields:[{text:'穿过的大气更厚，更多短波光离开直射路径。',style:'text',label:'光程增加'}]},
  {key:'compare',level:1,title:'我们看到的光从哪里来？',role:'观察结论',fields:[{text:'看蓝天，主要看到散射光。看落日附近，直达的阳光里红橙光的比例更高。',style:'text',label:'区别在于方向'}]}
 ],links:[{from:'1',to:'day',label:'抬头看'},{from:'1',to:'late',label:'看远处'},{from:'day',to:'compare',label:'散射光'},{from:'late',to:'compare',label:'直射光'}],groups:[]}
 const n=g.nodes[0]
 if(!n)return
 select([{id:n.id}])
 grow(plan,sel,resolve(),'为什么日落时又变成了红色？',true)
 fit();if(view.z<.56)reveal(g.nodes.at(-1),true)
}

let confirmAction=null,pickedModel=[],inline=null,writing=null
function hide(){
 if(busy){busy.abort();busy=null;controls()}
 pop.hidden=true;pop.replaceChildren();activeMenu=''
 dialog.hidden=true;dialog.replaceChildren()
 confirmAction=null
}
function flow(title,body,action='',fn=null,wide=false,extra=''){
 hide();notice('')
 dialog.innerHTML='<div class="head"><h2 id="dialogTitle">'+E(title)+'</h2>'+ib('dismiss','返回','x')+'</div><div class="body">'+body+'</div>'+
  (action?'<footer>'+extra+btn('dismiss','取消')+btn('apply',E(action),'','primary')+'</footer>':'')
 dialog.hidden=false;confirmAction=fn
 dialog.querySelector('[autofocus]')?.focus({preventScroll:true})
}
function menu(name,html){
 const same=activeMenu===name&&!pop.hidden
 hide();notice('')
 if(same)return
 activeMenu=name;pop.hidden=false;pop.innerHTML=html+ib('dismiss','返回','x')
 pop.scrollTop=0
}
const choice=(v,l,set)=>`<option value="${E(v)}" ${v===set?'selected':''}>${E(l)}</option>`
const opts=(d,k)=>Object.entries(d).map(([v,l])=>choice(v,Array.isArray(l)?l[0]:l,k)).join('')
function quick(){
 menu('add',btn('new','写笔记','pen-line')+(picked().length===1?btn('block','续写','plus'):'')+
  btn('paste','粘贴回答','quote')+btn('help','操作说明','circle-help'))
}
function nodeMenu(id){
 const n=node(id);if(!n)return
 if(sel.length!==1||sel[0].id!==id)select([{id}])
 menu('node',btn('block','续写','plus')+btn('split','拆分','split')+btn('copy','复制','copy')+btn('lineage','来历','history')+
  (g.nodes.length>1?btn('writeback','更新笔记','git-merge'):'')+
  (host?btn('carry','带回对话','corner-up-left'):'')+
  (host&&n.messageId?btn('origin','回到原答','arrow-up-right'):'')+
  ib('remove','删除','trash-2','danger'))
}
function help(){
 flow('从一句话开始',`<p>点标题，接着这条笔记提问。点一段或划选几个字，只带上选中的部分。点输入框里的「带上」核对发给 AI 的文字。</p>
 <div class="pad"><b>试着点一下实线</b><p>箭头指向后来的一步。点断后变虚线，以后不再沿这条线取上文。再次点击就能接回。已写下的字仍会保留。</p></div>
 <p>拖动标题移动笔记。从右侧圆点拖向另一条笔记可以连线。双击内容修改，双击空白新建。</p>
 <p>在空白处拖出选框，或按住 Shift 多选。合写会生成草稿，成组只改变摆放。按空格拖动平移，滚轮缩放，F 看全图，Esc 退回。</p>
 <p>输入 / 查看快捷操作。${host?'右上角 × 回到原对话。':'浏览器版支持本地操作，提问可复制到你常用的 AI。'}从左上角画布名进入工作区。</p>`)
}
function add(title,kind,blocks,parents,where,source){
 const loc=where||nextPoint(),n=cell(title,kind,blocks,loc.x,loc.y)
 if(source)n.source=clone(source)
 const shallow=!anc||!!source&&!source.some(r=>!r.direct)
 g.nodes.push(n);g.edges.push(...linksFor(parents,n.id,shallow));sel=[{id:n.id}];anc=true
 return n
}
function contents(rows){return rows.map(r=>r.parts.map(p=>p.text).join('\n')).join('\n\n')}
function editNode(n,at=null,appending=false,prefill=null,review=false){
 hide()
 if(!n)return writeFrom(at)
 if(review)return change('已定稿',()=>{later(n);n.kind='final'})
 if(appending){
  if(prefill)return change('已补充',()=>{later(n);n.parts.push(prefill);avoidOverlap(n)},{focus:true})
  return writeFrom(null,n)
 }
 inlineEdit(n,sel.find(x=>x.id===n.id)?.part||n.parts[0].id)
}
function writeFrom(at,n){
 writing={at,id:n?.id};mode='note';controls()
 input.placeholder=n?'给「'+clip(n.title,12)+'」补充一句…':'直接写下想法…'
 input.focus()
}
function inlineEdit(n,partId,property='text'){
 if(inline)finishEdit()
 if(view.z<.68)reveal(n,true)
 const el=elOf(n)
 const p=partId&&n.parts.find(x=>x.id===partId)
 const edit=p?el?.querySelector('[data-part="'+partId+'"] '+(property==='label'?'.attribute':'span')):el?.querySelector('h2')
 if(!edit)return notice('请先展开这组笔记')
 hide();notice('')
 inline={n,p,edit,property}
 edit.setAttribute('contenteditable','plaintext-only')
 edit.setAttribute('role','textbox')
 edit.classList.add('direct')
 edit.focus({preventScroll:true})
 const range=document.createRange();range.selectNodeContents(edit);range.collapse(false)
 const s=textSelection();s.removeAllRanges();s.addRange(range)
}
function finishEdit(cancel=false){
 if(!inline)return
 const {edit,n,p,property}=inline;inline=null
 const value=edit.innerText.trim(),old=p?p[property]:n.title
 edit.removeAttribute('contenteditable');edit.removeAttribute('role');edit.classList.remove('direct')
 if(cancel||old===value||(!value&&property!=='label'&&(!p||n.parts.length===1))){edit.textContent=old;draw();return}
 if(!value&&property!=='label'&&g.edges.some(e=>e.from===n.id&&e.parts?.includes(p.id))){
  edit.textContent=old;return notice('这段文字有单独的引用，已保留原文')
 }
 if(value.length>(p?50000:180)){edit.textContent=old;return notice('文字过长，已保留原文')}
 change('已保存',()=>{
  later(n)
  if(!p)n.title=value
  else if(property==='label')p.label=clip(value,80)
  else if(!value)n.parts=n.parts.filter(x=>x!==p)
  else p.text=value
  sel=[{id:n.id}];anc=true
 })
}
on(root,'focusout',e=>{if(e.target===inline?.edit)finishEdit()})
on(root,'input',e=>{if(e.target===inline?.edit)draw()})
function avoidOverlap(n){
 const el=elOf(n)
 if(!el)return
 const probe=document.createElement('div')
 probe.style.cssText='position:absolute;visibility:hidden';probe.innerHTML=card(n);world.appendChild(probe)
 const delta=probe.firstChild.offsetHeight-el.offsetHeight;probe.remove()
 if(delta>0)for(const next of g.nodes)if(next.y>n.y&&Math.abs(next.x-n.x)<W+12)next.y+=delta
}
function lineage(n){
 const inputEdges=g.edges.filter(e=>e.to===n.id)
 const predecessors=inputEdges.map(e=>`<div class="flex">${btn('jump:'+e.from,E(clip(node(e.from).title,18)+(e.shallow?' · 仅此条':'')),'corner-up-left','linkText')}${btn('cut:'+e.id,e.cut?'接回上文':'断开上文',e.cut?'link':'unlink')}</div>`).join('')
 const history=(n.history||[]).map((v,i)=>`<details><summary>第 ${v.rev} 版　${E(clip(v.title,18))}</summary><div class="pad">${E(v.parts.map(x=>x.text).join('\n'))}</div>${btn('restore:'+n.id+':'+i,'恢复为新版','history')}</details>`).reverse().join('')
 flow('来源与历史',`<b>${E(n.title)}</b><p>第 ${n.rev} 版　${day(n.time)} 创建</p>
 ${n.prompt?'<p>问题　'+E(n.prompt)+'</p>':''}
 ${predecessors||'<p>这条内容没有接入上文。</p>'}
 ${n.original?'<details><summary>摘录原文</summary><p>'+E(n.original)+'</p></details>':''}
 ${n.source?.length?'<details><summary>当时使用的文字</summary>'+rowList(n.source)+'</details>':''}${history}`)
}
function merge(){
 if(!sel.length)return
 const rows=Logic.resolve(g,sel,false)
 const title=clip(rows.map(r=>r.whole?r.title:r.parts[0].text).join(' · '),32)
 change('已合写，原文保留',()=>{
  add(title,'draft',rows.flatMap(r=>r.parts.map(b=>({...b,id:uid()}))),sel,null,rows)
 },{focus:true})
}
function split(){
 const n=picked()[0];if(!n)return
 const rows=Logic.resolve(g,sel,false)
 const list=rows.flatMap(r=>r.parts.map(p=>p.text))
 let arr=list.length>1?list:list[0]?.split(/\n+|(?<=[。！？!?；])/u).map(x=>x.trim()).filter(Boolean)
 if(arr?.length<2)arr=list[0]?.split(/(?<=[，、,])/u).filter(Boolean)
 if(!arr||arr.length<2)return notice('选中的内容只有一句，先选整条笔记试试')
 if(arr.length>30)return notice('请只选要拆出的部分')
 const parents=sel.slice(),loc=nextPoint()
 change('已拆分，原文保留',()=>{
  const made=arr.map((s,i)=>add(clip(s,14),'note',[s],parents,vacant(loc.x,loc.y+i*246),rows))
  sel=made.map(m=>({id:m.id}));anc=false
 },{fit:true})
}
function rowList(rows){
 return rows.map((r,i)=>`<div class="pad"><b>${i+1}　${E(r.whole?r.title:'选中的文字')}</b><p>${E(r.parts.map(Logic.line).join('\n'))}</p></div>`).join('')
}
function context(){
 const rows=resolve()
 flow('这次要带上什么？',`<p>${rows.length? '下次提问会附上以下文字。':'这次不附带任何笔记。'}断线不会删掉成稿里已经写下的内容。</p>
 ${sel.some(s=>!s.part)?btn('anc',anc?'只带所选':'沿实线带上上文','git-branch','linkText'):''}${rowList(rows)}`)
}
function removeSelected(){
 const ids=picked().map(n=>n.id),partial=sel.some(x=>x.part)
 if(!ids.length)return
 if(partial){if(sel.length===1)return editNode(node(ids[0]));return notice("选中的是局部内容，请双击编辑，或选中整条笔记再删除")}
 flow('删除 '+ids.length+' 条完整笔记？','<p>所选笔记和相连的线都会移除，其他笔记已保存的出处仍保留。</p>','确认删除',()=>change('已删除',()=>{
  g.nodes=g.nodes.filter(n=>!ids.includes(n.id));g.edges=g.edges.filter(e=>!ids.includes(e.from)&&!ids.includes(e.to))
  for(const a of g.groups)a.members=a.members.filter(id=>!ids.includes(id))
  g.groups=g.groups.filter(a=>a.members.length>1);sel=[]
 }))
}
function bundle(name=''){
 const ids=picked().map(n=>n.id)
 if(ids.length<2)return notice('请选择两条以上的笔记')
 change('已成组',()=>{
  for(const a of g.groups)a.members=a.members.filter(id=>!ids.includes(id))
  g.groups=g.groups.filter(a=>a.members.length>1)
  g.groups.push({id:uid(),title:name||clip(node(ids[0]).title,16),members:ids,folded:false})
 },{fit:true})
}
function arrange(by){
 const nodes=by==='tidy'?picked():g.nodes.slice()
 if(!nodes.length)return
 const cols=new Map()
 const sorted=nodes.slice().sort((a,b)=>a.time-b.time)
 for(const n of sorted){
  const col=by==='kind'?(n.role||kinds[n.kind][0]):by==='tidy'?0:1+Math.max(-1,...g.edges.filter(e=>e.to===n.id).map(e=>node(e.from)._level??-1))
  if(!cols.has(col))cols.set(col,[])
  if(by==='time')n._level=col
  cols.get(col).push(n)
 }
 for(const n of nodes)delete n._level
 let x=by==='tidy'?Math.min(...nodes.map(n=>n.x)):0
 const moves=new Map()
 for(const list of cols.values()){
  const heights=list.map(n=>rect(n).h+90)
  let y=by==='tidy'?Math.min(...nodes.map(n=>n.y)):-heights.reduce((a,b)=>a+b,0)/2
  for(let i=0;i<list.length;i++){moves.set(list[i].id,{x,y});y+=heights[i]}
  x+=W+112
 }
 change('已重新排列',()=>{
  g.groups.forEach(a=>a.folded=false)
  nodes.forEach(n=>Object.assign(n,moves.get(n.id)))
 },{fit:true})
}
function findNode(){
 flow('回到某一条笔记','<input id="query" placeholder="搜索标题、原文或类别" autofocus><div class="list" id="results"></div>')
 const query=$('#query')
 query.oninput=()=>{
  const term=query.value.trim().toLowerCase()
  const items=g.nodes.filter(n=>[n.title,n.role,n.prompt,kinds[n.kind][0],...n.parts.flatMap(p=>[p.label,p.text])].join('\n').toLowerCase().includes(term))
  $('#results').innerHTML=items.reverse().map(n=>btn('jump:'+n.id,E(clip(n.title,32)),kinds[n.kind][1])).join('')||'<p>没有找到匹配的笔记</p>'
 };query.oninput()
}
function jump(id){
 const n=node(id);if(!n)return
 if(groupFor(id)?.folded){groupFor(id).folded=false;paint()}
 const position=locationRecord();select([{id}]);reveal(n,true);prior=position;navigationHint();save();board.focus({preventScroll:true})
}
function contentOf(n){return n.title+'\n\n'+n.parts.map(Logic.line).join('\n\n')}
async function copyText(text){
 try{await navigator.clipboard.writeText(text);notice('已复制')}
 catch{flow('可选中后复制','<textarea readonly rows="6">'+E(text)+'</textarea>');$('#flow textarea').select()}
}

function validated(data){
 if(!data||typeof data.title!=='string'||data.title.length>200||!Logic.valid(data)||data.edges.some(e=>e.label!=null&&typeof e.label!=='string'))throw Error()
 const members=data.groups.flatMap(a=>a.members);if(new Set(members).size!==members.length||data.groups.some(a=>!a.members.length))throw Error()
 for(const n of data.nodes){
  if(n.role!=null&&typeof n.role!=='string'||n.prompt!=null&&typeof n.prompt!=='string'||n.parts.some(p=>p.label!=null&&typeof p.label!=='string'))throw Error()
  if(typeof n.kind!=='string'||!Object.hasOwn(kinds,n.kind)||!n.parts.every(p=>Object.hasOwn(parts,p.type))||!Number.isFinite(new Date(n.time).getTime()))throw Error()
  if(!['blue','peach','jade','iris','gold'].includes(n.tone))delete n.tone
  if(n.history&&(!Array.isArray(n.history)||!n.history.every(v=>typeof v.title==='string'&&Array.isArray(v.parts)&&v.parts.every(p=>typeof p.text==='string'&&/^[a-zA-Z0-9_-]+$/.test(p.id)&&Object.hasOwn(parts,p.type))&&Object.hasOwn(kinds,v.kind)&&Number.isInteger(v.rev))))throw Error()
  if(n.source&&(!Array.isArray(n.source)||!n.source.every(r=>Array.isArray(r.parts)&&r.parts.every(p=>typeof p.text==='string'))))throw Error()
 }
 return data
}
async function download(){
 if(!window.showSaveFilePicker)return notice('请用桌面版 Chrome 或 Edge 选择保存位置')
 try{
  const file=await window.showSaveFilePicker({suggestedName:'GitBrain.json',types:[{description:'GitBrain',accept:{'application/json':['.json']}}]})
  const stream=await file.createWritable()
  await stream.write(JSON.stringify({version:1,board:g}));await stream.close()
  notice('已另存到所选文件')
 }catch(e){if(e.name!=='AbortError')notice('保存失败，请选择可写的非系统盘目录')}
}
on($('#file'),'change',async e=>{
 const file=e.target.files[0];e.target.value=''
 if(!file)return
 try{
  if(file.size>12000000)throw Error()
  const obj=JSON.parse(await file.text())
  if(obj.version!==1)throw Error()
  replaceBoard(validated(obj.board))
 }catch{notice('无法读取这个文件，请选择画布保存的 JSON 副本')}
})
function replaceBoard(next){
 const swap=()=>{
  visited=true;change('已切换画布',()=>{g=next;sel=next.nodes.length?[{id:next.nodes.at(-1).id}]:[];anc=true;prior=null;mode=host||next.nodes.length?'ask':'note'},{fit:true})
  if(g.nodes.length&&view.z<.55)reveal(g.nodes.at(-1),true)
 }
 if(g.nodes.length&&(!g.example||undo.length))flow('切换到「'+next.title+'」？','<p>切换会替换当前画布。可以立即撤销，想长期保留请先下载。</p>','切换',swap,false,btn('download','下载当前画布','download'))
 else swap()
}
function boardMenu(){
 menu('boards',btn('blank','新画布','plus')+btn('rename','改名','pencil')+
  btn('shelf','工作区','folder')+btn('upload','打开','upload')+btn('download','另存为','download')+
  btn('example','天空','activity')+btn('transformer','注意力','layers'))
}
function paste(asked='',rows=resolve(),parents=clone(sel)){
 flow('粘贴问答',`<label>问题或标题<input id="caption" value="${E(clip(asked,160))}" maxlength="160" placeholder="可以不填"></label><label>回答<textarea autofocus rows="6" id="reply"></textarea></label>`,
 '放到画布',()=>{
  const text=$('#reply').value.trim(),title=$('#caption').value.trim()||'对话摘录'
  if(!text)return notice('请粘贴要保留的回答')
  change('已加入这次回答',()=>{add(title,'clip',[text],parents,null,rows);input.value=''}, {focus:true})
 })
}
function localCommand(text){
 const s=text.trim().replace(/^[/／]/,'')
 if(/^(合并|合写|融合)(笔记|选中内容)?$/.test(s)&&sel.length){merge();return true}
 if(/^(拆分|分割)(笔记)?$/.test(s)&&sel.length){split();return true}
 if(/^(成组|分组)$/.test(s)){bundle();return true}
 if(/^(按时间整理|整理|按类别整理)$/.test(s)){arrange(s==='按类别整理'?'kind':'time');return true}
 if(/^(全图|总览)$/.test(s)){fit();return true}
 const m=s.match(/^(?:给(?:这条|选中|当前)(?:笔记|节点)?|帮我)?(?:添加|加一条|增加|新增|加一个|加)(?:一条|一个)?(正文|引用|待办|公式|小标题|占比图|清单|组件)[：:\s]*(.*)$/s)
 if(m&&m[2]?.trim()&&picked().length===1&&!host){
  const k=Object.keys(parts).find(k=>parts[k]===m[1])||(m[1]==='清单'?'todo':'text')
  editNode(picked()[0],null,true,part(m[2]||'',k));return true
 }
 return false
}
function askPreview(question,ai=false){
 const rows=resolve(),items=clone(sel),base=revision,original=input.value
 let text=Logic.payload(rows,question)
 if(ai){
  const excerpts=rows.map((r,i)=>'['+(i+1)+'] '+(r.whole?r.title+'\n':'')+r.parts.map(Logic.line).join('\n')).join('\n\n')
  text=question+'\n\n'+excerpts+'\n\n'+Intelligence.instruction+'\n'+(rows.length?'本次恰有 '+rows.length+' 条资料，可用编号 1 到 '+rows.length+'。':'本次没有编号资料，连线两端都必须是新节点的 key。')
 }
 const hint=host?clip(question,130)+'　·　附带 '+rows.length+' 条，使用模型可能产生费用。':'网页体验不会联网调用模型。复制问题后，可以在常用的 AI 里提问，再把回答粘贴回来。'
 const id=uid()
 flow(ai?'交给 AI 整理':'在其他应用中提问',`<p>${hint}</p><details><summary>查看完整请求</summary><p id="packet">${E(text)}</p></details>${host?'<label>使用模型<select id="models" data-job="'+id+'"><option value="">正在读取…</option></select></label><p id="problem" role="status"></p>':''}`,
 host?'发送给模型':'粘贴回答',async()=>{
  if(!checkFresh(base)||busy)return
  if(!host){paste(question,rows,items);return}
  const row=pickedModel[$('#models').value]
  if(!row)return notice('请先选择一个可用的模型')
  model=row.model
  const request=busy=new AbortController()
  controls()
  $('#problem').textContent='正在等待回答…'
  const stopBtn=$('[data-cmd=apply]');stopBtn.disabled=true
  $('footer [data-cmd=dismiss]').textContent='停止'
  try{
   const result=await host.bridge.ask({provider:row.provider,model:row.model,text},request.signal)
   if(request.signal.aborted||base!==revision||busy!==request||dialog.hidden)return
   busy=null
   if(ai)proposal(result,items,rows,question)
   else change('已收到回答',()=>{
    const n=add(clip(question,100),'reply',[result],items,null,rows);n.prompt=question
    if(input.value===original)input.value=''
   },{focus:true})
  }catch(e){
   if(!request.signal.aborted&&!dialog.hidden&&$('#problem'))$('#problem').textContent=e.message||'未收到回答。原文已保留。'
  }finally{
   if(busy===request)busy=null
   stopBtn.disabled=false;controls()
  }
 },true,btn('copyPacket','复制问题','copy')+(host?btn('pasteReply','粘贴回答'):''))
 pending={question,rows,items,text}
 if(host){
  pickedModel=[]
  const target=$('#models')
  $('[data-cmd=apply]').disabled=true
  host.bridge.models().then(list=>{
   if(!target.isConnected||dialog.hidden)return
   pickedModel=list
   $('[data-cmd=apply]').disabled=!list.length
   if(!list.length)$('#problem').textContent='在 dsh 的模型设置里添加模型，或复制问题后粘贴回答。'
   target.innerHTML=list.length?list.map((m,i)=>choice(String(i),m.label,m.model===model?String(i):'-1')).join(''):'<option value="">没有可用的模型</option>'
  }).catch(e=>{if(target.isConnected&&!dialog.hidden){target.innerHTML='<option value="">模型不可用</option>';$('#problem').textContent=e.message}})
 }
}
function proposal(raw,items,rows,question){
 let plan
 try{plan=Intelligence.parse(raw,rows.length)}
 catch{
  if(!/^(?:\s*\x60\x60\x60(?:json)?\s*)?\s*[\[{]/i.test(raw)){
   change('已收到回答',()=>{add(clip(question,70),'draft',[raw],items,null,rows);input.value=''},{focus:true})
   return
  }
  return flow('没能把回答放到画布上','<p>这次回答里有无法确认的连接，原来的笔记没有改动。</p><details><summary>查看返回的文字</summary><p>'+E(raw)+'</p></details>')
 }
 grow(plan,items,rows,question)
}
function submit(){
 visited=true;navigationHint()
 if(busy)return busy.abort()
 const text=input.value.trim()
 if(!text)return input.focus()
 if(!host&&mode==='ask'&&isOpening()&&/^(那|为什么|傍晚|日落|太阳|天空|晚霞|怎么|日落时|到了).{0,10}(日落|傍晚|晚霞|变红|偏红|红色).{0,10}[?？。]?$/.test(text)){input.value='';return skyExample()}
 if(mode!=='note'&&localCommand(text)){input.value='';save();return}
 if(mode==='note'){
  const target=writing?.id&&node(writing.id)
  if(target){
   const value=part(text)
   change('已保存',()=>{later(target);target.parts.push(value);avoidOverlap(target);input.value='';mode='ask';writing=null},{focus:true})
   return
  }
  const list=text.split('\n'),rows=resolve()
  change('已记下',()=>{
   if(!g.nodes.length&&g.title==='新画布')g.title=clip(list[0],26)
   add(list.length>1?clip(list[0],90):'随笔','note',[list.length>1?list.slice(1).join('\n'):text],sel,writing?.at,rows);input.value='';writing=null
  },{focus:true})
 }else askPreview(text,!!host)
}
on($('#ask'),'submit',e=>{e.preventDefault();submit()})
on(input,'keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&!e.shiftKey){e.preventDefault();submit()}})
on(input,'input',()=>{
 save()
 if(input.value==='/')menu('slash',btn('new','新建笔记','plus')+
  (sel.length?btn('block','续写','plus')+btn('split','拆分','split')+btn('merge','合写','git-merge'):'')+
  btn('time','按时间整理','waypoints')+btn('kind','按类别整理','layers'),input)
 else if(activeMenu==='slash')hide()
})
on(root,'click',e=>{
 const b=e.target.closest('[data-cmd]')
 if(!b){if(!pop.hidden&&!pop.contains(e.target))hide();return}

 const [k,v,z]=b.dataset.cmd.split(':'),n=picked()[0]
 if(activeMenu==='slash')input.value=''
 if(!pop.hidden&&pop.contains(b))hide()
 switch(k){
 case 'skyStart':return replaceBoard(opening())
 case 'sky':return skyExample()
 case 'got':visited=true;navigationHint();save();return
 case 'backView':return backView()
 case 'dismiss':return hide()
 case 'apply':return confirmAction?.()
 case 'boards':return boardMenu()
 case 'exit':return leaveCanvas()
 case 'help':return help()
 case 'find':return findNode()
 case 'undo':case 'redo':return travel(k==='undo')
 case 'example':case 'transformer':case 'blank':return replaceBoard(k==='blank'?blank():k==='transformer'?sample(true):opening())
 case 'rename':return flow('画布名称','<input id="caption" maxlength="72" autofocus value="'+E(g.title)+'">','保存',()=>{const title=$('#caption').value.trim();if(title)change('已改名',()=>g.title=title)})
 case 'download':return download()
 case 'shelf':return shelf()
 case 'load':return loadBook(v)
 case 'configure':return configure()
 case 'archive':return archive()
 case 'upload':return $('#file').click()
 case 'clear':return select([])
 case 'pick':case 'knife':case 'pan':tool=k;controls();if(tool==='knife')notice('划过实线断开上文，划过虚线接回');return
 case 'plus':case 'minus':case 'actual':zoom(k==='actual'?1:view.z*(k==='minus'?.83:1.2));save();return
 case 'fit':visited=true;prior=locationRecord();fit();save();return
 case 'mode':return menu('mode',btn('use:ask',host?'问 AI':'提问','message-circle')+btn('use:note','写笔记','pen-line'))
 case 'use':writing=null;mode=v;controls();input.focus();return
 case 'node':return nodeMenu(v)
 case 'add':return quick()
 case 'new':select([]);return editNode(null)
 case 'addTo':{
  const a=node(v),b=node(z)
  if(!a||!b)return
  return change('已补充到「'+clip(b.title,16)+'」',()=>{
   later(b);b.parts.push(...a.parts.map(p=>({...p,id:uid()})))
   b.source=[...(b.source||[]),...Logic.resolve(g,[{id:a.id}],false)]
   if(!g.edges.some(e=>e.from===a.id&&e.to===b.id))g.edges.push(wire(a.id,b.id,{shallow:true,label:'补充'}))
   sel=[{id:b.id}];anc=false;avoidOverlap(b)
  },{focus:true})
 }
 case 'approve':select([{id:v}]);return editNode(node(v),null,false,null,true)
 case 'edit':case 'block':case 'final':return editNode(n,null,k==='block',null,k==='final')
 case 'tick':return change('已更新待办',()=>{const a=node(v);later(a);const p=a.parts.find(p=>p.id===z);p.done=!p.done})
 case 'context':return context()
 case 'anc':anc=!anc;highlight();save();return context()
 case 'jump':return jump(v)
 case 'cut':return toggleEdges([v])
 case 'origin':if(!host.locate(n.messageId))notice('原答未加载，可以在来源里查看摘录');return
 case 'copy':return copyText(sel.some(x=>x.part)?contents(Logic.resolve(g,sel,false)):picked().map(contentOf).join('\n\n'))
 case 'carry':{
  const text=sel.some(x=>x.part)?contents(Logic.resolve(g,sel,false)):picked().map(contentOf).join('\n\n')
  return flow('放入 dsh 输入框？','<p>只追加以下文字，不自动发送。发送后 dsh 可能按任务执行，并使用原会话历史。</p><div class="pad"><p>'+E(text)+'</p></div>','追加到草稿',()=>{
   if(host.append(text)){hide();leaveCanvas()}else notice('无法插入，可以复制文字')
  })
 }
 case 'writeback':return writeBack(n)
 case 'lineage':return lineage(n)
 case 'restore':{
  const target=node(v),s=target.history[+z]
  return change('已恢复为新版本',()=>{later(target);Object.assign(target,{title:s.title,kind:s.kind,parts:clone(s.parts),source:s.source});sel=[{id:v}]})
 }
 case 'paste':return paste()
 case 'pasteReply':return paste(pending.question,pending.rows,pending.items)
 case 'copyPacket':return copyText(Logic.payload(pending.rows,pending.question))
 case 'follow':mode='ask';controls();input.focus();return
 case 'merge':return merge()
 case 'aiMerge':return askPreview('请把选中的材料合写为一段清晰的笔记，保留限定条件和分歧。',!!host)
 case 'split':return split()
 case 'remove':return removeSelected()
 case 'group':return bundle()
 case 'ungroup':return change('已取消分组',()=>g.groups=g.groups.filter(a=>a.id!==v))
 case 'fold':return change('',()=>{const a=g.groups.find(a=>a.id===v);a.folded=!a.folded})
 case 'layout':return menu('layout',btn('time','按时间与来源排列','git-branch')+btn('kind','按类别排列','layers')+btn('fit','查看全图','maximize'))
 case 'time':case 'kind':case 'tidy':return arrange(k)
 }
})

function writeBack(source){
 const choices=g.nodes.filter(n=>n!==source),base=revision
 const rows=Logic.resolve(g,sel,false),text=contents(rows)
 const parents=g.edges.filter(e=>e.to===source.id&&!e.cut).map(e=>e.from)
 const first=choices.find(n=>parents.includes(n.id))||choices[0]
 if(!first)return
 flow('更新另一条笔记',`<label>要改哪条笔记<select id="destination">${choices.map(n=>choice(n.id,n.title,first.id)).join('')}</select></label>
 <label>写入位置<select id="paragraph"></select></label><div class="pad" id="previous"></div>
 <label>改后内容<textarea rows="4" id="write">${E(text)}</textarea></label><p>将保留原文与出处。只在确认后写入。</p>`,
 '确认写入',()=>{
  if(!checkFresh(base))return
  const target=node($('#destination').value),p=target.parts.find(p=>p.id===$('#paragraph').value)
  const value=$('#write').value.trim()
  if(!value||p?.text===value)return notice('请先修改内容')
  change('已更新「'+clip(target.title,12)+'」',()=>{
   later(target)
   if(p)p.text=value;else target.parts.push(part(value))
   target.source=clone(rows)
   if(target.kind==='clip')target.kind='note'
   const link=g.edges.find(e=>e.from===source.id&&e.to===target.id)
   if(!link)g.edges.push(...linksFor(sel,target.id,true))
   sel=[{id:target.id}];anc=false;avoidOverlap(target)
  },{focus:true})
 },true)
 const drop=$('#paragraph')
 drop.onchange=()=>{
  const old=node($('#destination').value).parts.find(p=>p.id===drop.value)
  $('#previous').textContent=old?'原文　'+old.text:'写在最后一段之后'
 }
 $('#destination').onchange=()=>{
  drop.innerHTML=node($('#destination').value).parts.map((p,i)=>choice(p.id,(i+1)+'　'+clip(p.text,36),'')).join('')+choice('','另起一段','append')
  drop.onchange()
 }
 $('#destination').onchange()
}

let spaceHeld=false
function local(e){const r=world.getBoundingClientRect();return {x:e.clientX-r.x,y:e.clientY-r.y}}
const toWorld=p=>({x:(p.x-view.x)/view.z,y:(p.y-view.y)/view.z})
const textSelection=()=>root.getSelection?.()||window.getSelection()
function pickedText(){
 const s=textSelection()
 if(!s?.rangeCount||s.isCollapsed||!s.toString().trim())return null
 const r=s.getRangeAt(0),a=r.startContainer.parentElement?.closest('.part'),b=r.endContainer.parentElement?.closest('.part')
 if(!a||a!==b)return null
 const before=r.cloneRange();before.selectNodeContents(a);before.setEnd(r.startContainer,r.startOffset)
 return {id:a.closest('article').dataset.node,part:a.dataset.part,text:s.toString(),start:before.toString().length}
}
const line=(p,q)=>$('#thread').innerHTML=`<line x1="${p.x}" y1="${p.y}" x2="${q.x}" y2="${q.y}"/>`
function stopGesture(cancel=false){
 const t=gesture;gesture=null
 if(!t)return
 if(board.hasPointerCapture(t.pid))board.releasePointerCapture(t.pid)
 if(cancel&&t.before){g=t.before.g;view=t.before.view;paint()}
 $('#box').hidden=true;$('#thread').innerHTML='';world.classList.remove('drawing')
 all('.hot').forEach(x=>x.classList.remove('hot'))
}
on(board,'pointerdown',e=>{
 if(inline&&inline.edit.contains(e.target))return
 if(!dialog.hidden){hide();return}
 if(e.target.closest('[data-cmd]')||e.button===2)return
 if(!pop.hidden){hide();return}
 if(!e.target.closest('.part'))board.focus({preventScroll:true})
 const el=e.target.closest('[data-node]'),a=e.target.closest('[data-group]'),id=el?.dataset.node,p=local(e)
 const edge=e.target.closest('[data-edge]')?.dataset.edge
 const plus=e.ctrlKey||e.metaKey||e.shiftKey
 const type=e.button===1||spaceHeld||tool==='pan'?'pan':tool==='knife'?'knife':edge?'edge':
 e.target.closest('.port')?'link':e.target.closest('.part')&&!plus?'text':el||a?'move':'box'
 if(type!=='text'){e.preventDefault();textSelection()?.removeAllRanges();if(type!=='move')board.setPointerCapture(e.pointerId)}
 const list=a?members(g.groups.find(x=>x.id===a.dataset.group)):id&&picked().some(n=>n.id===id)?picked():id?[node(id)]:[]
 gesture={type,p,pid:e.pointerId,id,edge,plus,group:a?.dataset.group,part:e.target.closest('.part')?.dataset.part,reverse:e.target.matches('.in'),initial:{...view},
  origins:list.map(n=>({n,x:n.x,y:n.y})),moved:false,before:type==='move'?record():null}
 if(type==='link')world.classList.add('drawing')
})
on(board,'pointermove',e=>{
 const t=gesture;if(!t||e.pointerId!==t.pid||t.type==='text')return
 const q=local(e),p=t.p,dx=q.x-p.x,dy=q.y-p.y
 if(!t.moved&&Math.hypot(dx,dy)<4)return
 if(!t.moved&&t.type==='move'&&e.buttons)board.setPointerCapture(t.pid)
 t.moved=true
 if(t.type==='pan'){view.x=t.initial.x+dx;view.y=t.initial.y+dy;transform()}
 if(t.type==='move'){
  for(const {x,y,n} of t.origins){
   n.x=x+dx/view.z;n.y=y+dy/view.z
   const el=elOf(n);if(el)el.style.transform=`translate(${n.x}px,${n.y}px)`
  }
  for(const a of g.groups){
   const el=$('[data-group="'+a.id+'"]')
   if(el)el.outerHTML=cluster(a)
  }
  draw()
 }
 if(t.type==='knife'||t.type==='link')line(p,q)
 if(t.type==='knife'){
  const a=toWorld(p),b=toWorld(q)
  t.hits=[...endpoints].filter(([,pts])=>Logic.intersect(a.x,a.y,b.x,b.y,pts)).map(([id])=>id)
  all('.link').forEach(el=>el.classList.toggle('hot',t.hits.includes(el.dataset.edge)))
 }
 if(t.type==='box'){
  const box=$('#box');box.hidden=false
  const x=Math.min(p.x,q.x),y=Math.min(p.y,q.y)
  Object.assign(box.style,{left:x+'px',top:y+'px',width:Math.abs(dx)+'px',height:Math.abs(dy)+'px'})
  const r=box.getBoundingClientRect()
  const inside=el=>{const v=el.getBoundingClientRect();return r.left<v.right&&r.right>v.left&&r.top<v.bottom&&r.bottom>v.top}
  t.items=[]
  for(const n of g.nodes){
   const el=elOf(n);if(!el||!inside(el))continue
   const parts=all('#cell-'+n.id+' .part').filter(inside)
   if(!inside(el.querySelector('h2'))&&parts.length)t.items.push(...parts.map(c=>({id:n.id,part:c.dataset.part})))
   else t.items.push({id:n.id})
  }
  for(const a of g.groups)if(a.folded&&inside($('[data-group="'+a.id+'"]')))t.items.push(...a.members.map(id=>({id})))
  all('.cell').forEach(el=>el.classList.toggle('selected',t.items.some(x=>x.id===el.dataset.node)))
 }
})
function toggleEdges(ids){
 if(!ids?.length)return
 visited=true
 const connected=g.edges.filter(e=>ids.includes(e.id))
 const cut=connected.some(e=>!e.cut)
 const from=resolve().length
 change('',()=>connected.forEach(e=>e.cut=cut))
 const to=resolve().length
 notice((cut?'已断开':'已接回')+(from===to?' · 现有正文保留':' · 本次带上 '+to+' 条'),'undo','撤销')
}
on(window,'pointerup',e=>{
 const t=gesture;if(!t||e.pointerId!==t.pid)return
 const q=local(e);stopGesture()
 if(t.type==='pan'){save();return}
 if(t.type==='edge'){toggleEdges([t.edge]);return}
 if(t.type==='knife'){toggleEdges(t.hits||[t.edge].filter(Boolean));tool='pick';controls();return}
 if(t.type==='link'){
  const end=root.elementFromPoint(e.clientX,e.clientY)?.closest('[data-node]')?.dataset.node
  if(t.moved&&end&&t.id!==end){
   const [a,b]=t.reverse?[end,t.id]:[t.id,end]
   const edge=g.edges.find(x=>x.from===a&&x.to===b)
   if(edge)return edge.cut?toggleEdges([edge.id]):notice('已有这个方向的连线')
   const reverse=g.nodes.indexOf(node(a))>g.nodes.indexOf(node(b))
   const connect=()=>change(reverse?'已加入新引用':'已接入上文',()=>{
    if(reverse)later(node(b))
    g.edges.push(wire(a,b,{shallow:reverse}));sel=[{id:b}];anc=true
   })
   if(reverse)flow('给早先的笔记补充引用？','<p>给「'+E(node(b).title)+'」保留一个新版本。下次提问只补入「'+E(node(a).title)+'」这一条，不继续引入它的上文。原有方向的线会保留。</p>','添加引用',connect)
   else connect()
  }else{select([{id:t.id}]);input.focus()}
  return
 }
 if(t.type==='box'){
  const items=t.items||[]
  select(t.plus?sel.filter(s=>!items.some(x=>x.id===s.id)).concat(items):items,false);return
 }
 if(t.type==='text'){
  const chosen=pickedText()
  if(chosen)return select([chosen],false)
  if(!t.id||Math.hypot(q.x-t.p.x,q.y-t.p.y)>5)return
 }
 if(t.type==='move'&&t.moved){
  undo.push(t.before);if(undo.length>40)undo.shift();redo=[];revision++;paint();save();return
 }
 if(t.group){select(t.origins.map(({n})=>({id:n.id})),false);return}
 if(t.id&&view.z<.55){jump(t.id);return}
 if(t.id)addItem({id:t.id,...(t.part?{part:t.part}:{})},t.plus)
})
on(board,'pointercancel',()=>stopGesture(true))
on(board,'dblclick',e=>{
 if(e.target.closest('button,[data-edge]'))return
 const el=e.target.closest('article')
 if(el){select([{id:el.dataset.node,part:e.target.closest('.part')?.dataset.part}]);inlineEdit(node(el.dataset.node),e.target.closest('.part')?.dataset.part,e.target.matches('.attribute')?'label':'text')}
 else if(!e.target.closest('.group')){select([]);editNode(null,toWorld(local(e)))}
})
on(board,'contextmenu',e=>{
 e.preventDefault()
 const id=e.target.closest('article')?.dataset.node
 if(id){select([{id}]);nodeMenu(id,local(e))}else quick(local(e))
})
on(board,'wheel',e=>{
 if(e.target.closest('.content')?.scrollHeight>e.target.closest('.content')?.clientHeight&&!e.ctrlKey)return
 e.preventDefault()
 const p=local(e)
 if(e.shiftKey||Math.abs(e.deltaX)>2){view.x-=e.deltaX||e.deltaY;view.y-=e.deltaX?e.deltaY:0;transform()}
 else zoom(view.z*Math.exp(-Math.max(-160,Math.min(160,e.deltaY))*.0018),p.x,p.y)
},{passive:false})
on(root,'keydown',e=>{
 if(e.isComposing)return
 if(inline){if(e.key==='Escape'||e.key==='Enter'&&!e.shiftKey){e.preventDefault();e.stopImmediatePropagation();finishEdit(e.key==='Escape')}return}
 const field=e.target.matches('textarea,input,select'),mod=e.ctrlKey||e.metaKey
 if(e.key==='Escape'){
  e.preventDefault();e.stopPropagation()
  if(!dialog.hidden||!pop.hidden)hide()
  else if(gesture)stopGesture(true)
  else if(busy)busy.abort()
  else if(tool!=='pick'){tool='pick';controls()}
  else if(prior)backView()
  else if(sel.length)select([])
  else if(host)leaveCanvas()
  return
 }
 if(!dialog.hidden||field)return
 if(e.code==='Space'){spaceHeld=true;e.preventDefault()}
 if(mod&&e.key.toLowerCase()==='z'){e.preventDefault();travel(!e.shiftKey)}
 if(mod&&e.key.toLowerCase()==='k'){e.preventDefault();findNode()}
 if(e.key==='Delete'&&sel.length)removeSelected()
 if(e.key==='f'&&!mod){prior=locationRecord();fit()}
 if(e.key==='Enter'&&e.target.dataset.node){select([{id:e.target.dataset.node}]);input.focus()}
})
on(window,'keyup',e=>{if(e.code==='Space')spaceHeld=false})

let frame=0
function ready(){
 cancelAnimationFrame(frame)
 frame=requestAnimationFrame(()=>{
  if(world.clientWidth&&cold){
   cold=false;lastSize={w:world.clientWidth,h:world.clientHeight}
   if(!restored){
    fit()
    if(!isOpening()&&(world.clientWidth<650||view.z<.55))center(rect(g.nodes[3]||g.nodes[0]||{x:0,y:0}),Math.min(.92,(world.clientWidth-50)/W))
   }
  }
 })
}
function receive(it){
 if(!loaded){readyItem=it;return}
 if(!it?.text?.trim())return notice('没有读到原文，可以粘贴进输入框')
 if(!dialog.hidden||busy)return notice('请先处理当前修改，再摘录原文')
 const text=it.text.trim()
 const old=g.example||!g.nodes.length
 const parent=old?null:picked()[0]
 const previous=g.example?'这条摘录会放到一张新画布，示例可以随时重新打开。':'只保留你确认的文字。'
 flow('从 dsh 摘录',`<p>${previous}</p>${parent?'<label>加入方式<select id="branch"><option value="free">单独放置</option><option value="wire">接在「'+E(clip(parent.title))+'」之后</option></select></label>':''}<label>摘录<textarea id="excerpt" rows="5">${E(text)}</textarea></label>`,'放到画布',()=>{
  const value=$('#excerpt').value.trim(),connect=$('#branch')?.value==='wire'
  if(!value)return notice('摘录不能为空')
  change('已加入摘录',()=>{
   if(old){g=blank();sel=[];g.title='会话摘录';mode='ask'}
   const {x,y}=old?{x:0,y:0}:nextPoint()
   const n=cell(clip(value.split(/[，。！？\n]/u)[0]||value,18),'clip',[part(value,'quote')],x,y)
   if(it.messageId)n.messageId=it.messageId
   n.original=text;g.nodes.push(n);if(connect)g.edges.push(wire(parent.id,n.id,{shallow:!anc}));sel=[{id:n.id}];anc=true
  },{fit:old,focus:!old})
 })
}
let lastSize
const resize=new ResizeObserver(()=>{
 const w=world.clientWidth,h=world.clientHeight
 if(cold||!w)return
 if(lastSize&&lastSize.w===w&&lastSize.h===h)return
 if(lastSize){
  if(isOpening())fit()
  else if(w<760&&picked().length)center(edgeRect(picked()[0]),Math.min(.95,(w-44)/W))
  else if(!g.nodes.length||g.example&&!undo.length)fit()
  else{view.x+=(w-lastSize.w)/2;view.y+=(h-lastSize.h)/2;transform()}
 }
 lastSize={w,h}
})
resize.observe(world)
on(window,'pagehide',flush)
if(host){world.classList.add('loading');loadSpace()}else paint()
return {show:ready,receive,destroy(){cancelAnimationFrame(frame);clearTimeout(timer);flush();owned.abort();resize.disconnect();clearTimeout(flashTimer);busy?.abort();root.replaceChildren()}}
}

      return startCanvas(container,connection)
    }

    // Observe the host's own sidebar without adding navigation or another tab.
    function Sidebar({wide,children}){
      const ref=useRef(null);
      useLayoutEffect(()=>{
        const state={wide,column:ref.current?.closest('[data-slot="sidebar"]')?.firstElementChild};
        sidebar=state;
        return ()=>{if(sidebar===state)sidebar=null}
      },[wide]);
      return h('div',{style:{display:'contents'}},h('i',{ref,hidden:true}),children)
    }
    function fold(){
      if(!sidebar?.wide||window.innerWidth<1024)return;
      const width=sidebar.column?.offsetWidth;
      if(!(width>=264&&width<=420))return;
      const layout=api.layout;
      if(!layout.panels?.setSidebar&&width!==280)return;
      layout.toggleSidebar();
      return ()=>{
        // setSidebar writes the saved desktop width even when the viewport has narrowed.
        if(layout.panels?.setSidebar)layout.panels.setSidebar(width);
        else if(!sidebar?.wide&&window.innerWidth>=1024)layout.toggleSidebar()
      }
    }
    function Frame({children}){
      const [request,setRequest]=useState(null);
      const stage=useRef(null),control=useRef(null);
      if(!control.current)control.current={
        matches(sid){
          const owner=stage.current?.closest('[data-conversation-session]');
          return !!stage.current?.isConnected&&(!owner||owner.dataset.conversationSession===sid)
        },
        open(sessionId,opener,item){
          if(!sessionId||!this.matches(sessionId)||this.active)return false;
          const binding=api.sessions.binding(sessionId);
          if(!binding)return false;
          this.active={sessionId,binding,opener,item};
          setRequest(this.active);
          return true
        },
        close(req,after){
          if(this.active!==req)return;
          this.active=null;
          setRequest(null);
          requestAnimationFrame(()=>{
            if(this.active||!this.matches(req.sessionId)||api.sessions.binding(req.sessionId)!==req.binding)return;
            if(after){after();return}
            const target=req.opener?.isConnected?req.opener:this.entry;
            target?.focus({preventScroll:true})
          })
        },
        reset(){this.active=null;setRequest(null)}
      };
      const frame=control.current;
      useLayoutEffect(()=>{
        if(!request)return;
        const owner=stage.current.closest('[data-conversation-content]');
        const changed=()=>{if(owner&&owner.dataset.conversationSession!==request.sessionId)frame.reset()};
        const observer=owner&&new MutationObserver(changed);
        if(owner)observer.observe(owner,{attributes:true,attributeFilter:['data-conversation-session']});
        const restore=fold();
        return ()=>{observer?.disconnect();restore?.()}
      },[request]);
      const live=!!request;
      // Keep the original composer mounted and the source messages measurable.
      return h(FrameContext.Provider,{value:frame},
        h('div',{ref:stage,'data-gb-stage':live?'canvas':'off',style:live?
          {position:'relative',isolation:'isolate',display:'flex',flex:1,minWidth:0,minHeight:0,overflow:'hidden'}:{display:'contents'}},
          h('div',{'aria-hidden':live||undefined,style:live?
            {position:'absolute',inset:0,visibility:'hidden',pointerEvents:'none',display:'flex',flexDirection:'column',overflow:'hidden'}:
            {display:'contents'}},children),
          live&&h(Canvas,{frame,request,key:request.sessionId})))
    }
    function Entry({sessionId}){
      const frame=useContext(FrameContext),ref=useRef(null);
      useLayoutEffect(()=>{
        if(!frame||!sessionId)return;
        if(frame.active&&frame.active.sessionId!==sessionId)frame.reset();
        frame.entry=ref.current;frames.set(sessionId,frame);
        return ()=>{if(frames.get(sessionId)===frame)frames.delete(sessionId)}
      },[sessionId,frame]);
      if(!sessionId||!frame)return null;
      return h('button',{type:'button',ref,'data-gb-entry':'',title:'打开 GitBrain 画布',style:action,
        onClick:e=>frame.open(sessionId,e.currentTarget)},
        h('svg',{width:17,height:17,fill:'none',viewBox:'0 0 20 20',stroke:'currentColor',strokeWidth:1.5,'aria-hidden':true},
          h('path',{d:'M6 6l7 2M6 14l7-4'}),
          ...[[4,5],[15.5,9],[4,15]].map(([cx,cy])=>h('circle',{key:cy,cx,cy,r:2.5}))),
        '画布')
    }
    function Pick({sessionId,readText,clearSelection,dismiss}){
      const owner=useContext(FrameContext);
      return h('button',{type:'button',style:action,'data-gb-pick':'',onPointerDown:e=>e.preventDefault(),
        onClick:()=>{
          const text=readText(),frame=owner||frames.get(sessionId);
          if(text?.trim()&&frame?.open(sessionId,frame.entry,{text}))clearSelection();
          dismiss()
        }},'放到画布')
    }
    function Reply({sessionId,messageId}){
      const owner=useContext(FrameContext),ref=useRef(null),[failed,warn]=useState(false);
      const key=JSON.stringify([sessionId,messageId]);
      useLayoutEffect(()=>{
        if(!messageId)return;
        const el=ref.current;
        anchors.set(key,el);
        return ()=>{if(anchors.get(key)===el)anchors.delete(key)}
      },[key]);
      if(!messageId)return null;
      function take(){
        const frame=owner||frames.get(sessionId);
        let text='';
        try{
          const binding=api.sessions.binding(sessionId);
          const chat=api.uiConversation.binding(binding).snapshot.getSnapshot().views.get('chat');
          for(const node of chat.nodes.values()){
            if(node.kind!=='turn-tail'||node.data.closing?.finalNode?.messageId!==messageId)continue;
            text=node.data.closing.blocks.filter(b=>b.kind==='text').map(b=>b.text).join('');
            break
          }
        }catch{/* An expired message can still be selected manually. */}
        warn(!text.trim()||!frame?.open(sessionId,ref.current,{text,messageId}))
      }
      return h('button',{ref,type:'button',style:action,'data-gb-reply':'',title:'把这条回答放到画布',onClick:take,
        onBlur:()=>warn(false)},failed?'请选中原文再试':'放到画布')
    }
    function Canvas({frame,request}){
      const ref=useRef(null);
      useLayoutEffect(()=>{
        const el=ref.current,root=el.shadowRoot||el.attachShadow({mode:'open'});
        const {sessionId,binding,item}=request;
        let app,restoreFocus;
        const current=()=>frame.active===request&&frame.matches(sessionId)&&binding===api.sessions.binding(sessionId);
        function close(){frame.close(request,restoreFocus)}
        function escape(e){
          if(e.key!=='Escape'||e.defaultPrevented||e.isComposing||e.repeat||root.querySelector('#flow:not([hidden])'))return;
          e.preventDefault();e.stopPropagation();close()
        }
        function append(text){
          try{
            if(!text?.trim()||!current())return false;
            const scope=api.sessions.scope(sessionId),input=scope?.get('conversation')?.input;
            if(!input||input.requestDraftInitialization(binding,{prompt:text,whenDraftExists:'append'})!=='applied')return false;
            restoreFocus=()=>input.for?.(scope)?.focus?.();
            return true
          }catch{return false}
        }
        function locate(messageId){
          const anchor=anchors.get(JSON.stringify([sessionId,messageId]));
          if(!current()||!anchor?.isConnected)return false;
          frame.close(request,()=>{
            if(!anchor.isConnected)return;
            anchor.scrollIntoView({block:'center'});anchor.focus({preventScroll:true})
          });
          return true
        }
        try{
          app=mountCanvas(root,{sessionId,close,append,locate,bridge:createBridge(api)});
          app.show();
          if(item)app.receive(item);
          if(!root.activeElement)el.focus({preventScroll:true})
        }catch(err){
          console.error('GitBrain canvas failed to open',err?.name);
          const back=document.createElement('button');
          back.type='button';back.textContent='画布暂时无法打开，返回对话';
          Object.assign(back.style,action,{margin:'24px'});
          back.onclick=close;
          root.replaceChildren(back);back.focus()
        }
        // Local gestures (a draft, a selection or the cut tool) get Escape first.
        root.addEventListener('keydown',escape);
        return ()=>{
          root.removeEventListener('keydown',escape);
          try{app?.destroy()}finally{root.replaceChildren()}
        }
      },[frame,request]);
      return h('div',{ref,tabIndex:-1,'data-gitbrain':'canvas',style:{
        display:'block',position:'absolute',inset:0,overflow:'hidden',outline:'none',width:'100%',height:'100%'
      }})
    }
    return {
      inject:['slots','sessions','uiConversation','layout','connection'],
      apply(ctx){
        api=ctx;
        for(const [name,order,component] of [
          ['sidebar.session.action',110,Sidebar],
          ['conversation.hero.frame',90,Frame],
          ['conversation.input.left',40,Entry],
          ['conversation.chat.selection-actions',100,Pick],
          ['conversation.chat.assistant-actions',20,Reply]
        ])ctx.slots.inject(name,()=>ctx.slots.register({name,id,order},component))
      }
    }
  }
});
