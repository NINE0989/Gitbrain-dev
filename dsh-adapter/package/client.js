// Only explicit user actions can copy selected text or one completed reply.
window.__ModuleLoader__.load({
  id: "dsh-gitbrain-prototype",
  factory(require) {
    const {createElement:h,useRef,useState,useContext,createContext,useLayoutEffect}=require('react');
    const id="dsh-gitbrain-prototype",kind='gitbrain-prototype';
    const seat='sidebar.right.pane.tab',frameSeat='conversation.hero.frame',entrySeat='conversation.input.left';
    const selectionSeat='conversation.chat.selection-actions',replySeat='conversation.chat.assistant-actions';
    const FrameContext=createContext(null);
    const mounted=new Map(), pending=new Map(), frames=new Map(), anchors=new Map();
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

    let api;
    const actionStyle={display:'inline-flex',alignItems:'center',gap:5,padding:'5px 8px',borderRadius:9,
      color:'var(--dsw-alias-label-primary)',background:'transparent',border:'none',fontSize:13,cursor:'pointer'};
    function open(sessionId,item){
      const view=frames.get(sessionId);
      if(item)pending.set(sessionId,item);
      if(view){view.bind(sessionId);view.mode(item||view.blank===false?'pair':'paper')}
      else api.sidebarRight.openTab(kind);
      const surface=mounted.get(sessionId);
      if(item&&surface){pending.delete(sessionId);surface.receive(item)}
      else if(item)setTimeout(()=>{if(pending.get(sessionId)===item)pending.delete(sessionId)},15000)
    }
    let sidebarWide, column, originalWidth, restoreAfterResize;
    const isDesktop=()=>innerWidth>=1024;
    function restoreNavigation(){
      if(originalWidth==null)return;
      if(!isDesktop()){
        if(!restoreAfterResize){
          restoreAfterResize=()=>{if(isDesktop())requestAnimationFrame(()=>requestAnimationFrame(restoreNavigation))};
          window.addEventListener('resize',restoreAfterResize)
        }
        return
      }
      if(restoreAfterResize)window.removeEventListener('resize',restoreAfterResize);
      restoreAfterResize=null;
      const width=originalWidth;originalWidth=null;
      if(width>0){
        if(api.layout.panels?.setSidebar)api.layout.panels.setSidebar(width);
        else if(!sidebarWide)api.layout.toggleSidebar()
      }else if(sidebarWide)api.layout.toggleSidebar()
    }
    function foldNavigation(){
      if(!isDesktop()||sidebarWide==null||originalWidth!=null)return;
      const width=sidebarWide?column?.offsetWidth:0;
      if(sidebarWide&&!(width>=264&&width<=420))return;
      if(width&&width!==280&&!api.layout.panels?.setSidebar)return;
      originalWidth=width;
      if(width)api.layout.toggleSidebar()
    }
    function expandNavigation(){
      if(!sidebarWide)api.layout.toggleSidebar()
    }
    // The shell owns the column. Only display notes for the visible session.
    const listeners=new Set();
    let navigation=null;
    function publish(next){
      navigation=next;
      for(const notify of listeners)notify(next)
    }
    function Sidebar({children,wide}){
      const [nav,update]=useState(navigation);
      useLayoutEffect(()=>{listeners.add(update);update(navigation);return ()=>listeners.delete(update)},[]);
      const rail=useRef(null);
      useLayoutEffect(()=>{
        sidebarWide=wide;
        column=rail.current?.closest('[data-slot="sidebar"]')?.firstElementChild;
        if(wide&&nav&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
          const rows=rail.current?.querySelectorAll('[data-gb-library] button')||[];
          rows.forEach((el,i)=>el.animate([{opacity:0,transform:'translateX(-18px)'},{opacity:1,transform:'none'}],
            {duration:250,delay:50+Math.min(i,7)*35,fill:'backwards',easing:'cubic-bezier(.2,.85,.25,1)'}))
        }
      },[wide,!!nav]);
      const marker=h('i',{ref:rail,hidden:true});
      if(!nav)return h('div',{style:{display:'contents'}},marker,children);
      if(!wide)return h('div',{style:{display:'contents'}},marker,children,
        h('button',{type:'button','data-gb-expand':'',onClick:expandNavigation,title:'展开 dsh 和笔记库','aria-label':'展开 dsh 和笔记库',
          style:{...actionStyle,width:36,height:36,justifyContent:'center',background:'rgba(96,143,245,.17)',color:'var(--dsw-alias-label-primary)'}},
          h('svg',{width:19,height:19,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor',strokeWidth:1.6},
            h('path',{d:'m4 5 5 5-5 5m7-10 5 5-5 5'}))))
      const color='var(--dsw-alias-label-secondary)',blend='var(--dsw-alias-fill-tertiary,rgba(133,146,162,.14))';
      const row={...actionStyle,width:'100%',textAlign:'left',padding:'7px 9px',fontSize:13.5,minHeight:32};
      function click(cmd){
        const sid=api.sidebarRight.mounted?.getSnapshot?.();
        if(navigation!==nav||sid!==undefined&&sid!==nav.sessionId)return;
        mounted.get(nav.sessionId)?.navigate(cmd)
      }
      return h('div',{'data-gb-library':'',style:{display:'flex',flexDirection:'column',minWidth:0,width:'100%',gap:4}},
        h('div',{style:{display:'flex',alignItems:'center'}},marker,children),
        h('div',{style:{display:'flex',alignItems:'center',marginTop:9}},
          h('button',{type:'button',title:'打开笔记库',onClick:()=>click('left'),style:{...row,fontWeight:600,gap:8}},
            h('svg',{viewBox:'0 0 20 20',width:17,height:17,fill:'none',stroke:'var(--dsw-alias-label-primary)',strokeWidth:1.6,'aria-hidden':true},
              h('path',{d:'M4 6v2C4 13 10 10 10 14M16 6v2C16 13 10 10 10 14'}),
              ...[[4,4],[16,4],[10,16]].map(([cx,cy])=>h('circle',{key:cx,cx,cy,r:2}))),
            'GitBrain',h('span',{style:{color,fontSize:12,fontWeight:400,marginLeft:3}},'笔记库')),
          h('button',{type:'button',title:'新建笔记','aria-label':'新建笔记',onClick:()=>click('new'),style:{...actionStyle,padding:'1px 8px',fontSize:18}},'+')),
        h('div',{style:{maxHeight:'min(19vh,180px)',overflowY:'auto',scrollbarWidth:'thin'}},
          ...nav.docs.map(d=>h('button',{type:'button',key:d.id,onClick:()=>click('doc:'+d.id),
            style:{...row,background:d.active?blend:'transparent',paddingLeft:15,gap:10,color:d.active?'var(--dsw-alias-label-primary)':color},
            'aria-current':d.active?'page':undefined,title:d.title},
            h('span',{style:{display:'inline-block',width:6,height:6,flexShrink:0,borderRadius:6,background:d.pending?'#d29b45':d.active?'#669bff':'transparent'}}),
            h('span',{style:{overflow:'hidden',whiteSpace:'nowrap',textOverflow:'ellipsis'}},d.title),
            d.pending?h('span',{style:{marginLeft:'auto',fontSize:11,flexShrink:0}},'待审'):null))),
        h('div',{style:{margin:'7px 6px 4px',borderBottom:'1px solid var(--dsw-alias-border-l2)'}}))
    }
    function Frame({children}){
      const [sid,bind]=useState(''), [mode,setMode]=useState('off');
      const controller=useRef(null);
      if(!controller.current)controller.current={mode:setMode,bind};
      const stage=useRef(null);
      const [vertical,stack]=useState(false);
      useLayoutEffect(()=>{
        const el=stage.current;
        if(!el||mode!=='pair')return;
        const resize=new ResizeObserver(entries=>stack(entries[0].contentRect.width<830));
        resize.observe(el);
        return ()=>resize.disconnect()
      },[mode]);
      const live=!!sid&&mode!=='off',pair=live&&mode==='pair';
      useLayoutEffect(()=>{
        if(!live)return;
        foldNavigation();
        return restoreNavigation
      },[live]);
      // Keep the real chat and composer mounted while changing the view.
      return h(FrameContext.Provider,{value:controller.current},
        h('div',{'data-gb-stage':mode,ref:stage,style:live?{display:'flex',flexDirection:pair&&vertical?'column':'row',flex:1,minWidth:0,minHeight:0,position:'relative',isolation:'isolate',overflow:'hidden'}:{display:'contents'}},
          h('div',{style:!live?{display:'contents'}:pair?{display:'flex',flex:vertical?'1 1 38%':'1 1 46%',minWidth:0,minHeight:0,position:'relative',overflow:'hidden'}:{display:'none'}},children),
          sid&&h('div',{style:{display:live?'block':'none',flex:vertical?'1 1 62%':'1 1 54%',minWidth:0,minHeight:0,borderTop:pair&&vertical?'1px solid var(--dsw-alias-border-l2)':'none',borderLeft:pair&&!vertical?'1px solid var(--dsw-alias-border-l2)':'none'}},
            h(Notebook,{sessionId:sid,key:sid,frame:controller.current,mode}))))
    }
    function Entry({sessionId,useSession}){
      const blank=useSession(snapshot=>snapshot?.blank);
      const frame=useContext(FrameContext);
      useLayoutEffect(()=>{
        if(!frame||!sessionId)return;
        frame.blank=blank;
        frames.set(sessionId,frame);
        if(frame.session&&frame.session!==sessionId)frame.mode('off');
        frame.session=sessionId;
        frame.bind(old=>old===sessionId?old:'');
        return ()=>{if(frames.get(sessionId)===frame){frames.delete(sessionId);if(navigation?.sessionId===sessionId)publish(null)}}
      },[sessionId,frame,blank]);
      if(!sessionId)return null;
      return h('button',{type:'button','data-gb-entry':'',title:'GitBrain · 把有用的回答记成笔记',
        style:actionStyle,onClick:e=>{if(frame)frame.opener=e.currentTarget;open(sessionId)}},
        h('svg',{viewBox:'0 0 20 20',width:17,height:17,fill:'none',stroke:'currentColor',strokeWidth:1.6,'aria-hidden':true},
          h('path',{d:'M4 5.5v3C4 13 10 10 10 15M16 5.5v3C16 13 10 10 10 15'}),
          ...[[4,4],[16,4],[10,16]].map(([cx,cy])=>h('circle',{key:cx,cx,cy,r:2.3}))), 'GitBrain')
    }
    function Pick({sessionId,readText,clearSelection,dismiss}) {
      return h('button',{type:'button',style:actionStyle,onPointerDown:e=>e.preventDefault(),onClick:()=>{
        const text=readText();
        if(text?.trim()){open(sessionId,{text,source:'选中原文'});clearSelection()}
        dismiss()
      }},'摘到笔记')
    }
    function Reply({sessionId,messageId}){
      const ref=useRef(null),key=sessionId+'/'+messageId;
      useLayoutEffect(()=>{
        if(!messageId)return;
        const element=ref.current;
        anchors.set(key,element);
        return ()=>{if(anchors.get(key)===element)anchors.delete(key)}
      },[key]);
      function quote(){
        let text='';
        try{
          const binding=api.sessions.binding(sessionId);
          const chat=api.uiConversation.binding(binding).snapshot.getSnapshot().views.get('chat');
          const answer=Array.from(chat?.nodes.values()||[]).find(n=>n.kind==='turn-tail'&&messageId&&n.data.closing?.finalNode?.messageId===messageId);
          text=answer?.data.closing.blocks.filter(b=>b.kind==='text').map(b=>b.text).join('')||''
        }catch{/* Older clients can still paste a quote. */}
        open(sessionId,{text,source:text?'回答原文':'手动粘贴',messageId:text?messageId:undefined})
      }
      return h('button',{ref,type:'button',title:'预览这条回答，可只取一句',style:actionStyle,onClick:quote},'摘到笔记')
    }
    function mount(host){
      host.root.innerHTML="<style>*{box-sizing:border-box}\n:host{--blue:#554fdf;--blue2:#4543c9;--pale:#edeeff;--soft:#f5f6fc;--ink:#222638;--gray:#666e82;--line:#e6e8f1;--rail:#f7f8fc;--shadow:0 14px 45px #21336212,0 3px 9px #1726540b;font:14px/1.55 Inter,\"Segoe UI\",\"PingFang SC\",\"Microsoft YaHei\",sans-serif;color:var(--ink);-webkit-font-smoothing:antialiased}\nbody,html,#app{height:100dvh;overflow:hidden;margin:0;background:white}\n[hidden]{display:none!important}button,input,select,textarea{font:inherit;color:inherit}button{cursor:pointer;background:none;border:0;padding:0;text-align:left}a,.link{color:var(--blue)}button:disabled{opacity:.48;cursor:default}button:focus-visible,[tabindex]:focus-visible,input:focus,select:focus,textarea:focus{outline:2px solid #817ffa;outline-offset:2px}button{transition:background .14s,box-shadow .14s,transform .14s,color .14s}button:active:not(:disabled){transform:translateY(1px)}.ic{vertical-align:middle;flex-shrink:0}p,h1,h2,h3,h4{margin:0}h1{font-size:clamp(29px,2.52vw,40px);letter-spacing:-1.25px;line-height:1.32;font-weight:700;color:#171c30;cursor:text;overflow-wrap:anywhere}h2{font-size:18px}h3{font-size:17px;line-height:1.52}h4{font-size:14px;margin:12px 0 6px}small,.hint,time{font-size:12px;color:var(--gray);font-weight:400}.hint{line-height:1.75}\n*{scrollbar-width:thin;scrollbar-color:#d6d9e8 transparent}::selection{background:#dce5ff}input:not([type=\"checkbox\"]),textarea,select{border:1px solid #dfe2eb;border-radius:9px;padding:10px 12px;width:100%;background:white;min-width:0}textarea{resize:vertical;line-height:1.75;display:block}input[type=\"checkbox\"]{width:16px;height:16px;accent-color:var(--blue);vertical-align:middle;flex:none;margin:0 7px 0 0}label{cursor:pointer}label input:not([type=\"checkbox\"]),label select{margin-top:7px}\n.grow{flex:1}.btn,.hrow,.brand,.profile,.newrow,header,.crumb,.metadata,.dock,.section,.grtop,.asideHeader,.treeHead,.figtitle,.figtitle span,.figfoot,.figfoot span,.answerTools,.notice,.selectionbar,.mhead,.mfoot,.result,.chips,.segments{display:flex;align-items:center;gap:8px}.btn{font-size:13px;height:34px;min-width:32px;padding:0 11px;border:1px solid transparent;border-radius:8px;justify-content:center;white-space:nowrap;line-height:1.1;font-weight:500;flex-shrink:0}.btn:hover:not(:disabled),.menulist button:hover,.result:hover,.docitem:hover,.timeline button:hover,.profile:hover,.twig:hover{background:#eff0f7}.btn.square{width:32px;height:32px;color:#666e82;gap:0;padding:0}.btn.primary,.newrow{color:white;background:var(--blue);box-shadow:0 2px 3px #4f51d322,inset 0 1px #ffffff20}.btn.primary:hover:not(:disabled){background:var(--blue2)}.btn.outline{border-color:#dce0ea;box-shadow:0 1px 2px #11225106;background:white}.btn.active,.btn.link:hover:not(:disabled),.btn.active:hover:not(:disabled),.btn.square:hover{color:var(--blue2);background:var(--pale)}.btn.link{color:var(--blue2)}.btn.light,.light{color:#71788e}.btn.amber,.amber{color:#995d0a}.btn.danger{color:#bf3647}.wrap,.chips,.segments{flex-wrap:wrap}.line{border-top:1px solid var(--line);margin:19px 6px}.divider,.sep{height:16px;width:1px;background:var(--line);margin:0 6px}\n#app,main,.layout,.center,#nav,.navbody,#explore{display:flex;min-width:0;min-height:0}\nmain,.layout,.center,.navbody{flex:1}main,.center,#nav,.navbody,#explore{flex-direction:column}\n#nav{width:232px;background:var(--rail);border-right:1px solid var(--line);flex-shrink:0}\n.brand{height:72px;padding:0 15px 0 21px;gap:10px;flex:none}.brand b{font-size:21px;letter-spacing:-.85px;font-weight:750}.brand .ic{width:18px;height:18px}\n.navbody{padding:10px 15px 12px}.newrow{border-radius:10px;gap:0;padding:2px}.newrow .btn{flex:1;font-size:14px;font-weight:600;justify-content:flex-start;padding-left:13px;box-shadow:none}.newrow .btn.square{flex:none;width:37px;padding:0;justify-content:center;color:white}.newrow:after{content:\"\";order:1;width:1px;height:18px;background:#ffffff45}.newrow button:last-child{order:2}\n.search.btn{padding:0 12px;height:39px;color:#61687c;font-size:14px;justify-content:flex-start;margin:7px 0 17px}kbd{margin-left:auto;font:11px \"Segoe UI\",sans-serif;color:#767e93;border:1px solid #dfe3ed;border-radius:5px;padding:2px 5px}\n.nscroll{overflow:auto;flex:1;scrollbar-width:none}.section{color:#777e93;font-weight:600;font-size:12px;padding:6px 10px;margin-bottom:6px}.section span{margin-left:auto;font-size:11px}.docitem{display:flex;align-items:center;min-height:41px;border-radius:9px;margin:3px 0}.docitem button:first-child{min-width:0;display:flex;align-items:center;gap:10px;flex:1;height:40px;padding:0 6px 0 11px}.docitem button span:last-child,.crumbtitle,.twig span,.result span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.docitem .btn{width:25px;min-width:25px;opacity:0;margin-right:4px}.docitem:hover .btn,.docitem:focus-within .btn,.docitem.selected .btn{opacity:1}.docitem.selected{color:#4949c6;background:#e8eafe;font-weight:600}\n.file{color:#7c879c}.file.attention{color:#5757dc}.file.formula{color:#ca8522}.file.layers{color:#188f99}.file.prob{color:#9564d2}.historytitle{width:100%;color:#5f657b}.historytitle .ic:last-child{margin-left:auto}\n.timeline button{position:relative;display:flex;gap:13px;padding:8px 7px 9px 15px;border-radius:7px;width:100%;font-size:12px;color:#555c72;line-height:1.6}.timeline i{width:7px;height:7px;background:#fcfcff;border:1.5px solid #afb5c9;border-radius:50%;margin-top:6px;z-index:1;flex:none}.timeline button:not(:last-child):before{content:'';position:absolute;left:18px;top:16px;height:100%;border-left:1px solid #dbe0eb}.timeline button:first-child i{background:var(--blue);border-color:var(--blue);box-shadow:0 0 0 3px #e5e5ff}.timeline em{font-style:normal;font-weight:650;margin-right:4px}.timeline small{color:var(--blue);margin-left:6px;font-size:10px}.timeline time,.profile small,.result small{display:block;font-size:11px;color:#7a8399;margin-top:3px}\n.navbottom{padding-top:9px;flex:none}.navbottom .btn{justify-content:flex-start;font-size:13px;color:#596175;width:100%;gap:11px}.profile{margin-top:12px;border-top:1px solid var(--line);width:100%;padding:15px 6px 4px;gap:10px;font-weight:600;font-size:13px}.profile>.ic{margin-left:auto;color:var(--gray)}.avatar,.spark{display:flex;align-items:center;justify-content:center;border-radius:50%;width:34px;height:34px;background:linear-gradient(140deg,#d8e3fd,#dacdfd);color:#4546a6}\nheader{padding:0 24px;gap:7px;font-size:13px;height:62px;flex:none;border-bottom:1px solid var(--line);color:#42495c}.crumb{color:#747b90;white-space:nowrap;gap:10px}.crumbtitle{max-width:27%;font-weight:500}.btn.status{font-size:12px;color:#68748b;font-weight:400;padding:4px}.status svg{color:#37988c}.status .sep{margin:0 1px;height:12px}.onlysmall{display:none}\n#sheet{flex:1;overflow:auto;scroll-behavior:smooth;scroll-padding:30px 0}\narticle{max-width:880px;padding:clamp(42px,6vh,72px) clamp(32px,4.4vw,78px) 100px;margin:auto}\n.dochead{padding-bottom:22px;border-bottom:1px solid var(--line);margin-bottom:26px}.metadata{color:#7d8497;font-size:12px;margin:11px 0 -5px}.metadata i{background:#b2b8ca;width:3px;height:3px;border-radius:50%;margin:0 3px}.btn.starred{color:#e6a22e}.starred svg{fill:#ffca52}\n.block{position:relative;margin:15px 0;line-height:1.95}.edit{font-size:17px;outline:none!important;overflow-wrap:anywhere;min-height:32px;white-space:pre-wrap;letter-spacing:.15px;color:#33394f;caret-color:var(--blue)}.edit:empty:before{content:attr(data-place);color:#9ca3b4;pointer-events:none}.edit.lead{font-size:14px;font-weight:550;color:#666e88;letter-spacing:.15px}.edit.lead:before{content:'';width:3px;height:14px;border-radius:3px;background:#7b78ee;display:inline-block;vertical-align:-2px;margin-right:9px}\n.handle{position:absolute;left:-33px;top:0;opacity:0}.block:hover .handle,.handle:focus-visible,.block:focus-within .handle{opacity:.75}\nmark{background:#dfe8ff;padding:3px 1px;color:#303b91;border-radius:3px;border-bottom:2px solid #888bfa}\nmark.target{border-radius:0;background:#f4f3ff;border:0;border-inline:3px double var(--blue)}\n.selectionbar{display:inline-flex;gap:3px;margin-top:9px;background:white;border:1px solid #dfe2f1;border-radius:11px;box-shadow:0 5px 16px #2029580c,0 2px 5px #2029580b;padding:3px;line-height:1}.selectionbar .btn{height:30px;padding:0 10px;font-size:12px}.selectionbar .btn:first-child{color:var(--blue);background:#f1f1ff}.selectionbar .btn.square{border-left:1px solid var(--line);border-radius:0 6px 6px 0}\n.endline .btn{color:#9499ab;opacity:0}.endline:hover .btn,.endline .btn:focus-visible{opacity:1}\n.figure{background:radial-gradient(#8f98cf28 .85px,transparent 1px) 1px 1px/14px 14px,linear-gradient(123deg,#f7f9ff,#f2f2ff 58%,#f1f8fd);border:1px solid #e0e4f6;border-radius:16px;padding:11px 18px 13px;margin:23px 0 22px;line-height:1.5}\n.figtitle{justify-content:space-between;color:#565e87;font-weight:600;font-size:13px}.figtitle span .ic{color:var(--blue)}.art{display:block;width:100%;padding:0}.art svg{display:block;width:100%;max-height:248px;margin:0 auto;overflow:visible}.art svg g{transform-box:fill-box;transform-origin:center;transition:transform .35s}.art:hover svg>g{transform:translateY(-3px)}\n.figfoot{border-top:1px solid #dbe1f6;padding-top:11px;font-size:12px;color:#5e6689;gap:12px}.figfoot i{font-family:Georgia,serif;font-size:16px}.seg{border-radius:7px;display:flex;background:#e6e9f9;padding:2px}.seg .btn{font-size:12px;height:25px;padding:0 9px;border-radius:5px}.chosen{background:#fff;box-shadow:0 1px 4px #30346a25;color:#4949cd}\n.weights{margin-left:auto;display:flex;gap:3px;width:28%}.weights i{height:6px;border-radius:2px}.figfoot b{font-size:12px;font-variant-numeric:tabular-nums;color:#464aa0}\n.dock{border-top:1px solid var(--line);padding:9px 17px;height:55px;flex:none;gap:4px}.dock b{font-size:11px;background:#f0f1f7;color:#636991;border-radius:6px;padding:4px 6px}\n#explore{width:var(--rw);flex:none;border-left:1px solid var(--line);background:linear-gradient(180deg,#fafaff,#fff 72%)}.resize{position:relative;width:0;z-index:2}.resize:before{content:\"\";position:absolute;left:-3px;width:7px;top:0;height:100%;cursor:col-resize}.resize:hover:before{background:#6566ed30}\n.asideHeader{height:60px;padding:0 16px 0 23px;gap:5px;flex:none}.asideHeader b{margin-left:5px;font-size:16px}.asideHeader>.ic,.patch b .ic{color:var(--blue)}\n#queryScroll{flex:1;overflow:auto;padding:0 22px}.treeHead{font-size:12px;color:#697089;margin:3px 0 6px}.treeHead span{font-size:11px}.treeHead .btn{padding:0 2px;font-size:12px}.tree{padding:0 0 20px;border-bottom:1px solid var(--line)}.twig{position:relative;display:flex;width:calc(100% - var(--level)*22px);margin:3px 0 3px calc(var(--level)*22px);border-radius:9px;align-items:center;gap:9px;padding:9px 10px;font-size:13px;min-height:38px;color:#49526a}.twig.root{font-weight:600;background:#f0f2f9}.twig.root .ic{color:#626cc2}.twig.child:before{content:'';position:absolute;left:-5px;top:-22px;width:12px;height:40px;border:1.5px solid #cdd2e7;border-width:0 0 1.5px 1.5px;border-bottom-left-radius:8px}.twig.root+.twig:before{top:-4px;height:22px}.twig.child i{width:8px;height:8px;border-radius:50%;background:var(--dot);box-shadow:0 0 0 3px #fff;flex:none}.twig.current{color:#4947d2;background:#ededff;font-weight:600}.twig.current .ic:last-child{margin-left:auto}.twig em{color:#098675;font-style:normal;font-size:11px}\n.resp{padding:21px 0 12px}.resp .hrow{gap:6px}.resp b{font-size:13px}.spark{height:26px;width:26px;background:#eeedff;color:var(--blue)}.resp h3{margin:16px 0 8px;font-size:17px}.resp .ic{width:16px}.answer{font-size:14px;line-height:1.93;color:#454c65;user-select:text;overflow-wrap:anywhere}.answer p{margin-top:8px}\n.equation{width:100%;text-align:center;display:flex;align-items:center;justify-content:center;font:italic 18px Georgia,serif;color:#373e69;background:#f5f7fc;padding:13px 8px;margin:16px 0;border-radius:10px;gap:4px}.fraction{display:flex;flex-direction:column;font-size:16px;line-height:1.2}.fraction i:first-child{border-bottom:1px solid #565d78;padding:0 5px}.br{font:42px/1 Georgia;font-weight:200}.equation sub,.equation sup{font-size:11px}.answerTools{margin-top:16px;gap:10px}.answerTools .btn{flex:1;height:37px}\n.compose{padding:10px 18px 17px}.composer{background:white;border-radius:15px;border:1px solid #d8dded;box-shadow:0 2px 9px #21285608;padding:8px 10px}.composer:focus-within{border-color:#8c8ae9;box-shadow:0 0 0 3px var(--pale)}.composer .btn.light{height:26px;background:#f2f3fa;font-size:12px;color:#636b86;max-width:87%;overflow:hidden;padding:0 6px}.composer textarea{border:none;outline:0;padding:6px;resize:none;min-height:44px}.composer .hrow{gap:2px}.composer .hrow:first-child .square{height:25px}.composer .primary{border-radius:10px}\n\n#fly{position:fixed;z-index:9}.float{background:white;border-radius:14px;padding:12px;border:1px solid var(--line);box-shadow:var(--shadow);width:max-content;max-width:min(378px,calc(100vw - 24px));max-height:70dvh;overflow:auto}.float>*+*{margin-top:10px}.float .hrow{gap:2px}.float .btn{font-size:13px}\ndialog{padding:0;color:inherit;border:1px solid var(--line);border-radius:18px;width:min(475px,94vw);max-height:90dvh;overflow:hidden;box-shadow:0 16px 80px #1a204023}dialog.big{width:min(680px,94vw)}dialog[open]{display:flex;flex-direction:column;animation:in .18s}dialog::backdrop{background:#11183347;backdrop-filter:blur(2px)}\n.mhead,.mfoot{padding:14px 20px;flex:none}.mhead{justify-content:space-between;border-bottom:1px solid var(--line)}.mhead h2{overflow-wrap:anywhere}.mfoot{justify-content:flex-end;flex-wrap:wrap;border-top:1px solid var(--line)}\n.mbody{min-height:0;padding:20px;overflow:auto;line-height:1.75;overflow-wrap:anywhere}.mbody>*+*{margin-top:10px}.mbody .figure{margin:0}.mbody label{display:block}.mbody label.checkline{display:flex;align-items:baseline;gap:5px;white-space:pre-wrap}.mbody .hint{font-size:13px}.mbody .box .btn{display:inline-flex;white-space:normal;text-align:left;height:auto;min-height:34px}.result,.menulist .btn{width:100%;padding:10px;border-radius:9px;text-align:left;justify-content:flex-start;min-height:42px;height:auto;white-space:normal}.result small{overflow:hidden;text-overflow:ellipsis}.menulist .btn{gap:12px;font-size:14px}\n.box,.send,.notice,.warn{padding:12px 14px;background:#f4f6fb;border-radius:10px;overflow-wrap:anywhere;line-height:1.7}.send{border:1px dashed #868bd0;background:#f7f8ff}.pre,.insert,.remove,.send,.answer{white-space:pre-wrap}.warn{background:#fff4df;color:#925112}.box.delta{background:#e7f6f1}.box p{margin:7px 0}.compare{display:grid;grid-template-columns:1fr 1fr;gap:16px}.compare .box{margin-bottom:10px}.notice{flex-wrap:wrap;gap:5px;font-size:13px;padding:8px}\n#snack:not(:empty){background:#252b48;color:white;border-radius:12px;position:fixed;bottom:26px;left:50%;transform:translateX(-50%);box-shadow:var(--shadow);z-index:15;font-size:13px;display:flex;gap:10px;align-items:center;width:max-content;max-width:90vw;padding:12px 17px;pointer-events:none}#snack .btn{color:#d6d9ff;background:#ffffff15;pointer-events:auto}.login{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px}\n#tray{animation:in .16s;flex:none;border-top:1px solid var(--line);box-shadow:0 -5px 24px #383d6308;padding:12px 20px;max-height:46%;display:flex;flex-direction:column;gap:7px;font-size:13px}.tlist{overflow:auto;min-height:0}.material{display:flex;align-items:center;padding:8px 5px;border-bottom:1px solid var(--line);cursor:grab;overflow-wrap:anywhere}.material div{flex:1;min-width:0}.material p{margin-top:3px}.material.on{background:#f6f7ff}.material .square{min-width:26px;width:27px}.material .link{font-size:12px;overflow-wrap:anywhere}\n.patch{margin:16px 0;padding:16px;border:1px solid #d9d9fc;border-radius:14px;box-shadow:0 8px 24px #2e3a700b;line-height:1.6;background:white;animation:in .18s;overflow-wrap:anywhere}.patch>*+*{margin-top:8px}.patch strong{font-size:12px;display:block;margin-bottom:5px}.remove,.insert{border-radius:8px;padding:12px 14px;font-size:15px}.remove{background:#fff0ef;color:#ae404c}.insert{color:#096650;background:#e8f8f2}.insert textarea{background:transparent;border:0;padding:1px;outline-offset:3px}.btn.source{color:var(--blue);display:inline-flex;font-size:12px;height:26px;padding:0 6px;background:var(--soft)}\n.graph{max-height:min(42vh,calc(100% - 282px));min-height:100px;background:radial-gradient(#b0b4d24d .9px,transparent 1px) 0 0/15px 15px,#f7f8fc;display:flex;flex-direction:column;flex:none;position:relative;border-bottom:1px solid #d9def0}.grtop{padding:6px 16px;color:#535d84;font-size:13px;font-weight:600;gap:4px}#gscroll{overflow:auto;flex:1}.gnodes{transform-origin:0 0;position:relative}.gitem{position:absolute;display:flex;align-items:center;gap:7px;border:1px solid #d1d6e8;border-radius:9px;background:white;padding:0 10px;height:42px;width:196px;overflow:hidden;white-space:nowrap;font-size:13px}.gitem.chosen{color:var(--blue);border-color:#7874ec}.gitem small{color:#098675}#gdrag{height:8px;cursor:row-resize;position:absolute;bottom:0;left:45%;width:10%;border-bottom:3px solid #bbbfd6}\n@keyframes in{from{opacity:.35;translate:0 4px}to{opacity:1;translate:0 0}}@keyframes pulse{0%{background:#eceeff}to{background:transparent}}.flash{animation:pulse .8s}\n@media(max-height:820px){.brand{height:62px}article{padding-top:34px}.timeline button{padding-top:6px;padding-bottom:6px}.figure{margin:15px 0}.art svg{max-height:195px}.resp{padding-top:13px}.resp h3{margin-top:9px}.tree{padding-bottom:11px}.answer{line-height:1.75}.equation{margin:11px 0}.compose{padding:8px 16px 13px}}\n@container(max-width:1300px){#nav{width:214px}#explore{width:min(var(--rw),32vw)}article{padding-inline:38px}.navbody{padding-inline:11px}header{padding-inline:17px}.docitem button:first-child{font-size:13px}}\n@container(max-width:1160px){header .crumb span,.status.btn .sep{display:none}header{gap:4px;padding-inline:11px}#explore{width:320px}article{padding-inline:28px}}\n@container(max-width:1080px){#nav{position:absolute;inset:0 auto 0 0;width:235px;z-index:12}.veil{position:fixed;inset:0;z-index:11;background:#1b28452b}.brand{height:60px}.onlysmall{display:flex}#explore{width:338px}header .crumb{display:none}.docitem .btn,.handle{opacity:.75}article{padding-inline:32px}.handle{left:-31px}}\n@container(max-width:800px){header{height:51px;gap:1px;padding-inline:6px}header .btn{padding-inline:6px;gap:2px}header .btn span:not(.sep),header .status .ic{display:none}.crumbtitle{font-size:12px;max-width:35%}.divider{margin:0 3px}.btn.status{font-size:11px;gap:2px}.resize{display:none}\n#explore{position:absolute;inset:74px 0 0;width:auto;z-index:4;box-shadow:0 -8px 30px #31386d15;border:1px solid var(--line);border-radius:18px 18px 0 0;animation:in .18s}.asideHeader{height:48px;padding:0 12px 0 18px}.narrowtag{background:var(--pale);color:#5251b9;font-size:12px;padding:6px 18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}\n#queryScroll{padding-inline:18px}.compose{padding:8px 12px 12px}.composer{padding:5px 8px}.composer textarea{height:43px;min-height:32px}.resp{padding-bottom:22px}.answerTools{flex-wrap:wrap}.dock{padding:6px 9px;gap:2px;height:52px}.dock .btn{padding:0 6px;gap:4px}.dock .link{font-size:12px}.trayOn #tray{max-height:55%;padding:9px 10px}.hrow{gap:4px}.hrow .btn{padding-inline:6px}\narticle{padding:30px 26px 60px}.dochead{padding-bottom:14px;margin-bottom:20px}.block{margin:10px 0}.edit{font-size:16px;line-height:1.8}.figure{padding:6px 10px 9px;margin:14px -6px}.figfoot{gap:7px}.figtitle{font-size:12px}.figure .ic{width:15px}.art svg{width:100%;max-height:none}.handle{left:-28px;width:25px!important;min-width:25px;opacity:.5}.patch{margin-inline:-13px;padding:10px}.insert,.remove{font-size:14px;padding:9px 12px}.mhead,.mfoot,.mbody{padding:12px 14px}.mbody .btn,.mfoot .btn{padding-inline:8px}.grtop .hint{display:none}.compare{grid-template-columns:1fr}.float{padding:9px}.float .btn{padding:0 6px}.graph{max-height:35%}.btn.square{min-width:30px}.endline .btn{opacity:.8}.notice{font-size:12px}.notice .btn{padding:3px}}\n@container(max-width:440px){.btn.artToggle,header .divider,.btn.status,.dock .link{display:none}.crumbtitle{max-width:38%;margin-left:6px}article{padding-right:18px}h1{font-size:26px}.figfoot{font-size:11px}.weights{width:24%}.dock .btn{gap:4px}.graph{min-height:108px}.figfoot b{font-size:11px}.btn{font-size:12px}.mfoot{gap:5px}.material{flex-wrap:wrap}.material div{min-width:48%}.segments{gap:2px}.mfoot .btn{padding-inline:6px}.patch .btn{padding-inline:5px}.btn.square{padding:0}}\n@container(max-width:355px){header .onlysmall{display:none}.grtop{padding-inline:7px}.figfoot .weights{display:none}.mbody .hrow,.patch .hrow,#tray .hrow{flex-wrap:wrap}.mbody .hrow .btn{flex-shrink:1}.float .hrow{flex-wrap:wrap}.dock .btn{padding-inline:3px}}\n@media(max-height:510px){#explore{top:0}.asideHeader{height:40px}.narrowtag{display:none}.composer textarea{height:33px}.graph{min-height:78px}#tray{overflow:auto}.tlist{min-height:45px}.mhead,.mfoot{padding:6px 10px}.dock{height:41px}article{padding-top:18px}}\n@media(prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important;scroll-behavior:auto!important}}\n\n\n:host{--ink:#10141c;--gray:#69717c;--blue:#3269d7;--blue2:#2153b8;--pale:#edf4ff;--line:#e7e9ec;--soft:#f5f7fa;--paper:#fff;--muted:#f5f6f8;--rule:1px solid var(--line);--shadow:0 12px 36px #14223614,0 2px 7px #121f370c;color:var(--ink)}\nbody,html,#app{background:var(--paper)}#app{position:relative;overflow:hidden}\n*{scrollbar-color:#a7adb64d transparent}\n.btn{border-radius:10px;transition:background .16s,color .16s,box-shadow .16s}.btn.primary,.newrow{background:var(--blue);box-shadow:none}\n#nav{position:absolute;inset:0 auto 0 0;z-index:12;width:min(310px,92%);animation:drawer .24s;box-shadow:10px 0 50px #0608180f;background:var(--paper)}\n.veil{position:absolute;inset:0;z-index:11;background:#10162530;backdrop-filter:blur(3px)}\n@keyframes drawer{from{opacity:.15;translate:-14px 0}}\n.layout{height:100%;position:relative}.center{overflow:hidden;position:relative}\n.asideOn .center{width:clamp(390px,var(--rw),calc(100% - 390px));flex:none}\n#resize{width:1px;background:var(--line);position:relative}\n#resize:after{content:'';position:absolute;inset:0 -4px;cursor:col-resize;z-index:3}\n#resize:hover{background:#8eaee2}\n.chatOnly #resize,.chatOnly .center{display:none}\n#explore{flex:1;min-width:0;border:0;color:var(--ink);background:var(--paper)}\n.chatbar,.paperbar,.identity,.branchLine,.replyActions,.returnbar,.hostName,.userline{display:flex;align-items:center;gap:8px}\n.chatbar,.paperbar{height:53px;padding:0 23px;flex:none;gap:4px}\n.chatbar .light,.paperbar .status{color:var(--gray);font-size:12px;gap:6px}\n.chatbar .light{min-width:auto;padding:0 5px}.hostName{font-weight:645;letter-spacing:-.7px;font-size:18px}\n.hostName b{font:600 9px/1.4 Consolas,monospace;letter-spacing:.55px;background:var(--ink);color:var(--paper);padding:1px 4px;border-radius:3px}\n.identity{font-size:16px;font-weight:670;letter-spacing:-.4px}.identity svg:first-child{color:var(--blue);width:24px}\n.identity .ic{color:var(--gray)}.identity:hover{color:var(--blue)}\n#sync{display:flex}.btn.status .sep{display:block;margin-inline:0}\n#queryScroll{padding:0 6.5%;overflow-y:auto;overscroll-behavior:contain}\n.stream,.compose{max-width:730px;margin:0 auto;width:100%}.stream{padding:clamp(12px,2.6vh,38px) 0 15px}\n.branchLine .btn,.replyActions .btn,.composer .btn.light{font-weight:400;font-size:13px;color:var(--gray);padding:0 7px;height:32px;min-width:28px}\n.branchLine{margin:0 -5px 12px}.branchLine .back{color:var(--ink);font-size:14px;font-weight:550}.branchLine .ic{color:var(--blue)}\n.turn{padding:10px 0 8px}.turn+.turn{margin-top:clamp(8px,2.2vh,28px)}\n.userline{justify-content:flex-end}\n.question{font-size:16px;background:#edf4ff;padding:12px 19px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere;max-width:88%;border-radius:19px 19px 5px 19px}\n.question:hover{background:#dfecff}\n.answer{font-size:16px;line-height:1.9;color:var(--ink);margin:19px 0 7px;white-space:pre-wrap;letter-spacing:.05px;text-wrap:pretty}.answer p{margin-top:7px}\n.turn:nth-of-type(2n){--tint:#dff4ed;--edge:#00775f}\n.turn:nth-of-type(2n+1){--tint:#e5edff;--edge:#215dbc}\n.excerpt{border-bottom:1px dashed #b0b7c3;padding:3px 0;transition:background .2s;box-decoration-break:clone}\n.turn:has(.pick:hover) .excerpt,.picked .excerpt{background:var(--tint);border-color:var(--edge)}\n.replyActions{gap:1px;margin-left:-6px}.replyActions .btn.pick,.replyActions .pickedTag{color:var(--edge);font-weight:550}\n.replyActions .btn.pick{cursor:grab}.replyActions .btn.pick:hover,.replyActions .pickedTag{background:var(--tint)}\n.replyActions .ic{width:15px}.children{display:flex;flex-wrap:wrap}\n.compose{padding:14px 0 27px;width:89%;background:var(--paper)}\n.composer{padding:10px 13px;border-radius:23px;border-color:#dfe2e7;box-shadow:0 6px 20px #141a2710;background:var(--paper)}\n.composer:focus-within{border-color:#b3c6e8;box-shadow:0 5px 25px #5474b51a}\n.composer .hrow>.btn.light{background:none;color:var(--gray);width:auto;height:30px;padding:0 7px}\n.composer .hrow:first-child .btn.light{background:var(--muted);color:#454e60;font-size:12px;border-radius:8px}\n.composer textarea{font-size:15px;background:none;min-height:40px;height:52px;outline:0;border:none}.composer .primary{border-radius:50%}\n.composer textarea::placeholder{color:#858991}\n#sheet{scrollbar-gutter:stable;scroll-padding:25px 0}\narticle{max-width:810px;padding:clamp(36px,7.8vh,105px) clamp(32px,4.15vw,82px) 80px}\nh1{font-size:clamp(28px,2.5vw,42px);letter-spacing:-1.3px;color:var(--ink);line-height:1.32;cursor:text;font-weight:680}\n.dochead{padding:0;border:none;margin-bottom:28px}\n.block{line-height:1.92;margin:15px 0}\n.edit{font-size:17px;color:var(--ink);letter-spacing:.12px}\n.edit.lead{font-size:14px;font-weight:500;color:var(--gray)}\n.edit.lead:before{content:'';border-radius:0;background:linear-gradient(var(--blue) 0 12%,transparent 12% 44%,var(--blue) 44% 56%,transparent 56% 88%,var(--blue) 88%);width:14px;height:11px;vertical-align:0}\nmark{color:inherit;background:#e6efff;border:0;border-radius:4px;padding:3px 1px;box-shadow:0 1px 0 #a5c4ff}\nmark.target{box-shadow:none;color:#254791}.aim .edit{outline:1px dashed #b2c8f3!important}.aim .edit.dropTo{background:var(--pale);outline:2px solid var(--blue)!important}\n.figure{margin:clamp(25px,4.4vh,52px) 0 30px;background:none;border:0;border-block:var(--rule);padding:14px 0 17px;border-radius:0}\n.figtitle{color:var(--ink);font-size:14px;font-weight:560}.figtitle .ic{color:var(--gray)}.figtitle small{font:11px Consolas;letter-spacing:1.5px}\n.art{padding:12px 0 17px}.art svg{max-height:230px}.art:hover svg>g{transform:none}.art .strand{transition:opacity .22s}.art:has(.strand:hover) .strand:not(:hover){opacity:.15}\n.figfoot{border:none;padding:0;color:var(--gray);font-size:13px}.seg{border-radius:9px;background:var(--muted);padding:3px;gap:2px}.seg .btn{padding:0 10px;border-radius:6px;height:27px}\n.seg .chosen{color:var(--blue);font-weight:600;background:var(--paper)}\n.math{font:13px/2.1 Consolas,\"Microsoft YaHei\",monospace;width:100%;text-align:right}.math th,.math td{padding:0 6px;border-bottom:var(--rule)}.math td:last-child{color:var(--blue);font-weight:600}\n.returnbar{padding:10px 16px;flex-wrap:wrap}\n.scopeRow{font-size:13px;overflow-wrap:anywhere;line-height:1.9}.send{border:1.6px dashed #8c93b3;overflow-wrap:anywhere;white-space:pre-wrap}\n#tray,.patch{margin:17px 0 31px;padding:4px 0 4px 16px;border:0;border-left:2px solid #9fbcf9;border-radius:0;box-shadow:none;max-height:none;line-height:1.55;background:none}\n#tray .tlist{max-height:38vh;overflow:auto;overscroll-behavior:contain}\n.material{padding:11px 3px;align-items:flex-start;border:0;border-radius:8px;margin:3px 0}.material input{margin-top:3px}\n.material.on{background:var(--pale)}.material .link{font-weight:560}.material p{font-size:14px;line-height:1.7}\n.material .square{opacity:.4;height:28px}.material:is(:hover,:focus-within) .square{opacity:1}\n.trayFoot{flex-wrap:wrap}.trayFoot .btn{padding-inline:7px}.trayFoot .btn.primary{padding-inline:13px}\n.patch .hrow{flex-wrap:wrap}.patch strong{letter-spacing:.1px}.remove,.insert{line-height:1.7}.patch textarea{color:inherit}\n#dialogNotice:not(:empty){padding:10px 16px;background:#fff3e3;color:#924300;font-size:13px;display:flex;gap:8px;align-items:center}\n.flying{position:fixed;padding:6px 14px;pointer-events:none;background:#356cd7;color:white;border-radius:10px;z-index:20;box-shadow:0 4px 14px #10182b24}\n#snack:not(:empty){background:#16191f;padding:9px 13px;font-size:13px}\n.patch,.float{animation:in .22s ease-out}\n@keyframes pulse{from{background:#deeaff}to{background:transparent}}\n@media(max-height:800px){\n .stream{padding:10px 0}.compose{padding:10px 0 17px}.turn+.turn{margin-top:8px}\n article{padding-top:35px}.figure{margin:22px 0}.art svg{max-height:180px}\n .answer{margin-top:15px;line-height:1.8}\n}\n@container(max-width:1160px){\n article{padding-inline:35px}.answer,.question,.edit{font-size:15px}.material{flex-wrap:wrap}.material div{min-width:55%}\n .compose{width:92%}#queryScroll{padding-inline:5%}.factor{display:none}.paperbar,.chatbar{padding-inline:13px}\n}\n@container(max-width:850px){\n .asideOn .center,#resize{display:none}#explore{position:static;inset:auto;box-shadow:none;width:100%;border-radius:0;animation:none}#queryScroll{padding-inline:6%}\n .chatbar,.paperbar{height:50px;gap:2px}.asideOn .chatbar{border-bottom:var(--rule)}\n .composer textarea{height:44px}.returnbar{padding:8px 13px}\n .material .square{opacity:.8}.answer{font-size:16px}.question{font-size:15px}.edit{font-size:17px}\n .composer .btn.light{font-size:12px}\n .compose{padding-bottom:max(14px,env(safe-area-inset-bottom))}#snack:not(:empty){bottom:auto;top:12px}\n}\n@container(max-width:530px){\n article{padding:32px 23px 76px 28px}\n .figure{margin-inline:0}.handle{left:-28px;min-width:28px!important;opacity:.45}\n .hostName{font-size:16px;gap:5px}.hostName b{font-size:8px}\n .chatbar .btn{padding-inline:6px;gap:4px}.chatbar .btn.link{font-size:13px}\n .branchLine .btn{font-size:12px}.math th,.math td{font-size:11px;padding:1px}\n .material div{min-width:54%}.seg .btn{padding-inline:7px}.figfoot{font-size:12px}\n .branchLine{margin-bottom:6px}.composer .hrow:first-child .btn.light{max-width:84%}.replyActions .btn{height:39px}\n .edit{font-size:16px}.dochead{margin-bottom:21px}.trayOn #tray{padding-left:8px}.trayFoot{gap:2px}\n .trayFoot .btn{font-size:12px}.patch .hrow,.mbody .hrow,#tray .hrow{flex-wrap:wrap}\n}\n@container(max-width:360px){.hostName b{display:none}.chatbar{padding:0 5px}.seg .btn{padding-inline:4px}.composer .hrow .btn{gap:4px}.branchLine .btn{padding:0 3px}}\n@media(max-height:530px){.composer textarea{height:35px}.composer{padding:4px 8px}.compose{padding:5px 0}.stream{padding:0 0 6px}.chatbar,.paperbar{height:41px}.graph{min-height:86px}}\n@media(prefers-reduced-motion:reduce){.particle{display:none}}\n#links{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:4;overflow:hidden}\n#links g{animation:linkIn .36s ease-out}\n@keyframes linkIn{from{opacity:0;transform:translateX(-5px)}}\n.stamp{display:flex;align-items:center;gap:7px;padding:0 10px 0 4px}\n.stamp input{margin:0}.stamp span{color:#2364c1;font:600 13px/1.6 Consolas,monospace}\n.material:nth-child(even) .stamp span{color:#00775f}\n.material{flex-wrap:nowrap;gap:0}.material div{min-width:0}.material .link{white-space:normal}\n.material p{font-size:15px}.material .square{opacity:.85}\n#tray{animation:none}.trayFoot .hint{margin:6px 0}\n.flying{font-size:13px;padding:5px 10px;max-width:300px}\n@container(max-width:490px){.stamp{gap:4px;padding-inline:0 6px}.stamp span{font-size:11px}.material p{font-size:14px}}\n.btn.backChat{margin-left:8px;color:var(--gray);background:none}\n.material [data-use]{cursor:pointer}.material [data-use]:hover{color:var(--blue)}\n.btn.source{margin-top:7px;height:31px;padding-inline:8px}\n@container(max-width:530px){.trayFoot .btn{padding:0 5px;min-width:26px}.trayFoot .btn.primary{padding-inline:8px}.btn.source{margin-left:0}}\n:host{container-type:inline-size;position:relative;isolation:isolate;display:block;height:100%;font-family:inherit}\n#app,.login{height:100%;width:100%}\n.asideOn .center,#resize{display:none}\n#explore{position:static;border-radius:0;box-shadow:none;border:none;width:100%}\n.paperbar{height:46px;padding:0 14px}\n.identity{font-size:0;gap:4px}\n.identity:before{content:\"笔记库\";font-size:14px;font-weight:500}\n.identity>svg:first-child{display:none}\narticle{padding:22px clamp(29px,7cqw,76px) 60px}\nh1{font-size:clamp(24px,5cqw,34px)}\n.edit{font-size:16px}\n#fly,#nav,#snack:not(:empty){position:absolute}\n#fly .float{max-width:min(378px,96cqw)}\n#dialog{font:14px/1.6 \"Segoe UI\",\"Microsoft YaHei\",sans-serif}\n#snack:not(:empty){bottom:auto;top:49px;max-width:95%}\n#tray .tlist{max-height:32vh}\n#app.slim .factor{display:none}\n#app.tiny .seg .btn{min-width:24px;padding-inline:5px}\n#app .paperbar .btn,#app .returnbar .btn,#app .edit.lead{color:var(--gray)}\n#app .profile,#app .section,#app .search,#app .navbottom .btn{color:var(--gray)}\n#app .btn:not(.primary):hover,#app .question,.docitem:hover,#app mark,.docitem.selected{background:#e6efff;color:#1e4899}\n#app .figfoot{color:var(--gray)}\n/* Keep the dialog and selected excerpts legible in the host's color scheme. */\n#app,#dialog,#fly{\n  --rule:1px solid var(--line);\n  --ink:var(--dsw-alias-label-primary,#10141c);\n  --gray:var(--dsw-alias-label-secondary,#61666b);\n  --line:var(--dsw-alias-border-l2,#0000001a);\n  --paper:var(--dsw-alias-bg-base,#fff);\n  --muted:var(--dsw-alias-bg-layer-2,#f5f6f8);\n  --blue:light-dark(#215dbc,#91baff);\n  --soft:light-dark(#f5f7fa,#253043);\n  color:var(--ink)\n}\n#dialog,#fly .float{background:var(--paper)}\n#dialog :is(input:not([type=checkbox]),textarea,select,.btn.outline,.box,.send,.notice),\n#app .patch .box{background:var(--muted);color:var(--ink);border-color:var(--line)}\n.btn.primary,.newrow{background:#2961c8;color:white}\n#app .turn:nth-of-type(odd){--edge:var(--blue);--tint:light-dark(#e5edff,#203653)}\n#app .turn:nth-of-type(even){--edge:light-dark(#00775f,#5bd3b5);--tint:light-dark(#dff4ed,#143932)}\n#app .material.on{background:var(--soft);color:var(--ink)}\n#app .stamp span{color:var(--blue)}\n#app .material:nth-child(even) .stamp span{color:light-dark(#00775f,#5bd3b5)}\n#app .btn.light,#app .material .square{color:var(--gray)}\n#app .remove{background:light-dark(#fff0ef,#422729);color:light-dark(#ae404c,#ffa79d)}\n#app .insert{background:light-dark(#e8f8f2,#16362f);color:light-dark(#096650,#9ce9d4)}\n#app .endline .btn,.handle{opacity:0}\n#app .endline:hover .btn,#app .endline .btn:focus-visible,.handle:focus-visible,.block:hover .handle{opacity:1}\n@media(pointer:coarse){.handle,#app .endline .btn{opacity:.7}}\n.gb-return{position:absolute;z-index:16;top:7px;right:10px;display:flex;align-items:center;justify-content:center;width:34px;height:32px;padding:0;border-radius:9px;color:var(--dsw-alias-label-secondary,#89909c);background:transparent;border:0;cursor:pointer}\n.gb-return:is(:hover,:focus-visible){background:#e6efff;color:#18489b;border-color:#92b3ef}\n.gb-return:active{transform:translateY(1px)}\n#app .paperbar,#app .chatbar{height:46px;padding-right:117px}\n@container(max-width:435px){\n  #app .brand{padding-inline:12px 110px;gap:6px}\n  #app .brand b{font-size:17px}\n  #app .brand>svg{display:none}\n  #app #sync{font-size:11px;gap:3px;padding:0 3px}\n  #app #sync .ic,#app #sync .sep{display:none}\n}\n@container(max-width:337px){\n  #app #sync{font-size:0}\n  #app #sync .ic{display:block}\n  #app .chatbar .btn{padding-inline:3px;font-size:12px}\n}\n\n/* One continuous page. The margin follows the text it contributes to. */\n:host{--sky:light-dark(#205db6,#92baff);--sea:light-dark(#007567,#66d6bb);--tint:light-dark(#eef5ff,#202f47)}\n#app,.gb-return,#dialog{font-family:\"Segoe UI\",\"PingFang SC\",\"Microsoft YaHei\",sans-serif}\n#app,#dialog{font-size:14px;line-height:1.55}\n#app .layout{display:flex;flex:1;min-width:0}\n#app .center{flex:1;min-width:0;display:flex;flex-direction:column}\n#app .asideOn .center{display:none}\n#app .gb-bar{gap:12px;padding-left:16px;padding-right:54px;min-height:46px}\n#app .gb-bar .btn{height:32px;gap:7px;font-size:13px;font-weight:500}\n#app .gb-bar>.btn:first-child{color:var(--ink)}\n\n\n\n#sheet{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;scrollbar-gutter:stable both-edges}\n.gb-heading h1,.gb-route h1{font-weight:640;font-size:clamp(24px,3.4cqw,36px);letter-spacing:-.7px;line-height:1.42;margin:12px 0 0;color:var(--ink)}\n.gb-caption,.gb-foot,.gb-kicker,.gb-actions,.gb-caption b,.gb-choice,.gb-byline{display:flex;align-items:center;gap:9px}\n.gb-caption,.gb-foot,.gb-actions,.gb-byline{flex-wrap:wrap}\n.gb-kicker,.gb-caption,.gb-hint{color:var(--gray);font-size:13px}\n.gb-caption b{color:var(--ink);font-weight:580;font-size:15px}\n.gb-kicker{gap:6px;font-weight:500}\n.gb-kicker .ic,.gb-caption b .ic{color:var(--blue)}\n.gb-par{position:relative;margin:0 0 24px}\n.gb-par .block{margin:0;padding:0}\n.gb-par .edit{padding:4px 0;font-size:17px;line-height:1.9;letter-spacing:.025em;min-height:36px;border-radius:0}\n.gb-par .edit.lead{font-size:14px;color:var(--gray)}\n.gb-par .handle{left:-30px;top:6px}\n.gb-par .edit mark,#app .gb-par .edit mark.target{background:none;color:inherit;box-shadow:none;border:none;border-bottom:2px solid var(--blue);border-radius:0;padding:0}\n.gb-foot{padding:12px 0;border-top:var(--rule);margin-top:30px}\n.gb-foot .gb-clean,#app .gb-byline .btn{background:none;color:var(--blue);font-size:13px;margin:0;padding:0 5px}\n.gb-byline{margin-top:10px;gap:5px}\n#app .gb-byline .btn:first-child{color:var(--gray);background:var(--muted)}\n#app .gb-clean[hidden]{display:none}\n@media(prefers-reduced-motion:no-preference){\n .gb-proof,.gb-route,.gb-sources{animation:gbAppear .23s ease-out}\n @keyframes threadIn{from{stroke-dasharray:0 400}to{stroke-dasharray:400 0}}\n @keyframes gbAppear{from{opacity:.25;transform:translateY(4px)}}\n}\n#app .gb-proof{padding:0;margin:0;border:none;background:transparent}\n.gb-proof .gb-caption{font-size:12px;margin:0 0 12px}\n.gb-proof .gb-caption .btn{font-size:13px}\n.gb-before,.gb-next{display:grid;grid-template-columns:50px 1fr;gap:8px;line-height:1.85;overflow-wrap:anywhere;font-size:15px}\n.gb-before{color:var(--gray);padding:5px 0 12px}\n.gb-before del{text-decoration-color:color-mix(in srgb,var(--gray) 53%,transparent)}\n.gb-before span,.gb-next span{font-size:13px;font-weight:500;line-height:29px}\n.gb-before span{color:light-dark(#a9413f,#f5998c)}\n.gb-next{color:var(--sea);padding:12px 0;margin:0;border-block:var(--rule)}\n.gb-next textarea{background:none;border-radius:4px;padding:0;color:var(--ink);font-size:16px;min-height:58px;line-height:1.86;field-sizing:content;max-height:40vh;overflow:auto;resize:vertical;border:none}\n.gb-next textarea:focus{outline:1px solid transparent;box-shadow:0 2px var(--sea)}\n.gb-reading{font-size:16px;line-height:1.9;white-space:pre-wrap}\n.gb-actions{gap:4px;margin-top:16px}\n.gb-actions .btn{font-size:13px;padding-inline:9px;min-height:34px}\n#app .gb-actions .btn.primary{padding-inline:15px}\n.gb-route{max-width:610px;margin:0 auto;padding:clamp(28px,9vh,105px) clamp(20px,4.3cqw,40px) 50px}\n.gb-route h1{cursor:default;font-size:26px;margin-bottom:28px}\n.gb-route textarea,.gb-route blockquote,.gb-print{padding:15px 17px;background:var(--muted);color:var(--ink);border:var(--rule);margin:16px 0;border-radius:12px;font-size:16px;line-height:1.86;white-space:pre-wrap;overflow-wrap:anywhere}\n.gb-route blockquote{font-size:14px;max-height:23vh;overflow:auto}\n.gb-print{background:transparent;padding:20px 0;border-inline:0;border-radius:0}\n.gb-print h2{margin-bottom:12px}\n.gb-route .hint,.gb-choice{font-size:13px;line-height:1.7;color:var(--gray)}\n.gb-choice input{margin:0}\n#dialog{position:absolute;inset:0;margin:auto;max-height:calc(100% - 76px);max-width:calc(100% - 28px);z-index:13;box-shadow:0 0 0 100vmax #080a1259,0 14px 62px #0003;border:var(--rule)}\n#dialog .mbody,#dialog .mhead,#dialog .mfoot{padding:16px}\n#dialog h2{font-size:16px}\n#dialog .mhead{border-color:var(--line)}\n#dialog input:not([type=checkbox]),#dialog textarea{color:var(--ink)}\n#dialog :is(.menulist .btn,.result):hover{background:var(--muted)}\n#dialog .btn:hover:not(.primary){color:var(--blue)}\n#app .docitem button,#app .brand b,#app .identity,#app .docitem.selected button{color:inherit}\n#app .brand{height:50px}\n#app .brand b{font-size:17px}\n#app .brand>svg{width:22px}\n#app #nav{box-shadow:10px 0 40px #0001}\n#app .question,#app .btn:not(.primary):hover,#app .docitem.selected,#app .docitem:hover{background:var(--tint);color:var(--blue)}\n#app .gb-actions .primary:hover,.primary:hover{filter:brightness(1.12)}\n#app .gb-foot .btn{font-size:13px}\n@container(max-width:720px){\n .gb-par{margin-bottom:14px}\n .gb-sources{border-top:var(--rule)}\n}\n@container(max-width:820px){\n .gb-actions .btn{padding-inline:7px}\n .gb-par .edit{font-size:16px}\n}\n@container(max-width:440px){\n #app .gb-bar{padding-left:6px;gap:0;padding-right:50px}\n #app .gb-bar .btn{padding-inline:4px;gap:4px;font-size:12px}\n\n .gb-next,.gb-before{display:block}\n}\n\n.gb-foot[hidden]{display:none}\n\n\n.gb-request{padding:14px 0;line-height:1.7;color:var(--gray)}\n.gb-route textarea:focus{outline:1px solid var(--blue)}\n#app .gb-foot .gb-clean,#app .gb-byline .btn.backChat{color:var(--blue);padding:0 9px;background:var(--tint)}\n@container(max-width:720px){\n}\n\n\n\n#app .gb-loom{width:min(820px,86%);margin:auto;padding:clamp(26px,5vh,58px) 0 86px;container-type:inline-size}\n.gb-line{display:flex;gap:10px;align-items:center;min-width:0}\n.gb-where{font-size:13px;margin-bottom:12px}\n.gb-where .btn:first-child{margin-left:-10px;max-width:65%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;justify-content:start}\n.gb-demo{font-size:12px;color:var(--gray);background:var(--muted);padding:2px 8px;border-radius:6px}\n.gb-title{margin:0 0 25px}\n.gb-title h2{font-size:clamp(23px,3.6cqw,31px);font-weight:630;letter-spacing:-.035em;line-height:1.4}\n.gb-title .btn,.gb-where .btn{font-size:13px;gap:6px}\n.gb-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(245px,100%),1fr));gap:18px;align-items:stretch}\n.gb-cards:has(>.gb-quote:nth-child(5)){max-height:35vh;overflow:auto;padding:4px}\n.gb-quote{--thread:var(--sky);display:flex;flex-direction:column;position:relative;border:1px solid var(--line);border-radius:17px;overflow:hidden;background:color-mix(in srgb,var(--muted) 55%,var(--paper));transition:background .18s,border-color .18s,transform .2s}\n.gb-quote:nth-child(2n){--thread:var(--sea)}\n.gb-quote:nth-child(3n){--thread:light-dark(#7a56a1,#c5acfd)}\n.gb-quote.on{border-color:color-mix(in srgb,var(--thread) 56%,var(--line));background:color-mix(in srgb,var(--thread) 7%,var(--paper))}\n.gb-quote:hover,.gb-quote:focus-within{border-color:var(--thread);transform:translateY(-2px)}\n.gb-choose{padding:19px 21px 12px;display:flex;flex-direction:column;gap:13px;width:100%;flex:1;min-height:108px;overflow-wrap:anywhere}\n.inReview .gb-choose{padding-bottom:22px}\n.gb-source-label{display:flex;width:100%;gap:9px;align-items:center;font-size:13px;font-weight:550;color:var(--thread)}\n.gb-source-label>span{display:grid;place-items:center;border-radius:7px;background:color-mix(in srgb,var(--thread) 14%,transparent);width:24px;height:24px;flex:none;font:600 13px/1.2 Consolas,monospace}\n.gb-source-label i{margin-left:auto;display:grid;place-items:center;border:1.5px solid var(--gray);border-radius:50%;width:21px;height:21px;flex:none}\n.on .gb-source-label i{background:var(--thread);border-color:var(--thread);color:var(--paper)}\n.inReview .gb-source-label i{color:var(--gray);border:0;background:none}\n.gb-sentence{font-size:16px;line-height:1.78;color:var(--ink);white-space:pre-wrap}\n.gb-options{display:flex;justify-content:space-between;padding:0 12px 8px;gap:10px}\n#app .gb-options .btn{font-weight:400;font-size:12px;gap:5px;opacity:.9}\n.gb-river{height:clamp(39px,6.4vh,65px);position:relative}\n.gb-river svg{inset:0;width:100%;height:100%;position:absolute;overflow:visible;pointer-events:none}\n.gb-river g{color:var(--sky);opacity:.35}\n.gb-river g:nth-child(2n){color:var(--sea)}\n.gb-river g:nth-child(3n){color:light-dark(#7a56a1,#c5acfd)}\n.gb-river path{stroke:currentColor;stroke-width:1.6;stroke-dasharray:3 5;fill:none}\n.gb-river circle{fill:currentColor}\n.gb-river g.strong{opacity:.9}\n.gb-river g.strong path{stroke-dasharray:none}\n.gb-loom .gb-destination,#app .gb-loom .gb-proof{padding:21px 24px;border:1px solid var(--line);background:color-mix(in srgb,var(--muted) 35%,var(--paper));border-radius:18px;margin:0}\n.gb-destination>.gb-line{justify-content:space-between;flex-wrap:wrap}\n.gb-destination .btn.gb-name{padding:0 3px;text-align:left;white-space:normal;overflow-wrap:anywhere;color:var(--ink);font-weight:600;font-size:15px}\n.gb-old{margin-top:10px;color:var(--gray);font-size:16px;line-height:1.75;overflow-wrap:anywhere}\n.gb-loom .gb-actions{padding-top:15px;margin-top:19px;border-top:var(--rule);gap:6px}\n.gb-loom .gb-actions .btn{height:37px;font-size:14px}\n#app .gb-loom .gb-actions .primary{height:40px;padding-inline:19px;border-radius:12px;font-weight:550}\n#app .gb-loom .primary:disabled{background:var(--muted);color:var(--gray);opacity:.8;border:var(--rule)}\n#app .gb-loom .outline{background:none;color:var(--blue);border:1px solid color-mix(in srgb,var(--blue) 45%,transparent)}\n.gb-loom .gb-before{display:flex;align-items:baseline;gap:13px;padding:0 0 12px}\n.gb-loom .gb-before span{flex:none;color:var(--gray)}\n.gb-loom .gb-next{display:block;padding:0;margin:0;border:none}\n.gb-loom .gb-next span{display:flex;gap:6px;align-items:center;color:var(--gray);font-size:14px;margin-bottom:7px}\n.gb-loom .gb-next textarea{border:1px solid color-mix(in srgb,var(--line) 85%,var(--gray));border-radius:12px;display:block;background:var(--paper);padding:13px 16px;min-height:94px;resize:vertical;font-size:18px;line-height:1.8}\n.gb-loom .gb-next textarea:focus{border-color:var(--blue);box-shadow:0 0 0 3px color-mix(in srgb,var(--blue) 12%,transparent)}\n@media(prefers-reduced-motion:no-preference){\n .gb-river g.strong path{animation:threadIn .42s ease-out}\n .gb-loom.inReview .gb-proof,.gb-loom .gb-destination{animation:gbAppear .27s ease-out}\n}\n@container(max-width:640px){\n #app .gb-loom{width:calc(100% - 38px);padding:15px 0 48px}\n .gb-loom .gb-quote .gb-choose{padding:12px 15px;min-height:auto;gap:7px}\n .gb-cards{gap:10px}\n .gb-sentence,.gb-loom .gb-next textarea{font-size:15px}\n .gb-loom .gb-destination,#app .gb-loom .gb-proof{padding:13px 15px}\n .gb-loom .gb-actions .btn{font-size:13px}\n .gb-title{margin-bottom:17px}\n .gb-loom .gb-river{height:31px}\n}\n@container(max-width:420px){.gb-title h2{font-size:20px}.gb-where{gap:2px}.gb-actions .grow{display:none}.gb-loom .gb-actions{justify-content:end}.gb-loom .gb-actions .primary{flex:auto}}\n\n#app .gb-note{margin:0 auto;max-width:796px;padding:clamp(26px,6vh,60px) clamp(30px,5cqw,54px) 110px}\n.gb-note h1{font-size:clamp(23px,4.8cqw,33px);margin:19px 0 26px;line-height:1.45}\n.gb-note>.gb-actions{gap:7px;margin:0 0 28px}\n.gb-tools .btn{border:var(--rule);background:var(--muted)}\n\n.gb-start{display:flex;align-items:center;flex-wrap:wrap;gap:13px;margin:22px 0}\n#app .gb-note .outline{background:none;color:var(--blue);border-color:var(--line)}\n.gb-byline .btn.source{width:max-content}\n.gb-caption .btn{font-size:13px}\n.gb-loom .gb-actions .btn.light{color:var(--gray)}\n.gb-route .btn.outline,.gb-loom .btn.link{color:var(--blue)}\n@media(prefers-reduced-motion:no-preference){\n .gb-note{animation:gbAppear .26s ease-out}\n}\n@container(max-width:400px){\n .gb-where .btn{font-size:12px;padding-inline:5px}\n .gb-where .btn:first-child{max-width:47%}\n .gb-where .btn:first-child>.ic,.gb-where .gb-demo{display:none}\n .gb-where{gap:0}\n .gb-title .btn{padding-inline:3px}\n}\n#app .gb-byline{flex-wrap:wrap;gap:6px;line-height:1.7}\n.gb-trace{width:100%;border-left:2px solid var(--line);padding:0 0 0 17px;overflow-wrap:anywhere;animation:gbAppear .2s ease-out}\n.gb-proofline{padding:7px 0 13px;font-size:14px}\n.gb-proofline:first-child{padding-top:0}\n.gb-proofline+.gb-proofline{border-top:var(--rule)}\n.gb-proofline b{font-size:13px;font-weight:500;color:var(--sky)}\n.gb-proofline:nth-child(even) b{color:var(--sea)}\n.gb-trace details{padding-block:6px}\n.gb-trace summary,#dialog summary{cursor:pointer;color:var(--gray)}\n.gb-trace p{white-space:pre-wrap;line-height:1.8}\n#app .gb-trace .btn,#dialog .gb-trace .btn{font-size:13px;color:var(--gray);padding:0 7px}\n#app .gb-trace .btn:hover,#dialog a,#dialog .link,.gb-history .btn.active{color:var(--blue)}\n.gb-history{display:flex;align-items:center;gap:6px;overflow-x:auto;padding-bottom:5px}\n.gb-history .btn.active{background:var(--soft)}\n.gb-count{font-size:12px;background:var(--muted);font-weight:500;border-radius:7px;padding:2px 6px;color:var(--gray)}\n.gb-summary{margin:12px 3px;color:var(--gray);display:flex;align-items:center;gap:10px;flex-wrap:wrap;font-size:14px}\n.gb-summary span{overflow-wrap:anywhere}\n.gb-summary span:nth-of-type(odd){color:var(--sky)}\n.gb-summary span:nth-of-type(even){color:var(--sea)}\n.gb-loom .gb-choose:focus-visible{outline-offset:-4px;border-radius:17px;outline-color:var(--thread)}\n.gb-proof .gb-reading{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.95;padding:8px 0}\n#app .gb-quote .gb-options{transition:opacity .17s}\n@media (hover:hover) and (pointer:fine){\n #app .gb-quote:not(:focus-within):not(:hover) .gb-options{opacity:0}\n}\n#app .gb-sentence{font-weight:400}\n#app .gb-loom .gb-actions .btn:disabled{cursor:default}\n#dialog .gb-reading{line-height:1.9}\n#dialog :is(h3,h4){color:var(--ink)}\n#dialog .segments .btn.active,#dialog .btn.active{color:var(--blue);background:var(--soft)}\n#app .gb-tools{gap:8px}\n@container(max-width:460px){\n .gb-title .btn{font-size:12px}\n .gb-title .btn svg{display:none}\n .gb-loom .gb-actions{gap:4px}\n .gb-loom .gb-actions button{padding:0 7px;min-width:0}\n .gb-loom .gb-actions button:not(.square) .ic{display:none}\n .gb-loom .gb-actions .btn.primary{height:37px}\n .gb-title h2{font-size:20px}\n .gb-loom .gb-choose{padding:11px 13px}\n}\n@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important;scroll-behavior:auto!important}}\n\n#gb-demo-slot{flex:1;min-height:0}\n#gb-demo-slot .gb-story{--bg:var(--dsw-alias-bg-base,#fafbfc);--paper:var(--dsw-alias-bg-layer-2,white);--ink:var(--dsw-alias-label-primary,#171c24);--dim:var(--dsw-alias-label-secondary,#5c6470)}\n#gb-demo-slot .gb-story h1,#gb-demo-slot .gb-story h2{color:var(--ink)}\n#gb-demo-slot .gb-story .gb-moment{overflow-wrap:anywhere}\n.gb-start{padding:8px 0 22px;border-bottom:var(--rule)}\n#app .gb-capture{border:var(--rule);border-radius:17px;padding:16px 20px 18px;margin:18px 0 28px;background:color-mix(in srgb,var(--muted) 53%,var(--paper))}\n#app .gb-capture strong{font-size:16px;font-weight:600}\n.gb-capture textarea{field-sizing:content;min-height:94px;max-height:32vh;padding:12px 15px;background:var(--paper);color:var(--ink);border:1px solid var(--line);margin:12px 0;line-height:1.8;border-radius:11px;font-size:16px}\n.gb-capture textarea:focus{border-color:var(--blue);outline:2px solid color-mix(in srgb,var(--blue) 15%,transparent)}\n#app .gb-capture .gb-actions{margin:5px 0}\n.gb-capture .gb-kind{display:inline-flex;margin:12px 0 5px;padding:3px;border-radius:10px;background:var(--paper);border:var(--rule);flex-wrap:wrap}\n.gb-capture .gb-kind button{font-size:13px;height:31px}\n#app .gb-capture:not(.replacing) [data-do=gbAdd],#app .gb-capture.replacing [data-do=gbReplace]{color:var(--sky);background:var(--tint)}\n.gb-was{margin-top:13px}\n.gb-was label{display:flex;gap:8px;align-items:center;white-space:nowrap;color:var(--gray)}\n.gb-was select{background:var(--paper);color:var(--ink);border:var(--rule)}\n.gb-was del{display:block;font-size:14px;line-height:1.7;color:var(--gray);padding:10px 0 0;max-height:100px;overflow:auto;overflow-wrap:anywhere}\n.gb-parts{max-height:39vh;overflow:auto;margin:9px 0}\n.gb-parts button{display:flex;gap:10px;align-items:center;justify-content:space-between;line-height:1.7;overflow-wrap:anywhere;width:100%;padding:13px;border-bottom:var(--rule);border-radius:8px}\n.gb-parts button:hover,.gb-parts button:focus-visible{background:var(--paper)}\n.gb-parts svg{color:var(--blue);flex:none}\n.gb-still{opacity:.68}\n#app .gb-byline .btn{font-size:13px;color:var(--gray)}\n#app .gb-byline .btn[data-do=gbUndo]{margin-left:auto}\n@container(max-width:500px){\n #app .gb-capture{padding:13px}\n .gb-capture .gb-kind button{font-size:12px;padding:0 7px}\n}\n\n\n#app .gb-was span{font-size:13px;color:var(--gray)}\n.gb-capture .gb-was del{padding:0 0 2px;line-height:1.7}\n#app .gb-capture .gb-kind button:focus-visible{outline-offset:1px}\n.gb-parts button{text-align:left}\n\n#app .gb-note h1.gb-fixed-title{cursor:default}\n#app .gb-bar{border-bottom:var(--rule);gap:1px}\n#app .gb-start{margin:10px 0;padding:0;border:none}\n#app .gb-note #sync[hidden]{display:none}\n/* Deliberately scoped to the exercise. */\n.gb-story{--bg:light-dark(#fafbfc,#161719);--line:light-dark(#dbdfe5,#383a40);--ink:light-dark(#171c24,#f3f5f8);--dim:light-dark(#5c6470,#a9afb9);--paper:light-dark(white,#222427);--accent:light-dark(#1851c2,#95bbff);--ok:light-dark(#176b50,#6fdfbb);height:100%;overflow:auto;background:var(--bg);color:var(--ink);font:15px/1.65 \"Segoe UI\",\"Microsoft YaHei\",sans-serif;container-type:inline-size;scrollbar-gutter:stable both-edges}\n.gb-story *{box-sizing:border-box}\n.gb-story :is(h1,h2,p,footer,header){display:block;line-height:inherit;font:inherit;letter-spacing:0;margin:0;padding:0;color:inherit;border:none;background:none;height:auto;text-align:left;cursor:auto}\n.gb-story [hidden]{display:none!important}\n.gb-story svg{flex:none}\n.gb-story .gb-story-brand{font-size:20px;font-weight:680;display:flex;align-items:center;gap:9px;padding:20px 4%;letter-spacing:-.45px}\n.gb-story .gb-story-brand svg{color:var(--accent)}\n.gb-story .gb-story-brand span{font-size:13px;color:var(--dim);margin-left:8px;font-weight:400}\n.gb-story .gb-scene{max-width:1010px;margin:auto;padding:clamp(26px,8vh,104px) 32px 36px}\n.gb-story header{margin-bottom:clamp(26px,5vh,54px)}\n.gb-story h1{font-size:clamp(25px,3.5cqw,34px);font-weight:650;letter-spacing:-.03em;margin:6px 0 8px;line-height:1.45}\n.gb-story header p{color:var(--dim);font-size:16px}\n.gb-story .gb-small{font-size:13px;color:var(--dim)}\n.gb-story h2{display:flex;align-items:center;gap:9px;font-size:15px;font-weight:600;margin:0 0 21px}\n.gb-story .gb-scenes{display:grid;grid-template-columns:1fr 1.06fr;gap:clamp(32px,7.2cqw,90px);align-items:start}\n.gb-story .gb-moment{position:relative;margin-left:8px;padding:0 0 24px 25px;border-left:1px solid var(--line)}\n.gb-story .gb-moment:last-child{padding-bottom:0;border-color:transparent}\n.gb-story .gb-moment:before{content:\"\";position:absolute;top:6px;left:-5px;background:var(--dim);width:9px;height:9px;border-radius:50%;box-shadow:0 0 0 5px var(--bg)}\n.gb-story .gb-moment:last-child:before{background:var(--accent)}\n.gb-story .gb-moment b,.gb-story small{font-weight:450;color:var(--dim);font-size:13px;line-height:22px}\n.gb-story .gb-moment p{font-size:17px;line-height:1.75;margin:6px 0 0;border-radius:5px;transition:background .22s,box-shadow .22s}\n.gb-story .gb-moment:first-of-type p{color:var(--dim)}\n.gb-story .gb-moment.linked p{background:color-mix(in srgb,var(--accent) 16%,transparent);box-shadow:0 0 0 6px color-mix(in srgb,var(--accent) 16%,transparent);color:var(--ink)}\n.gb-story button{border:0;border-radius:10px;padding:8px 12px;display:inline-flex;align-items:center;gap:7px;font:inherit;font-weight:500;font-size:14px;line-height:1.6;cursor:pointer;background:none;color:var(--dim);white-space:nowrap;transition:background .15s,transform .15s}\n.gb-story button:enabled:hover{color:var(--ink);background:color-mix(in srgb,var(--ink) 8%,transparent)}\n.gb-story button:focus-visible{outline:2px solid var(--accent);outline-offset:3px}\n.gb-story button:disabled{cursor:default}\n.gb-story .gb-take{margin-top:18px}\n.gb-story .gb-take:enabled,.gb-story .gb-save:enabled{background:light-dark(#205acb,#a0c0fc);padding:10px 17px;color:light-dark(white,#0e2147);font-weight:600}\n.gb-story .gb-take:enabled:hover,.gb-story .gb-save:enabled:hover{transform:translateY(-1px);filter:brightness(1.08)}\n.gb-story .gb-take:disabled{padding-inline:0;color:var(--ok)}\n.gb-story .gb-paper{padding:24px 26px 16px;border:1px solid var(--line);border-radius:18px;background:var(--paper);box-shadow:0 8px 27px #00000006;transition:border-color .22s}\n.gb-story .gb-paper-top,.gb-story .gb-actions-row{display:flex;align-items:center;gap:8px;justify-content:space-between;flex-wrap:wrap}\n.gb-story .gb-paper-top strong{font-size:17px;font-weight:620}\n.gb-story .gb-previous{font-size:18px;line-height:1.9;margin:21px 0 22px;white-space:pre-wrap;overflow-wrap:anywhere}\n.gb-story .gb-actions-row{border-top:1px solid var(--line);padding-top:12px;margin-inline:-7px;justify-content:flex-end;gap:2px}\n.gb-story .gb-actions-row button:first-child{margin-right:auto}\n.gb-story .gb-outcome:not(:empty){color:var(--accent);font-size:13px;padding-bottom:13px}\n.gb-story .gb-paper.editing{border-color:var(--accent)}\n.gb-story .editing .gb-previous{font-size:14px;line-height:1.65;color:var(--dim);margin-block:13px;text-decoration:line-through}\n.gb-story .editing label{color:var(--dim);font-size:13px}\n.gb-story textarea{display:block;min-height:90px;max-height:24vh;resize:vertical;field-sizing:content;padding:10px 13px;width:100%;font:17px/1.75 \"Segoe UI\",\"Microsoft YaHei\",sans-serif;color:var(--ink);background:var(--bg);border:1px solid var(--line);border-radius:10px;outline:0;margin:5px 0 17px}\n.gb-story textarea:focus{border-color:var(--accent)}\n.gb-story .done small{color:var(--ok)}\n.gb-story footer{margin-top:clamp(26px,7vh,85px);color:var(--dim);font-size:13px}\n.gb-story footer button{padding-left:0;color:var(--accent)}\n@media(prefers-reduced-motion:no-preference){\n .gb-story .editing textarea,.gb-story .done .gb-previous{animation:gbFade .24s ease-out}\n @keyframes gbFade{from{transform:translateY(6px);opacity:.3}}\n}\n@container(max-width:770px){\n .gb-story .gb-scene{padding:18px 22px 35px;max-width:560px}\n .gb-story .gb-scenes{grid-template-columns:1fr;gap:30px}\n .gb-story h2{margin-bottom:12px}\n .gb-story .gb-paper{padding:18px}\n .gb-story .gb-moment p,.gb-story .gb-previous{font-size:16px}\n .gb-story .gb-actions-row button{font-size:13px;padding:7px}\n .gb-story .gb-moment{padding-bottom:15px}\n}\n</style><div id=\"app\"></div><div id=\"fly\"></div><dialog id=\"dialog\"></dialog><div id=\"snack\" role=\"status\"></div><input type=\"file\" hidden id=\"upload\" accept=\".json,application/json\">\n";
      // Same offline exercise for the extension and the shareable HTML preview.
function decisionExample(container,options={}){
  const before='先做一个独立网站，把聊天记录复制进去整理。';
  const after='先做 dsh 插件，直接在对话里记笔记。网站暂缓。';
  const glyph=(name,size=18)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+({
    note:'<rect x="5" y="3" width="15" height="18" rx="3"/><path d="M3 8h4m-4 4h4m-4 4h4m4-8h5m-5 4h4"/>',
    chat:'<path d="M4 16a9 9 0 1 1 4 4l-5 1 1-5Z"/><path d="M8 10h8m-8 4h5"/>',
    done:'<path d="m5 12 4 4L19 6"/>',
    arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',
    pen:'<path d="m15 5 4 4M4 20l4-1L21 6l-3-3L5 16l-1 4ZM13 20h8"/>',
    back:'<path d="m9 5-5 5 5 5m-5-5h10a5 5 0 1 1 0 10h-2"/>',
    source:'<path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 1 0 7 7l2-2"/>',
    mark:'<path d="M5 7v3c0 6 7 1 7 7m7-10v3c0 6-7 1-7 7"/><circle cx="5" cy="5" r="2.6"/><circle cx="19" cy="5" r="2.6"/><circle cx="12" cy="19" r="2.6"/>'
  })[name]+'</svg>';
  const state=options.state||{};
  const history=state.history||[];
  let saved=state.saved||'',editing=!!state.editing,showing=false;
  const local=options.standalone;
  container.innerHTML='<section class="gb-story">'+
    (local?'<div class="gb-story-brand">'+glyph('mark',24)+' GitBrain <span>交互示例</span></div>':'')+
    '<div class="gb-scene">'+
      '<header><div class="gb-small">'+(local?'离线体验':'交互示例')+'</div>'+
      '<h1>把聊天里的新决定记下来</h1>'+
      '<p>你们原本打算做网站，刚刚改了主意。把旧计划换成今天的决定，看看笔记怎么变。</p></header>'+
      '<div class="gb-scenes">'+
        '<section class="gb-discuss"><h2>'+glyph('chat')+'小组讨论 <small>虚构示例</small></h2>'+
          '<div class="gb-moment" data-turn="old"><b>昨天</b><p>'+before+'</p></div>'+
          '<div class="gb-moment" data-turn="new"><b>今天</b><p>'+after+'</p>'+
            '<button type="button" class="gb-take" data-example="update">用这句更新笔记 '+glyph('arrow',17)+'</button>'+
          '</div></section>'+
        '<section class="gb-notes"><h2>'+glyph('note')+'我的笔记</h2>'+
          '<div class="gb-paper"><div class="gb-paper-top"><strong>第一版做什么？</strong><small aria-live="polite"></small></div>'+
          '<p class="gb-previous"></p><div class="gb-new-line"><label>修改后<textarea aria-label="笔记内容" maxlength="500" rows="3"></textarea></label></div>'+
          '<div class="gb-outcome"></div><div class="gb-actions-row"></div>'+
          '</div></section>'+
      '</div><footer>'+(local?'示例修改只在当前页面有效，不影响小组文件。':'<button type="button" data-example="own">开始写我的笔记 '+glyph('arrow',15)+'</button>')+'</footer>'+
    '</div></section>';
  const get=s=>container.querySelector(s);
  const input=get('textarea'),panel=get('.gb-paper'),action=get('.gb-take');
  input.value=state.draft??after;
  function persistState(){
    Object.assign(state,{saved,history,editing,draft:input.value});
    options.changed?.()
  }
  const button=(cmd,label,k='',style='')=>'<button class="'+style+'" type="button" data-example="'+cmd+'">'+(k?glyph(k,16):'')+label+'</button>';
  function refresh(){
    const previous=get('.gb-previous');
    previous.textContent=saved||before;
    panel.classList.toggle('editing',editing);
    panel.classList.toggle('done',!!saved&&!editing);
    get('.gb-new-line').hidden=!editing;
    get('.gb-paper-top small').textContent=editing?'还没保存':saved?'已更新':'昨天记下的';
    action.disabled=editing||!!saved;
    action.innerHTML=editing?glyph('pen',16)+' 正在编辑':saved?glyph('done',16)+' 已记到笔记':'用这句更新笔记 '+glyph('arrow',17);
    get('.gb-actions-row').innerHTML=editing?button('cancel','取消')+button('save','保存修改','done','gb-save'):
      button('source',showing?'收起出处':'查看出处','source')+(saved?button('edit','编辑','pen')+button('undo','撤销','back'):'');
    get('.gb-outcome').textContent=showing?'来自小组讨论 · '+(saved?'今天':'昨天'):'';
    for(const el of container.querySelectorAll('[data-turn]'))el.classList.toggle('linked',showing&&el.dataset.turn===(saved?'new':'old'));
    if(editing)get('[data-example=save]').disabled=!input.value.trim()||input.value.trim()===(saved||before);
    persistState()
  }
  input.oninput=()=>{get('[data-example=save]').disabled=!input.value.trim()||input.value.trim()===(saved||before);persistState()};
  container.onclick=e=>{
    const cmd=e.target.closest('[data-example]')?.dataset.example;
    if(!cmd)return;
    if(cmd==='own')return options.start?.();
    if(cmd==='source')showing=!showing;
    else {
      showing=false;
      if(cmd==='edit'||cmd==='update'){
        input.value=cmd==='edit'?saved:after;editing=true
      }
      if(cmd==='save'){if(!input.value.trim())return;history.push(saved);saved=input.value.trim();editing=false}
      if(cmd==='cancel')editing=false;
      if(cmd==='undo'){saved=history.pop()||'';input.value=saved||after;editing=false}
    }
    refresh();
    if(editing){input.focus({preventScroll:true});input.setSelectionRange(input.value.length,input.value.length)}
    if(cmd==='source'&&showing)get('.linked').scrollIntoView({block:'nearest'});
    if(cmd==='update'||cmd==='edit'||cmd==='save')panel.scrollIntoView({block:'nearest'})
  };
  container.onkeydown=e=>{
    if(e.key==='Escape'&&editing&&!e.isComposing){e.preventDefault();e.stopPropagation();editing=false;refresh();action.focus({preventScroll:true})}
  };
  refresh()
}

// These hooks run in the editor's lexical scope, sharing its one version log,
// proposal and material selection. The host owns navigation and sending.
// The dsh profile supplies an owner-only disk workspace. A conflict must not
// trigger a silent overwrite. Backups stay available even without the host.
let storeTimer,storeFailed='',storeDirty=false,storeLoaded=false,queuedCapture=null;
let folder='',etag='',saving=null;
host.restore=()=>null;
function checkedDatabase(text){
  const saved=JSON.parse(text);
  if(!saved.logged||!Array.isArray(saved.docs)||!saved.docs.every(doc=>{
    const last=doc.versions.at(-1);
    return safeDoc({...doc,blocks:last.blocks,title:last.title})&&
      Array.isArray(doc.blocks)&&doc.blocks.every(b=>typeof b.t==='string')&&
      (!doc.proposal||typeof doc.proposal.text==='string'&&Array.isArray(doc.proposal.items))
  }))throw Error('笔记格式不完整，未覆盖原件。');
  return saved
}
function failedStore(error){
  storeFailed=error.message||'笔记未保存。';
  if(!controller.signal.aborted)toast(storeFailed,'settings','保存与恢复')
}
host.readStore=async()=>{
  storeLoaded=false;
  $('app').inert=true;$('app').style.visibility='hidden';
  try{
    folder=(await host.bridge.workspace()).path;
    const saved=await host.bridge.read(host.sessionId);
    if(controller.signal.aborted)return;
    clearTimeout(saveTimer);clearTimeout(storeTimer);clearTimeout(task?.timer);task=null;
    db=saved.data?checkedDatabase(saved.data):initial();
    if(!saved.data)host.start(db);
    etag=saved.etag;storeFailed='';storeDirty=false;
    u=fresh(current());cache={};render(true);
  }catch(error){failedStore(error)}
  finally{
    if(!controller.signal.aborted){
      storeLoaded=true;
      $('app').inert=false;$('app').style.visibility='';
      const item=queuedCapture;queuedCapture=null;
      if(item)host.receive(item)
    }
  }
};
host.flush=async()=>{
  clearTimeout(storeTimer);
  if(saving)return saving;
  if(!storeDirty||!storeLoaded||storeFailed)return;
  saving=(async()=>{
    try{
      while(storeDirty){
        storeDirty=false;
        const result=await host.bridge.save(host.sessionId,JSON.stringify(db),etag);
        etag=result.etag;
      }
    }catch(error){storeDirty=true;failedStore(error)}
    finally{saving=null}
  })();
  return saving
};
host.save=()=>{
  if(!db.logged||!storeLoaded)return;
  storeDirty=true;clearTimeout(storeTimer);
  if(!storeFailed)storeTimer=setTimeout(host.flush,240)
};
async function writeBackup(name,text){
  if(!window.showSaveFilePicker)return toast('当前环境无法选择文件，请在工作区保留副本');
  try{
    const target=await window.showSaveFilePicker({suggestedName:name.replace(/[\\/:*?"<>|]/g,'_')});
    const stream=await target.createWritable();
    await stream.write(text);await stream.close();
    if(!controller.signal.aborted)toast('备份已保存')
  }catch(error){if(error.name!=='AbortError')toast('未保存备份，请选择可写的非系统盘目录')}
}
function provenance(v,full=false){
  const r=v.record,items=r.items||[];
  const rows=items.map((it,i)=>{
    const label=it.manual?'我的摘写':it.nid?it.title:it.title.includes('本人指定')?'dsh 草稿':it.original?'改写的摘句':it.messageId?'对话原文':it.title;
    const view=it.nid?btn('answerOf:'+v.n+':'+i,'看回答','corner-up-left','light'):host.original(it);
    return '<section class="gb-proofline"><div class="gb-line"><b>'+E(label)+'</b><div class="grow"></div>'+view+'</div>'+
      '<p>'+E(it.text)+'</p>'+(it.condition?note(E(it.condition)):'')+'</section>'
  }).join('');
  if(!full)return '<div class="gb-trace">'+rows+(r.before?'<details><summary>修改前</summary><p>'+E(r.before)+'</p></details>':'')+'</div>';
  return '<div class="gb-trace">'+rows+
    (r.hand?'<details><summary>对照修改前的草稿</summary><p>'+E(r.generated||'空白')+'</p></details>':'')+
    (r.before?'<details><summary>被替换的原文</summary><p>'+E(r.before)+'</p></details>':'')+
    '<div class="gb-line">'+btn('version:'+v.n,'查看 v'+v.n,'history','light')+'<div class="grow"></div>'+
    btn('source:'+v.n,'收起','chevron-up','light')+'</div></div>'
}
function storedVersion(d,n){
  const v=d.versions.find(x=>x.n===n)||version(d);
  const items=v.record.items||[];
  const trail='<div class="gb-history">'+d.versions.slice().reverse().map(x=>
    btn('version:'+x.n,'v'+x.n,'',x.n===v.n?'active':'light')).join('')+'</div>';
  modal('历史版本',trail+
    note(E(v.label)+'　'+fmt(v.time,true))+'<h3>'+E(v.title)+'</h3>'+
    '<p class="gb-reading">'+E(words(v.blocks))+'</p>'+
    (items.length?'<details><summary>查看 '+items.length+' 条来源</summary>'+provenance(v,true)+'</details>':''),
    btn('compare:'+v.n,'比较版本','columns-2','light','',d.versions.length<2)+
    '<div class="grow"></div>'+(v.n!==version(d).n?btn('restore:'+v.n,'恢复此版','history','outline','',!!d.proposal?.waiting):'')+
    btn('close','完成','','primary'),'versions','big')
}
function inputChoices(d){
  modal('整理所选内容',
    '<div class="menulist">'+btn('gbAsk','带着原句继续追问','corner-up-left')+
    (checked().length===2?btn('mutex','两句话的条件不一致','split'):'')+
    btn('gbPlace','选择写入位置','notebook-pen')+'</div>')
}
function reviseTarget(p){
  const b=block(p.bid);
  if(p.after)return '<div class="gb-before"><span>接在这段后面</span><p>'+E(cut(b.t,100))+'</p></div>';
  if(!p.before)return '';
  return '<div class="gb-before"><span>原句</span><p>'+E(cut(b.t.slice(0,p.from).slice(-32),32))+
    '<del>'+E(p.before)+'</del>'+E(cut(b.t.slice(p.from+p.before.length),32))+'</p></div>'
}
function readingText(d,p){
  return d.blocks.map(b=>b.id!==p.bid?b.t:p.after?b.t+'\n\n'+p.text:
    b.t.slice(0,p.from)+p.text+b.t.slice(p.from+p.before.length)).join('\n\n')
}
function reorder(from,to){
  if(current().proposal||from===to||!Number.isInteger(from)||!Number.isInteger(to))return;
  if(!current().tray[from]||!current().tray[to])return;
  moveTray(from,to);
  q('[data-do="gbPick:'+to+'"]')?.focus()
}

function copyForArchive(d){
  const doc=clone(d);
  delete doc.sentQuestions;delete doc.request;delete doc.alt;doc.proposal=null;
  for(const n of doc.nodes){
    n.draft='';
    for(const a of n.answers){delete a.input;delete a.omit}
  }
  return doc
}
async function localBooks(){
  modal('本机副本',note('正在打开工作区…'));
  const panel=$('dialog').querySelector('.mbody');
  try{
    const items=await host.bridge.list();
    if(!panel.isConnected||!$('dialog').open)return;
    modal('本机副本',note('打开后可在当前对话继续写，原副本不变。')+
      (items.length?items.map(({title,time,id})=>
        '<div class="gb-line">'+btn('gbLoad:'+id,E(cut(title,18)),'notebook-tabs','link')+
        '<div class="grow"></div><small>'+fmt(time)+'</small>'+ib('gbRemove:'+id,'trash-2','删除这份副本')+'</div>'
      ).join(''):note('还没有在本机保留的副本。')))
  }catch(error){toast(error.message)}
}
async function loadLocal(id){
  try{
    const doc=JSON.parse((await host.bridge.open(id)).data);
    if(!safeDoc(doc))throw Error('这份副本已经不可用。');
    if(controller.signal.aborted||!storeLoaded||!$('dialog').open)return;
    if(current()&&!sync())return;
    doc.id=uid();doc.trash=0;doc.example=false;doc.proposal=null;
    db.docs.unshift(doc);db.intro=false;switchTo(doc)
  }catch(error){toast(error.message)}
}
async function saveLocal(d){
  try{
    const doc=copyForArchive(d);if(!safeDoc(doc))throw Error('请先检查笔记是否完整。');
    await host.bridge.archive(doc.title,JSON.stringify(doc));
    if(controller.signal.aborted)return;
    closeDialog();toast('副本已保存在本机','gbLocal','查看')
  }catch(error){toast(error.message,'gbBackup','另存备份')}
}
function storagePanel(){
  host.flush();
  modal('保存与恢复',
    note(storeFailed?E(storeFailed)+' 当前修改未保存，切换前请另存备份。':storeDirty||saving?'正在保存…':'笔记按对话自动保存。')+
    '<div class="menulist">'+btn('gbFolder','工作区目录','folder')+
    note(E(folder||'尚未连接工作区'))+
    (current()?btn('gbBackup','备份这篇笔记','download'):'')+
    btn('gbLocal','打开本机副本','hard-drive')+btn('upload','从备份恢复','upload')+btn('gbForget','清除这个对话的笔记','trash-2','danger')+'</div>')
}
async function switchFolder(){
  const path=$('gbFolderPath').value.trim();
  if(!path)return toast('请输入完整目录路径。');
  await host.flush();
  if(controller.signal.aborted||!$('dialog').open)return;
  if(storeDirty&&storeFailed&&!$('gbProceed')?.checked)return toast('尚有未保存修改，请先备份并确认。');
  $('dialog').inert=true;
  try{
    await host.bridge.configure(path);
    if(controller.signal.aborted)return;
    closeDialog();await host.readStore();
    if(!storeFailed)toast('已打开工作区')
  }catch(error){toast(error.message)}
  finally{if(!controller.signal.aborted)$('dialog').inert=false}
}
async function clearBooks(){
  await host.flush();
  if(controller.signal.aborted||!$('dialog').open)return;
  if(storeFailed)return toast(storeFailed);
  const next=initial();host.start(next);
  $('dialog').inert=true;
  try{
    const res=await host.bridge.save(host.sessionId,JSON.stringify(next),etag);
    if(controller.signal.aborted)return;
    etag=res.etag;clearTimeout(saveTimer);clearTimeout(task?.timer);task=null;
    db=next;cache={};switchTo(current())
  }catch(error){failedStore(error)}
  finally{if(!controller.signal.aborted)$('dialog').inert=false}
}
function noteMenu(d){
  cache.item=d.id;
  modal(d.title,'<div class="menulist">'+btn('rename:'+d.id,'重命名','pencil')+
    (host.frame?btn('gbPair',host.mode==='pair'?'展开笔记':'与对话并排','columns-2'):'')+
    btn('gbPaste','粘贴原句','quote')+btn('version:0','历史版本','history')+btn('gbStory','试试更新笔记','book-open')+
    (d.nodes.length?btn('graph','问题路径','git-branch'):'')+
    (d.tray.length&&!d.proposal?btn('gbOrganize','整理摘句','quote'):'')+
    btn('export','分享正文','corner-up-left')+
    btn('gbCopyNote','复制正文','copy')+
    btn('duplicate:'+d.id,'创建副本','file-plus-2')+
    btn('gbStore','在本机保留副本','hard-drive')+btn('settings','保存与恢复','hard-drive')+
    btn('delete:'+d.id,'移入回收站','trash-2','danger')+'</div>')
}
function askForPlace(d){
  const b=targetBlock(d);
  const pos=d.blocks.map((z,i)=>'<option value="'+z.id+'" '+(z.id===b.id?'selected':'')+'>'+
    (i+1)+'　'+E(cut(z.t||'空白段落',28))+'</option>').join('');
  const mode=currentRange(d,b);
  modal('写到哪里？','<label>位置<select id="gbBlock">'+pos+'</select></label>'+
    '<label class="gb-choice"><input name="how" type="radio" value="all" '+(mode==='all'?'checked':'')+'>替换这段</label>'+
    '<label class="gb-choice"><input name="how" type="radio" value="end" '+(mode==='end'?'checked':'')+'>写在这段后面</label>',
    btn('close','取消')+btn('gbSetPlace','确定','','primary'))
}
function currentRange(d,b){
  return !b.t.trim()?'all':u.placement||(d.example?'all':'end')
}

function braid(d,review){
  const selected=checked(),b=targetBlock(d),p=d.proposal;
  const items=review?p.items:d.tray;
  const head=review?(p.before?'修改这段笔记':'写下这一段'):'选几句写进笔记';
  const cards=items.map((it,i)=>{
    const idx=d.tray.findIndex(row=>row.id===it.id);
    const on=review||it.on;
    const title=(it.title.includes('本人指定')?'dsh 草稿':it.nid?it.title:it.messageId?'对话原文':it.title.startsWith('手动')?'手动摘录':'选自对话')+(it.original?'（已改写）':'');
    const action=review?'gbInspect:'+i:'gbPick:'+i;
    const check=review?icon('chevron-right',15):on?icon('check',15):'';
    return '<div class="gb-quote '+(on?'on':'')+'" data-index="'+i+'" draggable="'+!review+'">'+
      '<button class="gb-choose" data-do="'+action+'" '+(review?'':'aria-pressed="'+!!it.on+'"')+'>'+
        '<span class="gb-source-label"><span>'+(i+1)+'</span>'+E(title)+'<i>'+check+'</i></span>'+
        '<span class="gb-sentence">'+E(cut(it.text,152))+'</span></button>'+
      (review?'':'<div class="gb-options">'+btn('gbSource:'+idx,'查看原文','book-open','light')+
        ib('editMat:'+idx,'ellipsis','整理这条摘句','light')+'</div>')+'</div>'
  }).join('');
  const controls=review?btn('peek',u.peek?'继续编辑':'预览整篇',u.peek?'pen-line':'eye','light'):(d.nodes.length?btn('showBoth','查看问答','messages-square','light'):btn('gbPaste','粘贴原句','plus','light'));
  const submit=selected.length===1?'用这句起草':'合成一段';
  const intro=selected.length&&selected.length<4?'<div class="gb-summary">'+
    selected.map((it,i)=>'<span>'+E(cut(it.text,24))+'</span>').join(icon('plus',12))+'</div>':'';
  const count=selected.length?'<span class="gb-count">'+selected.length+' 句</span>':'';
  const originally=b?.t?.trim()||'';
  const bottom=review?proposal(p):
    '<div class="gb-destination">'+
    '<div class="gb-line">'+btn('gbRead',E(d.title),'notebook-pen','gb-name','打开笔记')+count+'<div class="grow"></div>'+
    (originally||d.blocks.length>1?btn('gbPlace',currentRange(d,b)==='all'?'替换这段':'在这段后面写','chevron-down','light'):'')+'</div>'+
    (originally?'<p class="gb-old">'+E(cut(originally,165))+'</p>':intro)+
    '<div class="gb-actions">'+
    (selected.length?btn('gbAsk','追问','corner-up-left','light')+ib('gbChoices','ellipsis','更多整理方式','light'):'')+
    '<div class="grow"></div>'+
    (selected.length&&!d.example&&!d.request?btn('gbCommission','请 dsh 起草','sparkles','outline','',d.lock):'')+
    (d.lock?btn('mutex','处理分歧','split','primary'):btn('gbStitch:'+b.id,selected.length?submit:'先选一句','git-merge','primary','',!selected.length))+'</div></div>';
  return '<div id="sheet"><section class="gb-loom '+(review?'inReview':'')+'">'+
    '<div class="gb-line gb-where">'+btn(review?'later':'gbRead',E(d.title),'chevron-left','light')+
    (d.example?'<span class="gb-demo">示例</span>':'')+'<div class="grow"></div>'+
    (d.example&&!review?btn('gbLive','整理我的对话','arrow-right','light'):ib('menu','ellipsis','笔记选项','light'))+'</div>'+
    '<div class="gb-line gb-title"><h2>'+head+'</h2><div class="grow"></div>'+controls+'</div>'+
    (d.request&&!review?'<div class="gb-request">收到回答后，点它下方的「摘到笔记」。'+btn('gbCancelRequest','取消合写','','light')+'</div>':'')+
    (cards&&!(review&&u.peek)?'<div class="gb-cards">'+cards+'</div><div class="gb-river"><svg aria-hidden="true"></svg></div>':'')+
    bottom+'</section></div>'
}
function flowLines(){
  const canvas=q('.gb-river svg');
  if(!canvas)return;
  const rect=canvas.getBoundingClientRect(),w=rect.width,h=rect.height;
  if(!w||!h)return;
  const cards=all('.gb-quote'),multirow=cards.at(-1)?.offsetTop!==cards[0]?.offsetTop;
  if(multirow){
    const selected=cards.filter(c=>c.classList.contains('on')).length;
    canvas.innerHTML='<g class="'+(selected?'strong':'')+'"><path d="M'+w/2+' 0v'+h+'"/><circle cx="'+w/2+'" cy="'+(h-2)+'" r="2.5"/></g>';
    return
  }
  canvas.innerHTML=cards.map((el,i)=>{
    const r=el.getBoundingClientRect(),x=r.left+r.width/2-rect.left;
    const enabled=el.classList.contains('on');
    return '<g class="'+(enabled?'strong':'')+'"><path d="M'+x+' 0 C'+x+' '+h*.56+' '+w/2+' '+h*.34+' '+w/2+' '+h+'"/>'+
      '<circle cx="'+x+'" cy="1" r="3"/><circle cx="'+w/2+'" cy="'+(h-1)+'" r="3"/></g>'
  }).join('')
}

host.start=data=>{
  const example=data.docs[0];
  for(const d of data.docs)d.example=true;
  example.tray=example.nodes.slice(1).map(n=>({
    id:uid(),text:getA(n).extract,nid:n.id,aid:getA(n).id,title:n.title,range:'',condition:'',on:false
  }));
  {
    data.intro=host.frame?.blank!==false;
    const book=createDoc('会话笔记','');
    data.docs.unshift(book);data.open=book.id
  }
};
host.refreshNav=()=>{
  if(!host.frame)return;
  if(host.mode==='off'||!db.logged){
    if(navigation?.sessionId===host.sessionId)publish(null);
    return
  }
  if(frames.get(host.sessionId)!==host.frame)return;
  const docs=db.docs.filter(d=>!d.trash&&(d.id===db.open||!d.example||d.proposal)).map(d=>({
    id:d.id,title:d.title,pending:!!d.proposal,active:d.id===db.open
  }));
  const demo=db.docs.find(d=>!d.trash&&d.example&&d.kind==='attention');
  if(demo&&!docs.some(d=>d.id===demo.id))docs.push({id:demo.id,title:demo.title});
  publish({sessionId:host.sessionId,docs})
};
function targetBlock(d){
  return block(d.proposal?.bid)||block(u.dropTarget)||block(u.sel?.bid)||d.blocks[0]
}
// A single quote can go straight into a note. Multiple sources stay opt-in.
function startCapture(d,item){
  if(!sync())return;
  focusBody();u.read=true;u.organize=false;u.trace=null;
  const raw=item.text.trim();
  const parts=raw.split(/(?<=[。！？!?])|\n+/u).map(s=>s.trim()).filter(Boolean);
  const long=len(raw)>180;
  const target=d.blocks.filter(z=>z.t.trim()).at(-1)||d.blocks[0];
  u.capture={...item,doc:d.id,base:version(d).n,target:target.id,before:target.t,
    original:long?'':raw,value:long?'':raw,parts:long?parts:[],long,replace:false};
  u.story=false;
  if(host.mode==='off')switchLayout(true);
  render(true);
  if(!raw)$('gbQuote')?.focus({preventScroll:true})
}
function captureView(d,t){
  const pick=t.long&&!t.original&&!t.manual;
  const existing=d.blocks.some(row=>row.t.trim());
  const label=t.replace?'保存修改':'保存到笔记';
  const selector=pick?'<div class="gb-parts">'+t.parts.slice(0,t.limit||12).map((text,i)=>
    '<button data-do="gbPart:'+i+'">'+E(cut(text,158))+icon('plus',15)+'</button>').join('')+
    (t.parts.length>(t.limit||12)?btn('gbMoreParts','查看更多','chevron-down','light'):'')+'</div>':'';
  return '<section class="gb-capture '+(t.replace?'replacing':'')+'"><div class="gb-line"><strong>'+
    (pick?'想留下哪一句？':t.replace?'更新笔记':'摘到笔记')+'</strong><div class="grow"></div>'+
    ib('gbCancel','x','取消本次摘录','light')+'</div>'+
    (pick?selector+btn('gbManual','自己摘写','pen-line','light'):
      ((existing&&!d.proposal)?'<div class="gb-kind">'+btn('gbAdd','另记一条','','', '',false)+
        btn('gbReplace','更新已有内容','','','',false)+'</div>':'')+
      (t.replace?'<div class="gb-was">'+(d.blocks.length>1?'<label>替换<select id="gbSelect">'+d.blocks.map((b,i)=>'<option value="'+b.id+'" '+(t.target===b.id?'selected':'')+'>'+(i+1)+'　'+E(cut(b.t||'空白段落',36))+'</option>').join('')+'</select></label>':'<span>原文</span>')+'<del>'+E(t.before)+'</del></div>':'')+
      '<textarea id="gbQuote" aria-label="要记下的内容" placeholder="粘贴或写下要记住的话" rows="3">'+E(t.value)+'</textarea>'+
      '<div class="gb-actions">'+(t.long?btn('gbResetPart','重选原句','chevron-left','light'):'')+
      (!d.proposal&&!t.replace&&t.original?btn('gbCollect','收藏原句','bookmark','light','先收进摘句，稍后可以一起整理'):'')+
      '<div class="grow"></div>'+
      (d.proposal?btn('gbCollect','留在摘句中','bookmark','primary','另一次修改还没完成，先保存摘句',!t.value.trim()):
        btn('gbSave',label,'check','primary','',!t.value.trim()||t.replace&&t.value===t.before)))+
      (pick?'':'</div>')+'</section>'
}
function commitCapture(collect){
  const d=current(),t=u.capture;
  if(!t||d.id!==t.doc)return;
  const text=t.value.trim();
  if(!text||len(text)>50000)return toast('请留下 1 到 50,000 个字');
  const source=collect&&d.proposal?text:t.original||text;
  const s={id:uid(),aid:uid(),messageId:t.messageId,nid:'',text:source,title:t.manual?'我的摘写':t.source,manual:!!t.manual,original:collect&&d.proposal&&t.original&&t.original!==text?t.original:undefined,
    on:false,condition:'',range:''};
  const prev=d.tray.find(it=>it.text===source&&it.messageId===s.messageId);
  if(collect){
    if(!prev){s.collected=true;d.tray.push(s);if(!d.proposal)d.rev++}
    u.capture=null;u.read=true;persist();render(true);
    return d.proposal?toast('已保留摘句，完成当前修改后可以整理'):toast(prev?'已经收藏过了':'已收藏原句','gbOrganize','整理摘句')
  }
  const target=block(t.target);
  if(d.proposal||version(d).n!==t.base||!target||target.t!==t.before||dirty(d))return toast('笔记已经变了，先复制你的修改。','gbCopyCapture','复制');
  const after=!t.replace&&!!target.t.trim();
  const p={id:uid(),n:t.base,bid:target.id,from:0,before:after?'':target.t,after,items:[prev||s],
    text,generated:source,rev:d.rev,stale:''};
  const issue=reason(p,d);if(issue)return toast(issue);
  if(!prev)d.tray.push(s);
  d.proposal=p;
  u.capture=null;u.read=true;u.recent=t.base+1;
  confirmPatch()
}
function undoOne(){
  const d=current(),v=version(d),old=d.versions.at(-2);
  if(!old||v.n!==u.recent||dirty(d)||d.proposal)return toast('笔记已经变了，请从历史版本恢复');
  d.blocks=clone(old.blocks);d.links=clone(old.links);d.title=old.title;
  u.recent=null;u.trace=null;u.dropTarget=null;u.sel=null;
  append(d,'撤销修改',{restored:old.n,force:true});render(true);toast('已撤销')
}
function insertWarning(){
  const t=u.transport;
  if(!t||t.type==='clip')return;
  modal('放进 dsh 输入框？',note('不会自动发送。发送后，dsh 可能把文字当作任务执行。如果只想留下笔记，可以直接取消。')+
    box(E(outgoing(t)),'pre'),btn('close','取消')+btn('gbInsert','只放入草稿','corner-up-left','primary'))
}

function primaryNote(){
  const d=current();
  if(d&&!d.example)return d;
  let real=db.docs.find(doc=>!doc.example&&!doc.trash);
  if(!real){real=createDoc('会话笔记','');db.docs.unshift(real)}
  switchTo(real);
  return real
}
function switchLayout(pair){
  host.setMode(pair?'pair':'paper');
  if(!host.frame&&pair&&api.sidebarRight.isFullscreen?.())api.sidebarRight.exitFullscreen?.()
}
function focusBody(){closeFly();closeDialog();u.panel='';u.left=false;u.graph=false}
function readyFor(text){
  focusBody();u.transport=text;
  render(true);$('hostDraft')?.focus({preventScroll:true})
}
function question(value,question=''){
  readyFor({type:'ask',value:question||'请帮我解释这段话，指出其中需要补充的条件。',context:value,include:true})
}
host.receive=item=>{
  if(!$('app')||!db.logged)return;
  if(u.transport&&u.transport.type!=='draft'&&u.transport.value.trim())return toast('请先处理当前输入，文字仍保留在这里');
  if($('dialog').open)return toast('请先处理当前窗口');
  if(u.capture&&u.capture.value.trim())return toast('请先保存或取消这次摘录');
  db.intro=false;
  const d=primaryNote();
  if(!d.request||!item.text)return startCapture(d,item);
  readyFor({type:'clip',value:item.text,original:item.text,source:item.source,messageId:item.messageId,doc:d.id})
};
host.handoff=()=>{
  if(!sync())return;
  const d=current(),v=version(d);
  if(!words(v.blocks).trim())return toast('先写下要带回会话的正文');
  readyFor({type:'draft',doc:d.id,n:v.n,value:words(v.blocks),title:v.title,full:true,
    needs:!!(d.proposal||pending(d).length)})
};
function outgoing(t){
  return t.type==='draft'?(t.full?t.title+'\n\n':'')+t.value:
    (t.type==='ask'&&t.include?t.context+'\n\n':'')+t.value
}
function commission(d){
  if(!sync()||!checked().length||d.proposal||d.lock)return;
  const b=targetBlock(d),items=clone(checked());
  readyFor({type:'ask',title:'请 dsh 起草',include:true,
    value:'仅用上面这些材料写成一段连贯的学习笔记。保留各自的适用条件，不确定处明确标注，只输出候选段落。',
    context:items.map((it,i)=>'['+(i+1)+'] '+(it.condition?it.condition+'，':'')+it.text).join('\n'),
    request:{items,bid:b.id,after:currentRange(d,b)==='end',n:version(d).n,doc:d.id,base:b.t,rev:d.rev}})
}
function applyReply(){
  const d=current(),r=d.request,t=u.transport;
  if(!r||t?.type!=='clip'||d.proposal)return;
  if(!t.value.trim()||len(t.value)>50000)return toast('请检查回答是否为空或过长');
  if(r.doc!==d.id||version(d).n!==r.n||d.rev!==r.rev||dirty(d)||block(r.bid)?.t!==r.base){
    return toast('原段或摘句已变，请先放入候选重新选择')
  }
  const reply={id:uid(),aid:uid(),title:t.source+' · 本人指定的合写结果',text:t.value,condition:'',messageId:t.messageId};
  if(t.value!==t.original&&t.original&&len(t.original)<=50000)reply.original=t.original;
  const items=[...r.items,reply];
  u.transport=null;u.dropTarget=r.bid;delete d.request;
  u.read=false;beginProposal({bid:r.bid,before:r.after?'':r.base,from:0,text:t.value,generated:t.original||t.value,items,multi:true,after:r.after})
}
function sendToComposer(){
  const t=u.transport,d=current();
  if(!t||t.busy)return;
  if(t.type==='draft'&&(t.doc!==d.id||version(d).n!==t.n||dirty(d)))return host.handoff();
  if(t.type==='draft'&&t.needs&&!t.checked)return toast('请核对未写入的内容');
  if(t.request&&!t.include)return toast('合写需要附上所选摘句');
  if(!t.value.trim())return toast('不能插入空白文字');
  const text=outgoing(t);
  t.busy=true;switchLayout(true);
  if(!host.append(text)){t.busy=false;return toast('输入框暂不可用，文字已保留','gbCopy','复制')}
  if(t.type==='ask'){
    if(t.request)d.request=t.request;
    d.sentQuestions=d.sentQuestions||[];
    d.sentQuestions.push({title:t.value,context:t.include?t.context:'',time:Date.now()})
  }
  u.transport=null;u.receipt=t.type==='ask'?'问题':'正文';persist();render(true);
  toast('已放入草稿')
}
function clip(){
  const t=u.transport,d=current();
  if(!t||t.type!=='clip'||t.doc!==d.id)return;
  const el=$('hostDraft'),part=el.value.slice(el.selectionStart,el.selectionEnd);
  const text=(part||el.value).trim();
  if(!text||len(text)>50000)return toast('每条摘句须在 1 至 50,000 字之间');
  const changed=!!t.original&&t.original!==el.value;
  const title=t.source+(changed?' · 已手改':part?' · 片段':'');
  if(d.tray.some(r=>r.text===text&&r.title===title&&r.messageId===t.messageId))return toast('这一句已经摘过了');
  const keepOriginal=changed&&t.original.length<=50000?t.original:undefined;
  d.tray.push({id:uid(),aid:uid(),nid:'',text,title,original:keepOriginal,messageId:t.messageId,condition:'',on:false});
  u.transport=null;u.read=false;u.organize=true;u.tray=true;u.receipt='';u.dropTarget=targetBlock(d).id;u.hideTools=true;
  persist();render(true);q('.gb-quote:last-child')?.scrollIntoView({block:'nearest'})
}
host.original=t=>(t.original?'<details><summary>查看手改前原文</summary><p>'+E(t.original)+'</p></details>':'')+
  (t.messageId?btn('gbLocate:'+encodeURIComponent(t.messageId),'回到原答','corner-up-left','link'):'');
host.byline=v=>{
  const isOpen=u.trace===v.n;
  const action=btn('source:'+v.n,isOpen?'收起出处':v.record.items?.length===1?'查看出处':v.record.items?.length?v.record.items.length+' 条出处':'修改记录','quote','source');
  return '<div class="gb-byline">'+action.replace('<button','<button aria-expanded="'+isOpen+'"')+(u.recent===v.n&&v.n===version(current()).n?btn('gbUndo','撤销','undo-2','light'):'')+(isOpen?provenance(v):'')+'</div>'
};
host.beforeCommit=(p,b)=>{
  u.read=true;u.organize=false;u.recent=version(current()).n+1;
  u.receipt='';u.dropTarget=b.id;u.last=null;
  current().tray.forEach(it=>{it.on=false;if(p.items.some(x=>x.id===it.id))it.collected=false})
};
host.edited=t=>{
  u.receipt='';
  if(!checked().length&&!current().proposal)u.dropTarget=t.dataset.b;
  
  const proof=t.parentElement?.querySelector('.gb-byline');if(proof)proof.hidden=true;
  host.draw()
};
function compose(d){
  if(!sync()||!checked().length||d.lock)return;
  if(d.proposal)return act('plan:tray');
  const b=targetBlock(d),items=clone(checked());
  u.dropTarget=b.id;
  u.plan={kind:'tray',items,bid:b.id,n:version(d).n,range:currentRange(d,b),
    method:d.example?'auto':'join',rev:d.rev};
  make()
}
host.act=(k,v,w)=>{
  const d=current(),t=u.transport;
  if(u.capture&&['doc','new','menu','left','version','history','export','rename','settings','gbPaste'].includes(k)){
    toast('请先保存或取消这次摘录');return true
  }
  if(['doc','new','left','search'].includes(k))db.intro=false;
  switch(k){
  case 'gbCancel':u.capture=null;render(true);return true;
  case 'gbCopyCapture':copyText(u.capture.value);return true;
  case 'gbCollect':commitCapture(true);return true;
  case 'gbSave':commitCapture(false);return true;
  case 'gbUndo':undoOne();return true;
  case 'gbManual':u.capture.manual=true;render();$('gbQuote')?.focus();return true;
  case 'gbResetPart':u.capture.manual=false;u.capture.original='';u.capture.value='';render();return true;
  case 'gbMoreParts':u.capture.limit=(u.capture.limit||12)+12;render();return true;
  case 'gbPart':u.capture.original=u.capture.value=u.capture.parts[Number(v)];render();return true;
  case 'gbAdd':case 'gbReplace':{
    const c=u.capture;c.replace=k==='gbReplace';
    if(!c.replace){const b=d.blocks.filter(z=>z.t.trim()).at(-1)||d.blocks[0];c.target=b.id;c.before=b.t}
    render();return true
  }
  case 'gbStory':closeDialog();u.story=true;render(true);return true;
  case 'gbBegin':u.story=false;db.intro=false;u.read=true;persist();render(true);return true;
  case 'menu':noteMenu(d);return true;
  case 'gbChoices':inputChoices(d);return true;
  case 'source':if($('dialog').open){closeDialog();return true}
    u.trace=u.trace===Number(v)?null:Number(v);render();q('[data-do="source:'+v+'"]')?.focus({preventScroll:true});return true;
  case 'version':case 'history':storedVersion(d,Number(v));return true;
  case 'editMat':{
    const i=Number(v),it=d.tray[i];
    if(!it)return true;
    modal('整理摘句','<p class="gb-reading">'+E(it.text)+'</p><div class="menulist">'+
      btn('up:'+i,'前移','arrow-up','','',!i)+btn('down:'+i,'后移','arrow-down','','',i===d.tray.length-1)+
      btn('drop:'+i,'移除','x','danger')+'</div>');return true
  }
  case 'drop':{const i=Number(v);closeDialog();reviseTray(list=>list.splice(i,1));toast('摘句已移除','undoTray','撤销');return true}
  case 'up':case 'down':closeDialog();reorder(Number(v),Number(v)+(k==='up'?-1:1));return true;
  case 'gbCopyNote':closeDialog();if(sync())copyText(words(d.blocks));return true;
  case 'gbPlace':askForPlace(d);return true;
  case 'gbSetPlace':u.dropTarget=$('gbBlock').value;u.placement=q('input[name="how"]:checked').value;closeDialog();render();return true;
  case 'settings':storagePanel();return true;
  case 'gbFolder':
    modal('工作区目录',note('请选择 C 盘以外的空目录或已有笔记版工作区。切换后打开目标目录中的笔记，原目录不变。')+
      '<input id="gbFolderPath" aria-label="工作区路径" autofocus value="'+E(folder||'D:/GitBrain/Notebook')+'">'+
      (storeDirty&&storeFailed?'<label><input type="checkbox" id="gbProceed"> 已另存备份，放弃当前未保存的修改</label>':''),
      foot('gbSwitch','切换目录'));return true;
  case 'gbSwitch':switchFolder();return true;
  case 'gbStore':
    if(!sync())return true;
    modal('在这台设备上保留副本？',box(E(d.title))+note('副本包含已确认的正文、历史和原句。后续编辑不会更改副本。可在其他对话的「笔记 → 本机副本」中打开。'),
      foot('gbCommitLocal','保留副本'));return true;
  case 'gbCommitLocal':saveLocal(d);return true;
  case 'gbLocal':localBooks();return true;
  case 'gbLoad':loadLocal(v);return true;
  case 'gbRemove':modal('删除这份本机副本？',note('已在对话里打开的笔记会保留。'),foot('gbRemoveNow:'+v,'删除副本'));return true;
  case 'gbRemoveNow':
    host.bridge.remove(v).then(()=>{if(!controller.signal.aborted)localBooks()}).catch(e=>toast(e.message));return true;
  case 'gbBackup':if(!d)return true;pack();return true;
  case 'gbForget':
    modal('清除这个对话的所有笔记？',note('笔记、摘句、修改记录和回收站都会清除。dsh 的聊天记录会保留。'),
      btn('close','取消')+btn('gbClearNow','确认清除','trash-2','danger'));return true;
  case 'gbClearNow':clearBooks();return true;
  case 'gbCommission':commission(d);return true;
  case 'gbReply':applyReply();return true;
  case 'gbCancelRequest':delete d.request;persist();render();return true;
  case 'gbRead':closeDialog();u.read=true;u.organize=false;render(true);return true;
  case 'gbOrganize':closeDialog();u.graph=false;u.read=false;u.organize=true;render(true);return true;
  case 'gbInspect':{
    const it=d.proposal.items[Number(v)];
    if(it.nid&&nd(it.nid))see(it.nid,nd(it.nid).answers.findIndex(a=>a.id===it.aid));
    else modal('原文',box(E(it.text),'pre')+host.original(it));
    return true
  }
  case 'resume':u.read=false;break;
  case 'later':u.read=true;break;
  case 'reject':u.read=false;break;
  case 'gbMore':modal('编辑选项',btn('copyPatch','复制这段文字','copy')+btn('bind',d.proposal.bind?'已关联前提':'关联前提','link-2'));return true;
  case 'gbNav':if(innerWidth<1024){if(!u.capture)act('left')}else api.layout.toggleSidebar();return true;
  case 'gbPair':closeDialog();switchLayout(host.mode!=='pair');return true;
  case 'gbLive':db.intro=false;primaryNote();return true;
  case 'gbAsk':question(checked().map(x=>x.text).join('\n\n'),'请比较这些说法，哪些可以合并，哪些需要保留各自的条件？');return true;
  case 'gbReturn':u.transport=null;render(true);return true;
  case 'gbCopy':if(t)copyText(outgoing(t));return true;
  case 'gbAppend':insertWarning();return true;
  case 'gbInsert':closeDialog();sendToComposer();return true;
  case 'gbClip':clip();return true;
  case 'gbLocate':if(host.locate(decodeURIComponent(v)))closeDialog();else toast('原答当前未加载，保留摘句供核对');return true;
  case 'gbPaste':closeDialog();host.receive({text:'',source:'手动粘贴'});return true;
  case 'gbPick':{
    const it=d.tray[Number(v)];if(!it)return true;
    if(d.proposal&&u.proposalOpen)return true;
    const scroll=q('.gb-cards')?.scrollTop||0;
    reviseTray(()=>it.on=!it.on);q('.gb-cards')?.scrollTo(0,scroll);
    q('[data-do="gbPick:'+v+'"]')?.focus({preventScroll:true});return true
  }
  case 'gbStitch':if(!block(v))return true;u.dropTarget=v;compose(d);return true;
  case 'gbDiagram':u.seeGraph=!u.seeGraph;render();return true;
  case 'gbRequests':
    modal('追问记录',note('这些问题可能还没发出。')+
      d.sentQuestions.map((item,i)=>box(E(item.title)+(item.context?note(E(item.context)):'')+
        btn('gbRepeat:'+i,'基于此问','corner-up-left','link'))).join(''));return true;
  case 'gbRepeat':{const input=d.sentQuestions[Number(v)];question(input.context,input.title);return true}
  case 'gbSource':{
    const item=d.tray[Number(v)];
    if(item.nid)act('origin:'+v);
    else modal(item.title,box(E(item.text),'pre')+host.original(item),
      btn('gbFrom:'+v,'基于这句追问','corner-up-left','primary'));
    return true
  }
  case 'gbFrom':question(d.tray[Number(v)].text);return true;
  case 'fromOld':{const n=nd(v),a=n.answers[Number(w)];question([n.title,a.text,a.extra].filter(Boolean).join('\n'),'请再解释这一步。');return true}
  case 'hostFollow':{const n=nd(v),a=getA(n);question([n.title,a.text,a.extra].filter(Boolean).join('\n'),'请把这里的推理再展开一步。');return true}
  case 'askSel':case 'explain':question(u.sel.text,k==='askSel'?'这里还需要满足什么条件？':'请解释选中的内容，并给一个具体例子。');return true;
  case 'collectMore':if(!d.nodes.length){act('gbPaste');return true}break;
  case 'origin':if(!d.tray[Number(v)]?.nid){act('gbSource:'+v);return true}break;
  case 'tray':case 'composeHere':closeDialog();if(d.tray.length)act('gbOrganize');else act('gbPaste');return true;
  case 'useReply':u.read=false;u.organize=true;break;
  case 'close':if(!$('dialog').open&&t){u.transport=null;render();return true}break;
  }
  return false
};
function transport(d,t){
  const clip=t.type==='clip',ask=t.type==='ask';
  const title=t.type==='ask'&&t.title?t.title:(clip?'摘到笔记':ask?'继续追问':'分享笔记');
  const returning=clip&&d.request&&!d.proposal;
  return '<div id="sheet"><div class="gb-route"><div class="gb-kicker">'+
    icon(clip?'quote':'corner-up-left',16)+(clip?'放入「'+E(d.title)+'」':ask?'会话草稿':'笔记 · v'+t.n)+'</div>'+
    '<h1>'+title+'</h1>'+
    (clip?note(t.original?'选中想保留的句子，或直接修改。':'粘贴你想留下的那段话。'):
      ask?'<label class="gb-choice"><input id="gbInclude" type="checkbox" '+(t.include?'checked':'')+'>附上这次选取的内容</label>'+
        (t.include?'<blockquote>'+E(t.context)+'</blockquote>':''):
        '<label class="gb-choice"><input type="checkbox" id="gbTitle" '+(t.full?'checked':'')+'>包含标题</label>')+
    (clip||ask?'<textarea id="hostDraft" rows="'+(ask?4:7)+'" aria-label="'+(ask?'追问内容':'摘句原文')+'" placeholder="粘贴想保留的原句">'+E(t.value)+'</textarea>':
      '<div class="gb-print">'+(t.full?'<h2>'+E(t.title)+'</h2>':'')+E(t.value)+'</div>')+
    (t.needs?'<label class="gb-choice"><input id="gbReady" type="checkbox" '+(t.checked?'checked':'')+'>仍有提案或待核内容，仅带回当前确认稿</label>':'')+
    (returning?note('这是刚才请 dsh 写的那一段吗？点「用这版改稿」可以先看效果。'):'')+
    (!clip?note('复制后可以粘贴到任意文档。'):'')+
    '<div class="gb-actions">'+btn('gbReturn','返回笔记','chevron-left','light')+'<div class="grow"></div>'+
    (!clip?btn('gbAppend','放入 dsh 草稿','corner-up-left','light','',t.needs&&!t.checked):'')+
    (clip?btn('gbClip','摘下这句','plus',returning?'light':'primary')+(returning?btn('gbReply','用这版改稿','git-merge','primary'):''):btn('gbCopy','复制','copy','primary','',t.needs&&!t.checked))+'</div></div></div>'
}
host.revise=p=>{
  const warning=reason(p),b=block(p.bid);
  const reading=u.peek?readingText(current(),p):'';
  return '<section class="patch gb-proof">'+
    (u.peek?'<p class="gb-reading">'+E(reading)+'</p>':
      reviseTarget(p)+
      '<label class="gb-next"><span>'+icon('pen-line',15)+(p.after?'新增段落':p.before?'修改后':'正文')+'</span><textarea id="patchText" aria-label="修改提案文字" rows="'+
      Math.max(2,Math.min(8,Math.ceil(len(p.text)/24)))+'" placeholder="写下自己的表述">'+E(p.text)+'</textarea></label>')+
    '<div id="blocker" class="hint">'+E(warning)+'</div><div class="gb-actions">'+
    btn('later','稍后再改','clock','light')+btn('reject','放弃修改','','light')+ib('gbMore','ellipsis','更多修改操作','light')+'<div class="grow"></div>'+
    btn('accept',p.after?'添加到笔记':p.before?'替换原句':'写进笔记','check','primary','',!!warning)+'</div></section>'
};
host.sheet=d=>{
  const v=version(d),b=targetBlock(d),t=u.transport;
  const bar='<div class="paperbar gb-bar">'+
    btn('left','笔记'+icon('chevron-down',14),'notebook-tabs','light','打开笔记库')+
    '<div class="grow"></div>'+(!u.capture&&!t&&!db.intro&&!u.story?ib('menu','ellipsis','笔记选项','light'):'')+'</div>';
  if(!u.panel&&!t&&!u.capture&&(u.story||db.intro)){
    return '<section class="center">'+bar+'<div id="gb-demo-slot"></div></section>'
  }
  if(t)return '<section class="center">'+bar+transport(d,t)+'</section>';
  const editing=d.proposal&&u.proposalOpen;
  const locating=editing&&!block(d.proposal.bid);
  const arranging=!d.proposal&&d.tray.length&&(u.organize||d.example&&!u.read&&!originOf(d,b));
  if(!u.capture&&!u.panel&&!u.graph&&!locating&&(editing||arranging)){
    return '<section class="center">'+bar+braid(d,!!editing)+'</section>'
  }
  const waiting=d.tray.filter(it=>it.collected).length;
  const tools=(waiting&&!d.proposal?btn('gbOrganize','整理 '+waiting+' 条收藏','bookmark','light'):'')+
    (d.nodes.length?btn('showBoth','问答','messages-square','light'):'')+
    (d.sentQuestions?.length?btn('gbRequests','追问记录','history','light'):'')+
    (d.kind==='attention'?btn('gbDiagram',u.seeGraph?'收起图解':'看图解','activity','light'):'');
  return '<section class="center">'+bar+(u.graph?graph(d):'')+'<div id="sheet">'+
    '<article class="gb-note">'+
    (d.example?'<span class="gb-demo">示例</span>'+btn('gbLive','整理我的对话','arrow-right','light'):'')+
    '<h1 '+(u.capture?'class="gb-fixed-title"':'data-do="rename" tabindex="0" role="button"')+'>'+E(d.title)+'</h1>'+
    '<span id="sync" hidden>'+syncLabel()+'</span>'+
    (u.capture?captureView(d,u.capture):(tools?'<div class="gb-actions gb-tools">'+tools+'</div>':''))+
    (d.alt?btn('drafts','查看草稿','file-clock','amber'):'')+
    (d.kind==='formula'?btn('condition','调整前提','sliders-horizontal','link'):'')+
    (pending(d).length?btn('conditions',pending(d).length+' 段待复核','list','link'):'')+
    (d.proposal?locating?proposal(d.proposal):btn('resume','继续修改','pen-line','primary'):'')+
    (!u.capture&&!d.example&&!d.tray.length&&!words(d.blocks).trim()?'<div class="gb-start">'+
      note('直接写下想法，或在回答下方点「摘到笔记」。')+'</div>':'')+
    (u.capture?'':d.blocks.map((item,i)=>'<div class="gb-par">'+paragraph(d,item,i)+'</div>').join(''))+
    (u.seeGraph&&d.kind==='attention'?figure():'')+'</article></div></section>'
};
let pendingDraw;
host.draw=()=>{
  host.refreshNav();
  const lesson=$('gb-demo-slot');
  if(lesson&&!lesson.childElementCount)decisionExample(lesson,{state:db.story||(db.story={}),changed:host.save,start:()=>act('gbBegin')});
  cancelAnimationFrame(pendingDraw);
  pendingDraw=requestAnimationFrame(flowLines)
};
host.listen=()=>{
  let dragged;
  root.addEventListener('dragstart',e=>{
    const item=e.target.closest('.gb-quote[draggable=true]');
    if(!item)return;
    dragged=Number(item.dataset.index);
    e.dataTransfer.effectAllowed='move'
  },{signal:controller.signal});
  root.addEventListener('dragover',e=>{
    if(dragged!=null&&e.target.closest('.gb-quote'))e.preventDefault()
  },{signal:controller.signal});
  root.addEventListener('drop',e=>{
    const item=e.target.closest('.gb-quote');
    if(dragged==null||!item)return;
    e.preventDefault();reorder(dragged,Number(item.dataset.index));dragged=null
  },{signal:controller.signal});
  root.addEventListener('dragend',()=>{dragged=null},{signal:controller.signal});
  window.addEventListener('pagehide',host.flush,{signal:controller.signal});
  root.addEventListener('input',e=>{
    if(e.target.id==='hostDraft'&&u.transport)u.transport.value=e.target.value;
    if(e.target.id==='gbQuote'&&u.capture){const c=u.capture;c.value=e.target.value;const save=q('[data-do=gbSave]')||q('.primary[data-do=gbCollect]');if(save)save.disabled=!c.value.trim()||c.replace&&c.before===c.value}
  },{signal:controller.signal});
  root.addEventListener('change',e=>{
    if(e.target.id==='gbSelect'&&u.capture){u.capture.target=e.target.value;u.capture.before=block(e.target.value).t;render();return}
    const t=u.transport;
    if(!t)return;
    const key={gbTitle:'full',gbInclude:'include',gbReady:'checked'}[e.target.id];
    if(key){t[key]=e.target.checked;render()}
  },{signal:controller.signal});
  root.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing&&!composing&&!$('dialog').open&&u.transport){
      e.preventDefault();e.stopImmediatePropagation();act('gbReturn')
    }
  },{capture:true,signal:controller.signal});
  $('dialog').addEventListener('close',()=>{$('app').inert=$('dialog').open},{signal:controller.signal});
};

      const icons={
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
};
const root=host?.root||document, $=id=>root.getElementById(id),q=(s,p=root)=>p.querySelector(s),all=(s,p=root)=>[...p.querySelectorAll(s)];
const paneWidth=()=>host?root.host.clientWidth:innerWidth;
const selection=()=>root.getSelection?.()||window.getSelection();
const controller=new AbortController();
const E=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icon=(k,size=17)=>'<svg class="ic" aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">'+(icons[k]||icons.circle)+'</svg>';
const btn=(cmd,label='',glyph='',cls='',title='',disabled=false)=>'<button type="button" data-do="'+E(cmd)+'" class="btn '+cls+(label?'':' square')+'" '+(disabled?'disabled ':'')+(title?'title="'+E(title)+'" aria-label="'+E(title)+'"':'')+'>'+(glyph?icon(glyph):'')+label+'</button>';
const ib=(cmd,glyph,title,cls='')=>btn(cmd,'',glyph,cls,title);
const clone=o=>JSON.parse(JSON.stringify(o)),uid=()=>Math.random().toString(36).slice(2,11)+Date.now().toString(36);
const len=s=>[...s].length, cut=(s,n=22)=>len(s)>n?[...s].slice(0,n).join('')+'…':s;
const fmt=(tm,full=false)=>new Date(tm).toLocaleString('zh-CN',{...(full?{year:'numeric'}:{}),month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false});
const mobile=()=>!!host||paneWidth()<=850,compact=()=>paneWidth()<=1080;
const logo='<svg viewBox="0 0 38 38" width="34" height="34" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M8 29C8 15 27 23 27 9M8 8v21M14 32C17 23 31 30 32 17"/><circle cx="8" cy="8" r="4"/><circle cx="27" cy="7" r="4"/><circle cx="8" cy="30" r="4"/></g></svg>';
const term='缩放点积注意力',original=term+'根据查询和键计算权重。';
const scaleText='将点积除以 √dₖ，限制其量级。';
const softText='把每个查询的分数转成权重。';
const joint=term+'先把查询与各键的点积除以 √dₖ，再用 softmax 得到权重，对值向量加权求和。';
const expText='查询用于查找，键用于匹配，值包含要汇总的信息。';
const rootQ='如何理解缩放点积注意力？';
function answer(text,extra='',extract=text){return {id:uid(),text,extra,extract,complete:true,time:Date.now()}}
function node(title,parent,a,context=[]){
 return {id:uid(),title,parent:parent?.id||'',parentAid:parent?.answers[parent.at].id||'',answers:[a],at:0,context,time:Date.now(),draft:''}
}
function pages(text){return text.replace(/\r\n?/g,'\n').split(/\n\s*\n/).map(t=>({id:uid(),t}))}
const words=blocks=>blocks.map(b=>b.t).join('\n\n');
function snapshot(d,n,label,record={},time=Date.now()){
 return clone({n,title:d.title,blocks:d.blocks,links:d.links,label,record,time})
}
function createDoc(title,body,kind='page'){
 const d={id:uid(),title:title.trim()||'未命名笔记',kind,blocks:pages(body),versions:[],nodes:[],trash:0,links:[],tray:[],rev:0,star:false,proposal:null};
 d.versions.push(snapshot(d,1,'创建笔记'));return d
}
function initial(){
 const d=createDoc('Transformer 学习笔记','目录 · '+term+'\n\n'+original+'\n\n下一节讨论多头注意力。','attention');
 const now=Date.now(),seed=d.blocks;
 d.versions=[];d.blocks=seed.slice(0,1);d.versions.push(snapshot(d,1,'创建笔记',{},now-864e5*2));
 d.blocks=seed.slice(0,2);d.versions.push(snapshot(d,2,'补充注意力定义',{},now-864e5));
 d.blocks=seed;d.versions.push(snapshot(d,3,'添加下一节提纲',{},now-3e5));d.star=true;
 const a=node(rootQ,null,answer(expText),[term]);
 const b=node('为什么要缩放？',a,answer('当查询和键的分量相互独立、均值为 0 且方差为 1 时，点积的方差会随维度增大。这可能让 softmax 的输出过于集中。', scaleText,scaleText),[term,expText]);
 const c=node('softmax 做什么？',a,answer(softText,'每个位置的权重非负，总和为 1。分数差越悬殊，最高分的位置越受关注。'),[term,expText]);
 d.nodes=[a,b,c];d.diagramId=seed[1].id;
 const e=createDoc('注意力计算例题','本例 dₖ = 64，原始点积分数为 16。\n\n除数 √dₖ = 8。\n\n缩放后得分为 16 ÷ 8 = 2。\n\n对照例保持 dₖ = 64。\n\n附录 · 点积与归一化','formula');
 e.links=[1,2].map(i=>({id:uid(),source:e.blocks[0].id,target:e.blocks[i].id,base:e.blocks[0].t})); e.versions=[snapshot(e,1,'算例与关联',{},now-864e5)];
 const f=createDoc('线性代数','向量的点积\n\n两个等长向量的对应分量相乘，再把结果加起来。\n\n点积既受方向影响，也受向量长度影响。','layers');
 const g=createDoc('概率与统计','条件概率\n\n袋子里放两颗红球、两颗蓝球，依次不放回地抽取。\n\n如果不知道第一次抽到了什么，第二次是红球的概率是多少？','prob');
 f.versions[0].time=now-1728e5;g.versions[0].time=now-2592e5;
 return {docs:[d,e,f,g],open:d.id,logged:true,permit:false}
}
const key='gitbrain.prototype.note.3';
let storage=true,saved,db;
storage=false;
const current=()=>db.docs.find(d=>d.id===db.open&&!d.trash);
const version=d=>d.versions.at(-1);
const nd=id=>current()?.nodes.find(n=>n.id===id);
const block=id=>current()?.blocks.find(b=>b.id===id);
const getA=n=>n?.answers[n.at],checked=()=>current().tray.filter(x=>x.on);
db=db||host?.restore()||initial();
if(host)host.start(db);
function dirty(d){const v=version(d);return d.title!==v.title||JSON.stringify(d.blocks)!==JSON.stringify(v.blocks)}
function pending(d){return d.links.filter(l=>d.blocks.find(b=>b.id===l.source)?.t!==l.base||!d.blocks.some(b=>b.id===l.target))}
function persist(){

 if(host)host.save();
 if($('sync'))$('sync').innerHTML=syncLabel()
}
function fresh(d,opening=false){
 const b=d?.blocks.find(v=>v.id===d.diagramId)||d?.blocks[0];
 const i=b?.t.indexOf(term)??-1;
 const focus=d?.nodes[1]||d?.nodes[0];
 return {sel:b?{bid:b.id,from:Math.max(0,i),text:i!==-1?term:b.t}:null,
  focus:focus?.id,parent:focus?.id,left:false,panel:opening&&!host?'ask':'',graph:false,tray:false,dim:64,fly:'',style:'',peek:false,history:false,proposalOpen:!!d?.proposal&&!d.proposal.parked,reset:false,bring:[],omit:getA(focus)?.omit?.slice()||[],take:'',target:'all',mode:'auto',q:getA(focus)?.input||'',height:210,zoom:paneWidth()<542?Math.max(.45,(paneWidth()-16)/520):1,notesScroll:0,graphScroll:0}
}
let u=fresh(current(),db.logged&&current()?.kind==='attention'),task=null,toastTimer,saveTimer,online=true,fault='',scene='',cache={},resizeW=0;
function toast(msg,act='',label=''){
 clearTimeout(toastTimer);const target=$('dialog').open?$('dialogNotice'):$('snack');target.innerHTML=icon('info')+'<span>'+E(msg)+'</span>'+(act?btn(act,label):'');
 toastTimer=setTimeout(()=>target.innerHTML='',4200)
}
function closeDialog(){if($('dialog').open)$('dialog').close();scene=''}
function modal(title,body,footer='',name='',size=''){
 const m=$('dialog');scene=name;m.className=size;
 m.innerHTML='<div class="mhead"><h2>'+E(title)+'</h2>'+ib('close','x','关闭')+'</div><div class="mbody">'+body+'</div><div id="dialogNotice" role="status"></div>'+(footer?'<div class="mfoot">'+footer+'</div>':'');
 if(!m.open){if(host){m.show();$('app').inert=true}else m.showModal()}q('[autofocus]',m)?.focus();q('.mbody',m).scrollTop=0;
}
const foot=(act,l,dis=false,back='close',bk='取消')=>btn(back,bk,'','outline')+btn(act,l,'','primary','',dis);
const note=t=>'<p class="hint">'+t+'</p>', box=(t,cls='')=>'<div class="box '+cls+'">'+t+'</div>';
function append(d,label,record={}){
 if(!dirty(d)&&!record.force)return false;
 d.versions.push(snapshot(d,version(d).n+1,label,record));
 if(d.proposal)d.proposal.stale='version';
 persist();return true
}
function sync(d=current()){
 clearTimeout(saveTimer);
 if(!d||!db.logged)return false;
 if(!online){persist();toast('仅本机草稿，恢复连接后再试','sync','保存状态');return false}
 if(len(d.title)>100||len(words(d.blocks))>50000){toast('内容超限，请缩短后保存');return false}
 if(!d.title.trim())d.title='未命名笔记';
 const added=append(d,'手动编辑');persist();
 if(added)render();return true
}
function schedule(){
 persist();clearTimeout(saveTimer);
 if(online)saveTimer=setTimeout(()=>{if(!root.activeElement?.matches('.edit:focus')||!composing)sync()},2000)
}
function switchTo(d,opening=false){
 clearTimeout(saveTimer);closeDialog();closeFly();
 db.open=d?.id||'';u=fresh(d,opening);u.left=false;
 if(d?.proposal?.waiting)u.proposalOpen=true;
 persist();render(true)
}
function syncLabel(){
 if(host&&current())return (dirty(current())?'编辑中 · ':'')+'v'+version(current()).n+icon('history',14);
 const d=current();if(!d)return '';
 return (!storage?icon('cloud-off')+'本次会话':dirty(d)?icon('clock')+(online?'本机已存':'等待同步'):icon('check-check')+'已保存')+'<span class="sep"></span>v'+version(d).n
}
function download(name,text,type){return writeBackup(name,text,type)}
async function copyText(text){
 try{if(fault==='clipboard'){fault='';throw Error()}await navigator.clipboard.writeText(text);toast('已复制到剪贴板')}
 catch{modal('尚未复制',note('剪贴板不可用。请手动复制已选的文字，或下载同一份内容。')+'<textarea id="manualCopy" readonly>'+E(text)+'</textarea>',btn('close','关闭')+btn('copyDownload','下载文本','download','primary'));$('manualCopy').select()}
}

// A self-contained numerical example. Every strand is grouped by its destination.
function figure(){
 const z=[8,4,0].map(x=>Math.exp(x/Math.sqrt(u.dim))),w=z.map(v=>v/z.reduce((a,b)=>a+b,0));
 const colors=['#5047e8','#008771','#da6026'];
 const dots=Array.from({length:19},(_,i)=>'<path d="M'+(74+i*26)+' 20v149" stroke="#8a89a8" stroke-dasharray="1 5" opacity=".38"/>').join('');
 const title=(x,y,text,color,size=13,anchor='middle')=>'<text x="'+x+'" y="'+y+'" font-family="Consolas,monospace" font-size="'+size+'" font-weight="600" fill="'+color+'" text-anchor="'+anchor+'">'+text+'</text>';
 const ribbons=w.map((weight,j)=>{
   const v=weight*88,Y=38+j*58,c=colors[j],origin=97+j*22-22;
   return '<g class="strand">'+Array.from({length:24},(_,i)=>{
    const f=i/23-.5;
    const d='M56 '+(Y+f*9)+' C125 '+(Y+f*23)+',150 '+(200-j*106+f*36)+',235 '+(origin+f*92)+' C310 '+(-6+j*96+f*90)+',365 '+(28+j*67-f*74)+',435 '+(origin-f*70)+' C491 '+(origin-f*50)+',490 '+(Y+f*v)+',535 '+(Y+f*v);
    return '<path d="'+d+'" fill="none" stroke="'+c+'" stroke-width=".85" opacity="'+(.42+weight*.52)+'"/>'+(i%10===0?'<circle r="2.1" fill="'+c+'" class="particle"><animateMotion dur="'+(5+j*.84)+'s" begin="-'+(i*.24)+'s" repeatCount="indefinite" path="'+d+'"/></circle>':'')
   }).join('')+title(31,Y+5,[8,4,0][j],c,16)+'<circle r="3" cx="54" cy="'+Y+'" fill="'+c+'"/><rect x="535" y="'+(Y-v/2-1)+'" width="5" height="'+(v+2)+'" rx="2" fill="'+c+'"/>'+title(551,Y+5,(weight*100).toFixed(1)+'%',c,15,'start')+'</g>'
 }).join('');
 const svg='<svg viewBox="0 0 615 195" aria-label="左侧为点积分数，中间为缩放与 softmax，右侧的色条高度按计算得到的权重绘制" role="img">'+dots+ribbons+'</svg>';
 return '<section class="figure" contenteditable="false"><div class="figtitle"><span>'+icon('activity',17)+' 注意力权重</span><div class="grow"></div>'+ib('figureInfo','maximize-2','展开图解与试算')+'</div><button data-do="figureInfo" class="art" title="查看计算过程">'+svg+'</button><div class="figfoot"><span>维度 <i>dₖ</i></span><div class="seg">'+[4,16,64,256].map(n=>btn('dim:'+n,''+n,'',u.dim===n?'chosen':'')).join('')+'</div><div class="grow"></div><span class="factor">÷ '+Math.sqrt(u.dim)+'</span></div></section>'
}
function showFigure(){
 const scores=[8,4,0],powers=scores.map(v=>Math.exp(v/Math.sqrt(u.dim))),total=powers.reduce((a,b)=>a+b,0);
 const table='<table class="math"><thead><tr><th>点积</th><th>除以 √dₖ</th><th>取指数</th><th>归一化权重</th></tr></thead><tbody>'+scores.map((v,j)=>'<tr><td>'+v+'</td><td>'+v/Math.sqrt(u.dim)+'</td><td>'+powers[j].toFixed(3)+'</td><td>'+(powers[j]/total*100).toFixed(1)+'%</td></tr>').join('')+'</tbody></table>';
 modal('缩放如何影响权重',figure()+table+note('流线显示分数与权重的对应关系。线束末端的竖条按一行分数 [8, 4, 0] 实时计算，右端数字给出各自权重。每项先除以 √dₖ，再通过 softmax 归一化。')+box('dₖ = '+u.dim+'　·　除数 '+Math.sqrt(u.dim)+'　·　缩放后 ['+[8,4,0].map(x=>x/Math.sqrt(u.dim)).join(', ')+']')+note('这里只做试算，正文保持原样。图解不会随净稿导出。'),btn('close','回到笔记','check','primary'),'figure','big')
}
function graph(d){
 const layout=Object.create(null),depths={},slots={},edges=[],cards=[];
 let high=0,wide=0;
 function place(n){
  if(layout[n.id])return layout[n.id];
  const parent=nd(n.parent),level=parent?place(parent).level+1:0;
  const top=Math.max(slots[level]||0,parent?layout[parent.id].top:0);
  slots[level]=top+62;const left=level*252+30;
  high=Math.max(high,top+80);wide=Math.max(wide,left+230);
  return layout[n.id]={left,top,level}
 }
 for(const n of d.nodes){
  const {left,top}=place(n),p=layout[n.parent];
  const used=d.tray.some(x=>x.nid===n.id&&x.on);
  if(p)edges.push('<path d="M'+(p.left+196)+' '+(p.top+32)+' C'+(left-28)+' '+(p.top+32)+' '+(left-28)+' '+(top+32)+' '+left+' '+(top+32)+'" stroke="#a3abd1" fill="none" stroke-width="1.7"/>');
  if(used)edges.push('<path d="M'+(left+178)+' '+(top+33)+' h35 v20" stroke="#059582" stroke-dasharray="4 3" fill="none"/>');
  cards.push('<button data-do="view:'+n.id+'" class="gitem '+(u.focus===n.id?'chosen':'')+'" style="top:'+(top+11)+'px;left:'+left+'px">'+icon(used?'quote':'git-branch',14)+E(cut(n.title,9))+(used?'<small>取材</small>':'')+'</button>')
 }
 return '<section class="graph" style="height:'+u.height+'px"><div class="grtop">'+icon('workflow')+' 探索图<span class="hint">实线追问 · 虚线取材</span><div class="grow"></div>'+ib('minus','minus','缩小')+ib('plus','plus','放大')+ib('tall','panel-top','调节高度')+ib('graph','x','收起图谱')+'</div><div id="gscroll"><div style="width:'+wide*u.zoom+'px;height:'+high*u.zoom+'px"><div class="gnodes" style="transform:scale('+u.zoom+')"><svg width="'+wide+'" height="'+high+'">'+edges.join('')+'</svg>'+cards.join('')+'</div></div></div><div id="gdrag"></div></section>'
}

function nav(d){
 const recent=db.docs.filter(x=>!x.trash).sort((a,b)=>version(b).time-version(a).time);
 const item=x=>'<div class="docitem '+(d===x?'selected':'')+'"><button data-do="doc:'+x.id+'"><span class="file '+x.kind+'">'+icon(({attention:'book-open-text',formula:'sigma',layers:'layers',prob:'boxes'})[x.kind]||'file-text',16)+'</span><span>'+E(x.title)+'</span></button>'+ib('docMenu:'+x.id,'ellipsis','笔记选项')+'</div>';
 return '<aside id="nav"><div class="brand">'+logo+'<b>GitBrain</b><div class="grow"></div>'+ib('left','panel-left','收起笔记栏')+'</div><div class="navbody">'+
 '<div class="newrow">'+btn('new','新建笔记','plus','primary')+btn('newMenu','','chevron-down','primary','更多创建方式')+'</div>'+
 btn('search',host?'搜索笔记':'搜索笔记<kbd>Ctrl K</kbd>','search','search')+
 '<div class="nscroll"><div class="section">我的笔记<span>'+recent.length+'</span></div>'+recent.map(item).join('')+
 (d?'<div class="line"></div><button class="section historytitle" data-do="history">'+icon('history')+'版本历史'+icon(u.history?'chevron-down':'chevron-right',14)+'</button><div class="timeline">'+d.versions.slice().reverse().slice(0,u.history?50:3).map((v,i)=>'<button data-do="version:'+v.n+'"><i></i><span><em>v'+v.n+'</em> '+E(v.label)+(i===0?'<small>当前</small>':'')+'<time>'+fmt(v.time)+'</time></span></button>').join('')+'</div>':'')+'</div>'+
 '<div class="navbottom">'+(host?btn('gbLocal','本机副本','hard-drive'):'')+btn('host',host?'粘贴会话原句':'从 dsh 取材','quote')+btn('trash','回收站','trash-2')+btn('settings',host?'保存与恢复':'演示设置','settings')+'</div></div></aside>'
}
function paperbar(d){
 return '<div class="paperbar"><button data-do="left" title="打开笔记库" class="identity">'+logo+'GitBrain '+icon('chevron-down',14)+'</button><div class="grow"></div>'+
 btn('version:0',syncLabel(),'','status','保存与版本历史').replace('<button','<button id="sync"')+ib('menu','ellipsis','笔记选项')+
 (!host&&u.panel&&!mobile()?ib('chatOnly','panel-right-close','收起笔记'):'')+'</div>'
}
function paragraph(d,b,i){
 const s=u.sel,sel=s?.bid===b.id&&s.text&&b.t.slice(s.from,s.from+s.text.length)===s.text;
 const p=d.proposal,active=p&&u.proposalOpen&&p.bid===b.id;
 const area=u.tray&&(block(u.dropTarget)?.id||block(u.sel?.bid)?.id||d.blocks[0].id)===b.id;
 const mark=active?{text:p.before,from:p.from}:sel&&!u.hideTools&&(u.fly||u.showMark||area||d.diagramId===b.id)?s:null;
 const matches=mark&&b.t.slice(mark.from,mark.from+mark.text.length)===mark.text;
 const html=matches&&mark.text?E(b.t.slice(0,mark.from))+'<mark class="'+(active?'target':'')+'">'+E(mark.text)+'</mark>'+E(b.t.slice(mark.from+mark.text.length)):E(b.t);
 const source=originOf(d,b),links=pending(d).filter(l=>l.target===b.id);
 const badge=source&&host?host.byline(source):source?btn('source:'+source.n,'已写入 v'+source.n+' · '+(source.record.items?.length||0)+' 条来源','quote','source','为何这样写')+(source.n===version(d).n?btn('export','带回会话','corner-up-left','source backChat'):''):'';
 const ref=links.length?btn('conditions','待查','circle-alert','source amber'):'';
 const art=!host&&d.kind==='attention'&&d.diagramId===b.id&&!u.hideArt;
 return '<div class="block" id="b'+b.id+'">'+ib('selectBlock:'+b.id,'grip-vertical','选择整段或更多操作','handle')+
 '<div class="edit '+(d.kind==='attention'&&i===0?'lead':'')+'" role="textbox" aria-label="第 '+(i+1)+' 段" data-b="'+b.id+'" data-place="输入正文，或选中文字提问…" contenteditable="plaintext-only" spellcheck="false">'+html+'</div>'+badge+ref+
 (!host&&area?tray(d):'')+
 (active?proposal(p):'')+(art?figure():'')+'</div>'
}
function workspace(d){
 if(host)return host.sheet(d);
 const p=d.proposal;
 return '<section class="center">'+
 paperbar(d)+(u.graph?graph(d):'')+'<div id="sheet"><article><div class="dochead"><h1 data-do="rename" tabindex="0" role="button">'+E(d.title)+'</h1></div>'+
 (d.alt?btn('drafts','本机草稿待处理','file-clock','amber'):'')+
 (d.kind==='formula'?'<div class="notice">'+icon('flask-conical')+' 条件实验'+btn('condition','调整前提','sliders-horizontal','link')+btn('conditions','复核 '+pending(d).length,'list','link')+'</div>':'')+
 (pending(d).length&&d.kind!=='formula'?btn('conditions',pending(d).length+' 段待复核','circle-alert','amber'):'')+
 (p&&!u.proposalOpen?btn('resume','继续审核暂存修改','pen-line','outline'):'')+
 (p&&u.proposalOpen&&!block(p.bid)?proposal(p):'')+
 d.blocks.map((b,i)=>paragraph(d,b,i)).join('')+
 '<div class="endline">'+btn('addBlock','添加段落','plus')+'</div></article></div>'+
 ((d.tray.length&&!u.tray&&!u.proposalOpen)||!u.panel||mobile()?'<div class="returnbar">'+(d.tray.length&&!u.tray&&!u.proposalOpen?btn('composeHere','已摘 '+d.tray.length+' 句','quote','link'):'')+'<div class="grow"></div>'+((!u.panel||mobile())?btn('showBoth',host?'本稿问题与追问':'回到会话','messages-square','light'):'')+'</div>':'')+'</section>'
}
function originOf(d,b){
 for(let i=d.versions.length-1;i>=0;i--){
  const v=d.versions[i];
  if(v.blocks.find(x=>x.id===b.id)?.t!==b.t)return null;
  if(v.record.target===b.id)return v;
  if(v.record.restored)i=v.record.restored
 }
}
function render(reset=false){
 if(!u.panel)u.chatOnly=false;
 const d=current(),app=$('app'),sheet=$('sheet'),scroll=reset?0:sheet?.scrollTop||0;
 const side=reset?0:$('queryScroll')?.scrollTop||0;
 const gs=$('gscroll'),gxy=gs?[gs.scrollLeft,gs.scrollTop]:[0,0];
 const focused=root.activeElement,anchor=focused?.dataset?.b;
 const writing=focused?.id==='prompt'?[focused.selectionStart,focused.selectionEnd]:null;
 let offset=0;
 if(anchor&&selection()?.rangeCount){
  const r=selection().getRangeAt(0).cloneRange();r.selectNodeContents(focused);r.setEnd(selection().anchorNode,selection().anchorOffset);offset=r.toString().length
 }
 if(!db.logged){app.innerHTML='<div class="login">'+logo+'<h1>进入我的笔记</h1>'+note('本地演示身份 · 登录不会连接外部服务')+btn('login','进入个人空间','user-round','primary')+'</div>';return}
 app.className=(u.left?'navOn ':'')+(u.panel?'asideOn ':'')+(u.tray?'trayOn':'');
 app.style.setProperty('--rw',resizeW?resizeW+'px':'47%');
 app.innerHTML=(u.left?nav(d):'')+(u.left?'<button class="veil" data-do="left" aria-label="关闭列表"></button>':'')+
 (d?'<main><div class="layout '+(u.chatOnly?'chatOnly':'')+'">'+(u.panel?explore(d)+'<div id="resize"></div>':'')+workspace(d)+(u.panel&&!host?'<svg id="links" aria-hidden="true"></svg>':'')+'</div></main>':'<main><div class="login">'+logo+'<h1>我的笔记</h1>'+btn('new','新建笔记','plus','primary')+btn('search','打开已有笔记','search')+btn('trash','回收站','trash-2')+'</div></main>');
 if($('sheet'))$('sheet').scrollTo({top:scroll,behavior:'instant'});
 if($('queryScroll'))$('queryScroll').scrollTop=side;
 if($('gscroll'))$('gscroll').scroll(...gxy);
 if(anchor&&block(anchor)&&!reset)focusEdit(anchor,offset);
 if(writing&&$('prompt')&&!reset){$('prompt').focus({preventScroll:true});$('prompt').setSelectionRange(...writing)}
 if(u.fly&&!reset&&u.fly!=='selection')placeFly();
 entrance();if(host){syncPane();host.draw()}scheduleLinks()

}
function focusEdit(id,offset){
 const el=q('[data-b="'+id+'"]');if(!el)return;
 el.focus({preventScroll:true});
 const r=document.createRange(),it=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);let n=it.nextNode();
 while(n&&offset>n.length){offset-=n.length;n=it.nextNode()}
 if(n)r.setStart(n,Math.min(n.length,offset));else r.selectNodeContents(el);
 r.collapse(!!n);selection().removeAllRanges();selection().addRange(r)
}
function spotlight(id){
 const el=$('b'+id);if(!el)return;
 el.scrollIntoView({block:'nearest'});el.classList.remove('flash');requestAnimationFrame(()=>el.classList.add('flash'))
}
function closeFly(){u.fly='';$('fly').innerHTML=''}
function placeFly(){
 const p=q('#sheet mark')||q('#b'+u.sel?.bid+' .edit'),f=$('fly');if(!p||!f.firstChild)return;
 const r=p.getBoundingClientRect(),b=f.getBoundingClientRect(),up=r.bottom+8+b.height>innerHeight-10&&r.top-b.height>32;
 const bounds=$('app').getBoundingClientRect(); f.style.left=Math.min(Math.max(8,r.left-bounds.left),bounds.width-b.width-8)+'px';
 f.style.top=Math.max(4,(up?r.top-b.height-8:Math.min(bounds.bottom-b.height-8,r.bottom+8))-bounds.top)+'px'
}
function float(body){
 $('fly').innerHTML='<div class="float">'+body+'</div>';placeFly()
}
function selectFly(blockMode=false){
 u.fly='select';u.showMark=true;u.hideTools=false;if(mobile())u.panel='';render();
 float('<div class="hrow">'+btn('explain','解释','sparkles','link')+btn('askSel','追问','git-branch')+btn('writeSel','改写','pen-line')+ib('clearSel','x','收起')+'</div>'+(blockMode?'<div class="line"></div><div class="hrow">'+btn('bind','关联前提','link-2')+btn('addBlock:'+u.sel.bid,'下方插入','plus')+ib('dropBlock','trash-2','删除本段')+'</div>':''))
}
function showExplain(stage='start',n=null){
 const b=block(u.sel?.bid);if(!b||!u.sel.text)return toast('请先选中一段原文');
 u.fly=stage;u.showMark=true;u.hideTools=false;if(mobile())u.panel='';render();
 const scope=u.whole?b.t:u.sel.text;
 const head='<div class="hrow"><strong>'+icon('sparkles')+' 划词解释</strong><div class="grow"></div>'+ib('clearSel','x','收起')+'</div>';
 const body=stage==='start'?'<div class="scopeRow">选中 <mark>'+E(cut(u.sel.text,54))+'</mark></div><div class="send">将发送　'+E(cut(scope,220))+(len(scope)>220?'<details><summary>展开全文</summary>'+E(scope)+'</details>':'')+'</div>'+note((u.whole?'选中词及所在段':'仅选中 '+len(u.sel.text)+' 字')+' · 只解释，不改笔记')+
 '<label><input type="checkbox" id="whole" '+(u.whole?'checked':'')+'>带上所在段</label><input placeholder="想了解什么？可直接解释" id="custom">'+
 '<div class="hrow">'+btn('clearSel','取消')+'<div class="grow"></div>'+btn('runExplain','解释选区','sparkles','primary')+'</div>':stage==='wait'?box('正在解释…')+btn('stop','停止','square'):
 '<b>'+E(cut(u.sel.text,36))+'</b>'+note('本地示例回答 · 未核实')+'<p>'+E(getA(n).text)+'</p><div class="hrow">'+btn('node:'+n.id,'继续追问','git-branch','outline')+btn('direct:'+n.id,'改写这句','pen-line','primary')+'</div>';
 float(head+body);if($('custom'))$('custom').focus({preventScroll:true})
}

function pathway(n){
 const path=[];
 while(n){
   path.unshift(n);
   n=nd(n.parent)
 }
 return path
}
function contextRows(){
 const a=nd(u.parent);
 if(u.reset)return u.bring.filter(x=>x.on).map(x=>x.text);
 if(!a)return u.sel?.text?[u.sel.text]:[];
 const chain=pathway(a);
 return [chain[0].context[0],...chain.flatMap((n,i)=>{
  const t=chain[i+1]?n.answers.find(v=>v.id===chain[i+1].parentAid):getA(n);
  return [n.title+'\n'+(t?.text||'')+(t?.extra||'')]
 })].filter(Boolean)
}
function rememberInput(){
 if(u.reset)return;
 const a=getA(nd(u.parent));if(a){a.input=u.q;a.omit=u.omit.slice()}
}
function recallInput(){
 const a=getA(nd(u.parent));u.q=a?.input||'';u.omit=a?.omit?.slice()||[]
}
function turn(d,n){
 const a=getA(n),busy=task?.node===n.id&&task.doc===db.open;
 const index=d.tray.findIndex(t=>t.aid===a.id);
 const source=d.versions.findLast(v=>v.record.items?.some(t=>t.aid===a.id));
 const picked=index!==-1,active=n.id===u.parent,more=n.answers.length>1;
 const clipped=d.tray[index]?.text||a.extract;
 const text=t=>a.complete&&clipped&&t.includes(clipped)?E(t).replace(E(clipped),()=>'<span class="excerpt">'+E(clipped)+'</span>'):E(t);
 return '<section class="turn '+(active?'current ':'')+(picked?'picked':'')+'" data-n="'+n.id+'"><div class="userline">'+
 '<button class="question" data-do="node:'+n.id+'" title="基于这次回答追问">'+E(n.title)+(n.unread?' · 新':'')+'</button></div>'+
 '<div class="answer" data-answer="'+n.id+'">'+text(a.text)+(a.extra?'<p>'+text(a.extra)+'</p>':'')+'</div>'+
 '<div class="replyActions">'+(busy?btn('stop','停止','square','outline'):!a.complete?box(a.error?'响应中断':'已停止')+(a.error?btn('checkReq:'+n.id,'检查请求'):btn('personal:'+n.id,'保存片段'))+btn('redo:'+n.id,'重试','refresh-cw'):
 (source?btn('source:'+source.n,'已写入 v'+source.n,'check','link'):'')+
 (picked&&source&&!u.tray?'':picked?btn('composeHere',(d.tray[index].on?'已选 ':'已摘 ')+String(index+1).padStart(2,'0'),'check','pickedTag'):btn('useReply:'+n.id,'摘到笔记','quote','pick').replace('<button','<button draggable="true"'))+
 ib('replyTools:'+n.id,'ellipsis','回答选项')+
 (more&&n.id===u.focus?ib('prevA','chevron-left','上次回答')+'<small>'+(n.at+1)+' / '+n.answers.length+'</small>'+ib('nextA','chevron-right','下次回答'):'')
 )+'</div></section>'
}
function explore(d){
 const n=nd(u.focus),parent=nd(u.parent),group=n?d.nodes.filter(t=>t.parent===n.parent):[];
 const rows=contextRows().filter((_,i)=>!u.omit.includes(i));
 const ancestor=nd(n?.parent);
 const back=ancestor?btn('node:'+ancestor.id,E(cut(ancestor.title===rootQ?term:ancestor.title,16)),'corner-up-left','back'):btn('questions','本稿问题','history','back');
 const children=n?d.nodes.filter(t=>t.parent===n.id):[];
 return '<aside id="explore"><div class="chatbar">'+(host?btn('noteOnly','返回笔记','chevron-left'): '<div class="hostName">DeepSeek <b>HARNESS</b></div>')+
 '<div class="grow"></div>'+btn('demo','示例会话'+icon('chevron-down',13),'','light')+
 (mobile()&&!host||u.chatOnly?btn(mobile()?'noteOnly':'showBoth','笔记'+(d.tray.length?' · '+d.tray.length:''),'book-open','link'):'')+'</div>'+
 '<div id="queryScroll"><div class="stream">'+(u.reset?'<h3>从空白再问</h3>'+note('不带之前的问答，只使用勾选的材料。')+btn('carry','只带几句 · '+rows.length,'plus','outline')+btn('blankEnd','回到原路径','undo-2'):
 '<div class="branchLine">'+back+'<div class="grow"></div>'+btn('graph',group.length+' 条分支','git-branch','light','查看分支图')+'</div>'+
 (n?group.map(x=>turn(d,x)).join('')+(children.length?'<div class="children">'+children.map(t=>btn('node:'+t.id,E(cut(t.title,18)),'corner-down-right','link')).join('')+'</div>':''):'<h3>从这里提问</h3>'+note('选文或提出一个问题，候选内容不会自动写入笔记。')))+
 '</div></div>'+(host&&!u.reset?'<div class="returnbar">'+btn('questions','问题记录','history','light')+'<div class="grow"></div>'+(n?btn('hostFollow:'+n.id,'带到 dsh 追问','corner-up-left','link'):'')+'</div></aside>':'<div class="compose">'+(!u.reset&&n&&n!==parent?btn('continue','从这次回答追问','git-branch','link'):'')+
 '<div class="composer"><div class="hrow">'+btn('context',u.reset?'已选 '+rows.length+' 条':(parent?'追问 · '+E(cut(parent.title,15)):(rows.length?'仅发送选文':'不带历史'))+(u.omit.length?' · 排除 '+u.omit.length+' 条':'')+icon('chevron-down',13),'','light','核对上下文')+
 '<div class="grow"></div>'+ib('blank','square-pen','从空白再问')+'</div>'+
 '<textarea id="prompt" rows="2" placeholder="输入问题，或选择上方回答继续追问">'+E(u.q)+'</textarea><div class="hrow">'+
 btn('questions','问题记录','history','light')+(n&&!u.reset?btn('fork','另开分支','git-branch','light'):'')+'<div class="grow"></div>'+
 (task?ib('stop','square','停止','primary'):ib('send','arrow-up','发送示例问题','primary'))+'</div></div></div></aside>')
}
function replyTools(id){
 const n=nd(id);
 modal(n.title,'<div class="menulist">'+btn('node:'+id,host?'查看这次回答':'从这里追问','git-branch')+btn('direct:'+id,'直接改写原段','pen-line')+btn('partial:'+id,'选择部分原文','quote')+btn('wholeA:'+id,'摘取整条回答','align-left')+btn('redo:'+id,'再生成一次','refresh-cw')+(host?btn('hostFollow:'+id,'带到 dsh 追问','corner-up-left'):btn('editQ:'+id,'改问，保留原问题','square-pen'))+'</div>')
}
function openQuestion(id,follow=true){
 closeFly();u.take=null;if(!nd(id))return;
 u.folded='';if(mobile())u.graph=false;
 rememberInput();
 u.panel='ask';u.focus=id;u.reset=false;u.newBlank=false;
 if(follow){u.parent=id;recallInput()}
 nd(id).unread=false;u.left=false;render();persist();
 q('[data-n="'+id+'"]')?.scrollIntoView({block:'nearest'})
}
function contextDialog(){
 modal('核对本次输入',note('只在本机使用预设回答。取消勾选即可移除这一轮，不会改变提问路径。')+
 contextRows().map((t,i)=>'<label class="checkline"><input type="checkbox" data-context="'+i+'" '+(u.omit.includes(i)?'':'checked')+'><span>'+E(t)+'</span></label>').join('')+
 box('本次提问　'+E(u.q||'尚未输入'))+note('不会附加取材区、其他分支或整篇笔记。'),btn('contextDone','完成','check','primary'),'context')
}
function simulated(query,retry){
 if(/softmax|归一|权重/i.test(query))return answer(softText,retry?'将每个分数取指数，再除以这一行指数之和。':'一行权重总和为 1，得分高的位置权重更大。');
 if(/为什么|维度|除以|缩放|平方根/.test(query)&&!query.includes('理解'))return answer(retry?'若各分量独立、均值为 0 且方差为 1，点积方差约为 dₖ。除以 √dₖ 后方差回到 1。':scaleText,'这样可以减轻 softmax 过早饱和。');
 if(/注意力|查询|多头|键矩阵|Transformer/i.test(query))return answer(expText,'多头注意力会在不同投影空间中并行执行这一步。');
 if(/概率|红球/.test(query))return answer('未观察第一抽时第二抽为红球的概率为 1/2。','若已知第一抽为红球，则剩余三球中只有一个红球，概率为 1/3。');
 if(/点积|向量/.test(query))return answer('两个同维向量的对应分量相乘后相加，就是点积。');
 return answer('这是一个本地演示问题，尚未连接模型。','可以沿此问题继续探索，或选择“为什么要缩放？”查看预设解释。')
}
function askQuestion(title,kind='ask'){
 if(task)return toast('已有回答正在生成');
 if(kind==='ask'&&!u.reset&&nd(u.parent)&&!getA(nd(u.parent)).complete)return toast('未完成的回答不能继续追问，请先重新生成');
 if(!title.trim())return $('prompt')?.focus();
 const d=current(),from=kind==='explain',regen=kind==='regen';
 if(!u.reset&&!sync())return;
 const rows=from?[u.whole?block(u.sel.bid).t:u.sel.text]:regen?nd(u.focus).context:contextRows().filter((_,i)=>!u.omit.includes(i));
 if(len(rows.join('')+title)>12000)return toast('输入过长，请移除部分上下文');
 const a=simulated((from?u.sel.text+' ':'')+title,regen);a.complete=false;
 const actual=a.text,extra=a.extra;a.text=actual.slice(0,8)+'…';a.extra='';
 let n=regen?nd(u.focus):node(title,u.reset||from?null:nd(u.parent),a,rows);
 if(regen){n.answers.push(a);n.at=n.answers.length-1}else d.nodes.push(n);
 if(!regen&&!from&&!u.reset){u.q='';rememberInput()}else if(!regen)rememberInput();if(!from)u.q='';
 if(!from){u.focus=n.id;u.reset=false;u.omit=[];u.parent=n.id}
 const work=task={doc:d.id,node:n.id,a,from};
 if(from)showExplain('wait');else {u.panel='ask';render();q('[data-n="'+n.id+'"]')?.scrollIntoView({block:'nearest'})}
 work.timer=setTimeout(()=>{
  if(task!==work||!db.logged||d.trash)return;
  task=null;
  if(fault==='stream'){fault='';a.error=true}else {a.complete=true;a.text=actual;a.extra=extra}
  if(current()!==d||(!from&&u.focus!==n.id)||(!u.panel&&!u.fly))n.unread=true;
  persist();if(current()!==d)return;
  if(from&&u.fly==='wait'&&a.complete)showExplain('answer',n);
  else{if(from&&u.fly==='wait'){closeFly();return openQuestion(n.id)}render()}
 },1100)
}
function stop(){
 if(!task)return;clearTimeout(task.timer);task.a.complete=false;const id=task.node;task=null;closeFly();if(nd(id))return openQuestion(id);persist();render()
}
function addMaterial(text,n=null,tag='手动粘贴',range=''){
 const d=current(),a=getA(n);if(!text.trim())return;
 const id=a?.id||uid();if(d.tray.some(t=>t.aid===id&&t.text===text&&t.range===range)){toast('已经放入取材区');return}
 d.tray.push({id:uid(),text,nid:n?.id||'',aid:id,title:n?.title||tag,range,condition:'',on:false});
 u.tray=true;u.chatOnly=false;u.proposalOpen=!!d.proposal?.waiting;u.hideTools=false;
 if(!block(u.dropTarget))u.dropTarget=block(u.sel?.bid)?.id||d.blocks[0].id;
 if(mobile())u.panel='';persist();render();revealTray();flight('[data-n="'+n?.id+'"] .excerpt','.material:last-child p',cut(text,18))
}
function tray(d){
 return '<section id="tray"><div class="hrow"><b>摘句</b><span class="hint">选中 '+checked().length+' / '+d.tray.length+'</span><div class="grow"></div>'+ib('manual','plus','粘贴材料')+ib('tray','chevron-down','收起取材')+'</div><div class="tlist">'+
 (d.tray.map((t,i)=>'<div class="material '+(t.on?'on':'')+'" draggable="true" data-index="'+i+'"><label class="stamp"><input aria-label="采用材料 '+(i+1)+'" type="checkbox" data-take="'+i+'" '+(t.on?'checked':'')+'><span>'+String(i+1).padStart(2,'0')+'</span></label><div><button class="link" data-do="origin:'+i+'">'+E(t.title)+(t.nid?' · 回答 '+(nd(t.nid).answers.findIndex(a=>a.id===t.aid)+1):'')+'</button><p data-use="'+i+'">'+E(t.text)+'</p>'+E(t.condition)+'</div>'+ib('editMat:'+i,'ellipsis','移动或移除摘句')+'</div>').join('')||note('在不同回答下摘取原句，或粘贴两段材料，再选出想要写入的部分。'))+'</div>'+
 '<div class="hrow trayFoot">'+(u.last?ib('undoTray','undo-2','撤销上次取舍'):'')+(mobile()&&(!host||d.tray.some(t=>t.nid))?btn('collectMore','再摘一句','plus','link'):'')+'<div class="grow"></div>'+(checked().length?btn('scope','替换整段'+icon('chevron-down',12),'','light')+btn('stitch',checked().length===1?'改写此段':'合写 '+checked().length+' 句','','primary','',d.lock):note('勾选要写进这一段的原句'))+'</div></section>'
}
function reviseTray(fn){
 const d=current();u.last=clone(d.tray);fn(d.tray);d.rev++;d.lock=false;
 if(d.proposal?.multi)d.proposal.stale='materials';persist();render()
}
function moveTray(a,b){
 if(b<0||b>=current().tray.length||a===b)return;
 reviseTray(t=>t.splice(b,0,t.splice(a,1)[0]));q('[data-take="'+b+'"]')?.focus()
}

function plan(kind,replace=false){
 const d=current(),n=nd(u.focus);
 if(!sync()||!d)return;
 if(d.proposal&&!replace){
  return modal('还有一份未完成的提案',box(E(d.proposal.text))+note('可以先回去继续编辑，或明确放弃后另建提案。'),
    btn('resume','继续审核')+btn('replacePlan:'+kind,'放弃旧提案','replace','outline'))
 }
 if(kind==='answer'&&!getA(n)?.complete)return toast('回答未完成，请换一条');
 closeFly();
 const s=u.sel,b=(kind==='tray'?block(u.dropTarget):null)||block(s?.bid)||d.blocks.at(-1),a=getA(n);
 const valid=s?.bid===b.id&&s.text&&b.t.slice(s.from,s.from+s.text.length)===s.text;
 if(kind==='tray'&&(d.lock||!checked().length))return toast('先确认取材选择');
 const items=kind==='tray'?clone(checked()):kind==='answer'?[{text:a.extract,nid:n.id,title:n.title,aid:a.id}]:[];
 u.plan={kind,items,bid:b.id,n:version(d).n,range:valid?'word':'end',sel:valid?s:null,method:kind==='manual'?'hand':'auto',rev:d.rev};
 planForm()
}
function planForm(){
 const p=u.plan,d=current(),b=block(p.bid);
 const sel=p.sel?.bid===p.bid?p.sel:null;
 const choices=[['word','原选区'],['all','整段'],['end','段后追加']].filter(([k])=>k!=='word'||sel);
 const before=p.range==='word'?sel.text:p.range==='all'?b.t:'';
 const target=p.range==='end'?E(cut(b.t,88))+'<b class="ap"> ＋ 在这里追加</b>':p.range==='word'?E(b.t.slice(0,sel.from))+'<mark class="target">'+E(before)+'</mark>'+E(b.t.slice(sel.from+before.length)):'<mark class="target">'+E(before)+'</mark>';
 const positions=d.blocks.map((x,i)=>'<option value="'+x.id+'" '+(p.bid===x.id?'selected':'')+'>第 '+(i+1)+' 段　'+E(cut(x.t,22))+'</option>').join('');
 modal('选择写入位置',
 '<label>目标段落<select id="place">'+positions+'</select></label>'+
 '<div class="segments">'+choices.map(([k,t])=>btn('range:'+k,k==='all'&&b.t===original?'整句':t,'',p.range===k?'active':'')).join('')+'</div>'+
 (p.sel?'<div class="scopeRow">选中　<mark>'+E(cut(p.sel.text,50))+'</mark></div>':'')+box((p.range==='end'?'插入点':'将替换')+'　'+target)+note(p.range==='end'?'保留原文，新增一段':'仅替换标记内的 '+len(before)+' 字，确认前正文不变')+
 '<h4>将用于草拟 · '+p.items.length+' 条材料</h4>'+
 p.items.map(t=>'<div class="send">'+E(t.condition||'')+' '+E(t.text)+'</div>').join('')+
 '<div class="segments">'+[['auto','示例草拟'],['join','按顺序拼接'],['hand','自己写']].filter(([k])=>k==='hand'||p.kind==='selection'||p.items.length).map(([k,t])=>btn('method:'+k,t,'',p.method===k?'active':'')).join('')+'</div>',
 foot('make','查看修改提案'), 'plan')
}
function make(){
 const p=u.plan,d=current(),b=block(p.bid);
 if(!b||p.n!==version(d).n||p.rev!==d.rev||dirty(d))return toast('原文或材料变化，请重新选择');
 const word=p.range==='word',after=p.range==='end',before=word?p.sel.text:after?'':b.t;
 const joined=p.items.map(x=>(x.condition?x.condition+'，':'')+x.text).join(' ');
 let text=joined||'';
 if(p.method==='auto'){
  if(p.items.length===2&&p.items.every(t=>[scaleText,softText].includes(t.text)&&!t.condition)&&p.items[0].text===scaleText&&p.items[1].text===softText)text=joint;
  if(!joined&&before.includes(term))text=before.replace(term,term+'（Scaled Dot-Product Attention）');
  if(word&&before===term&&joined)text=term+'（'+text.replace(/。$/,'')+'）'
 }
 if(p.method==='hand')text='';
 if(fault==='empty'){text='';fault=''}
 beginProposal({bid:b.id,before,from:word?p.sel.from:0,text,items:p.items,multi:p.kind==='tray',after})
}
function beginProposal(info){
 const d=current();d.proposal={id:uid(),n:version(d).n,rev:d.rev,stale:'',generated:info.text,items:[],from:0,...info};
 u.proposalOpen=true;u.chatOnly=false;u.tray=false;u.peek=false;if(mobile())u.panel='';
 closeDialog();closeFly();persist();render();
 const node=q('.patch');if(node){const paper=$('sheet');paper.scrollTo({top:Math.max(0,paper.scrollTop+node.getBoundingClientRect().top-paper.getBoundingClientRect().top-84),behavior:quiet.matches?'instant':'smooth'});if(!quiet.matches)node.animate([{opacity:.35,transform:'translateY(-10px)'},{opacity:1,transform:'none'}],glide)} if(!info.text)$('patchText')?.focus()
}
function reason(p,d=current()){
 if(!db.logged)return '请先验证身份';
 if(p.waiting)return '正在核对上次写入';
 if(!online)return '离线中，请恢复连接';
 const b=block(p.bid);
 if(!b||p.n!==version(d).n||dirty(d)||p.stale==='version'||b.t.slice(p.from,p.from+p.before.length)!==p.before)return '原文已变，未写入';
 if(p.stale==='materials'||p.multi&&d.rev!==p.rev)return '材料已变，需重新核对';
 if(!p.text.trim())return '请输入有效文字';
 if(p.text===p.before)return '与原文相同';
 if(len(words(d.blocks))-len(p.before)+len(p.text)+(p.after?2:0)>50000)return '正文超过 5 万字';
 return ''
}
function proposal(p){
 if(host&&!p.waiting&&!p.stale&&block(p.bid)&&!reason(p).startsWith('原文'))return host.revise(p);
 const r=reason(p),b=block(p.bid);
 const conflict=p.stale||!b||r.startsWith('原文')||r.startsWith('材料');
 const chosen=p.after?'确认新增一段':p.before===original?'确认替换此句':'确认写入此处';
 const status=p.waiting?btn('receipt','核对上次写入','refresh-cw','primary'):conflict?btn('realign',b?'重新核对':'重选位置','scan','primary'):
 btn('accept',chosen,'check','primary','',!!r);
 return '<section class="patch"><div class="hrow"><b>'+icon('pen-line')+' 修改提案</b><div class="grow"></div>'+btn('peek',u.peek?'查看差异':'改后读法','eye','link')+'</div>'+
 (conflict?'<div class="warn">'+E(!b?'原段已删除。不会替换其他同名文字。':r)+'<br>手改内容已保留，旧提案不能直接提交。</div>':'')+
 (u.peek&&b&&!conflict?box(E(p.after?b.t+'\n\n'+p.text:b.t.slice(0,p.from)+p.text+b.t.slice(p.from+p.before.length))):
  (p.before?'<div class="remove"><strong>−　将移除</strong><del>'+E(p.before)+'</del></div>':'')+
  '<div class="insert"><strong>＋　将加入</strong><textarea id="patchText" aria-label="修改提案文字" rows="'+Math.max(2,Math.min(8,Math.ceil(len(p.text)/24)))+'" '+(conflict||p.waiting?'readonly':'')+' placeholder="在这里写下自己的表述…">'+E(p.text)+'</textarea></div>')+
 '<div class="hrow"><small>基于 v'+p.n+' · '+p.items.length+' 条材料</small>'+ib('copyPatch','copy','复制手改文字')+btn('bind',p.bind?'已关联':'关联前提','link-2','light')+'</div>'+
 '<div id="blocker" class="hint">'+E(r)+'</div><div class="hrow wrap">'+(p.waiting?'':btn('later','稍后')+btn('reject','拒绝'))+'<div class="grow"></div>'+status+'</div></section>'
}
function confirmPatch(recovered=false){
 const d=current(),p=d.proposal;if(!p)return;
 if(p.waiting&&!recovered)return;
 if(fault==='receipt'&&!recovered){fault='';p.waiting=true;persist();render();return}
 delete p.waiting;
 if(reason(p)){render();return toast(reason(p))}
 const b=block(p.bid),i=d.blocks.indexOf(b);
 if(p.condition&&!d.links.some(l=>l.id===p.condition&&block(l.source)?.t===p.observed)){p.stale='version';render();return}
 const newB=p.after?{id:uid(),t:p.text}:b;
 if(p.after)d.blocks.splice(i+1,0,newB);else b.t=b.t.slice(0,p.from)+p.text+b.t.slice(p.from+p.before.length);
 if(p.bind&&block(p.bind))d.links.push({id:uid(),source:p.bind,target:newB.id,base:block(p.bind).t});
 if(p.condition){const l=d.links.find(l=>l.id===p.condition);l.base=p.observed}
 d.proposal=null;u.proposalOpen=false;u.tray=false;u.hideTools=true;u.sel={bid:newB.id,from:0,text:newB.t};
 if(host)host.beforeCommit(p,newB);
 append(d,'确认写入',{target:newB.id,items:p.items,generated:p.generated,hand:p.generated!==p.text,before:p.before,after:p.text});
 render();spotlight(newB.id)
}
function realign(){
 const d=current(),p=d.proposal,b=block(p.bid);
 const old=d.versions.find(v=>v.n===p.n)?.blocks.find(z=>z.id===p.bid);
 modal('重新核对提案',note('当时 v'+p.n)+box(E(old?.t))+note('当前 v'+version(d).n)+box(E(b?.t||'原段已删除，请主动选择新位置'))+note('我的提案 · 仅供参考，不会自动发给模型')+box(E(p.text))+
 btn('copyPatch','复制修改','copy')+'<select id="rebind"><option value="">请选择新位置</option>'+d.blocks.map((v,i)=>'<option value="'+v.id+'">第 '+(i+1)+' 段 · '+E(cut(v.t))+'</option>').join('')+'</select>'+
 note('重选位置后新建手写提案，旧选材不沿用。请核对是否仍含已撤下的内容。'),btn('close','返回')+btn('alignReplace','替换所选段落','replace','outline')+btn('alignAfter','段后追加','plus','primary'))
}
function historyModal(n=0,source=false){
 const d=current(),v=d.versions.find(v=>v.n===+n)||version(d),r=v.record,items=r.items||[];
 const strip='<div class="chips">'+d.versions.slice().reverse().map(x=>btn('version:'+x.n,'v'+x.n,'',x.n===v.n?'active':'')).join('')+'</div>';
 const proof='<h4>参与写作 · '+items.length+' 条</h4>'+items.map((t,i)=>'<div class="box">'+(t.nid?btn('answerOf:'+v.n+':'+i,E(t.title)+' · 回答 '+(nd(t.nid).answers.findIndex(a=>a.id===t.aid)+1),'git-branch','link'):E(t.title))+'<p>'+E(t.text)+'</p>'+(host?host.original(t):'')+'</div>').join('')+(r.hand?note('你在草拟后修改了文字。原提案为 '+E(r.generated||'空白')):'')+
 '<h4>可核查依据</h4>'+note('问题和回答说明写作过程，不能证明结论正确。'+(d.kind==='attention'?'公式可另查 <a target="_blank" rel="noopener noreferrer" href="https://arxiv.org/abs/1706.03762">Attention Is All You Need §3.2.1</a>。':'暂未记录外部依据。'));
 modal((source?'为何这样写':'版本历史')+' · v'+v.n,strip+note(fmt(v.time,true)+'　'+E(v.label)+' · 本人确认')+
 (r.before?box('− '+E(r.before)+'<br>＋ '+E(r.after)):'')+
 (r.restored?btn('source:'+r.restored,'取自 v'+r.restored,'history','link'):'')+
 (source?proof:'')+'<h4>'+E(v.title)+'</h4>'+box(E(words(v.blocks)),'pre')+(!source?proof:''),
 btn('compare:'+v.n,'比较版本','columns-2')+'<div class="grow"></div>'+btn('restore:'+v.n,'恢复此版','history','outline','',v===version(d)||!!d.proposal?.waiting)+btn('close','回到正文','','primary'),'versions','big')
}
function confirmRestore(n){
 const d=current(),v=d.versions.find(v=>v.n===n);if(!v||!sync()||d.proposal?.waiting)return;
 const before=version(d);cache.restore={n,base:before.n};
 modal('确认恢复整篇？',note('当前 v'+before.n+'，将按 v'+n+' 创建 v'+(before.n+1)+'。中间版本保留，'+(d.proposal?'现有提案需重新核对。':'已拒绝的提案不会恢复。'))+
 box(E(v.title)+'\n'+E(words(v.blocks)),'pre')+note('按所选版本恢复标题、正文及当时关联。'),foot('doRestore','确认恢复',v.title===d.title&&words(v.blocks)===words(d.blocks)))
}
function compare(a,b){
 const d=current(),opts=v=>'<select id="ver'+v+'">'+d.versions.map(n=>'<option value="'+n.n+'" '+(n.n===(v==='A'?a:b)?'selected':'')+'>v'+n.n+' · '+fmt(n.time)+'</option>').join('')+'</select>';
 modal('比较版本','<div class="compare">'+[a,b].map((k,i)=>{const v=d.versions[k-1];return '<div>'+opts(i?'B':'A')+'<h4>'+E(v.title)+'</h4>'+v.blocks.map(z=>box(E(z.t),d.versions[(i?a:b)-1].blocks.some(x=>x.id===z.id&&x.t===z.t)?'':'delta')).join('')+'</div>'}).join('')+'</div>',btn('close','完成','','primary'),'compare','big')
}
function conditions(){
 const d=current(),changes=pending(d);
 modal('关联复核 · '+changes.length+' 段',note('只检查主动建立的关系。没有提醒不代表全文正确。')+
 d.links.map(l=>box('<b>'+E(block(l.target)?.t||'目标已失效')+'</b>'+note('核对时　'+E(l.base)+'<br>当前　'+E(block(l.source)?.t||'已失效'))+(changes.includes(l)?'<div class="hrow">'+btn('reviewOk:'+l.id,'仍适用')+btn('reviewPatch:'+l.id,'改写','pen-line','link')+btn('close','暂缓')+'</div>':'已核对')+btn('relink:'+l.id,'重选关联','link-2','light'))).join(''),btn('close','返回')+btn('bind','建立关联','plus','primary'))
}
function condition(){
 const d=current();modal('调整适用范围',note('当前例题')+box(E(d.blocks[0].t))+'<label>新条件<input id="cond" value="本例 dₖ = 16，原始点积分数为 16。"></label>'+
 '<label>处理方式<select id="cmode"><option value="test">仅试算</option><option value="other">另设条件，保留原例</option><option value="replace">替换原条件</option><option value="remove">撤下，手动重写原句</option></select></label>'+note('仅试算不影响正文。正式变更需在原文处确认。'),foot('tryCond','继续'))
}

function listModal(){
 const d=current();
 modal('打开笔记','<input placeholder="输入标题查找" id="search" autofocus>'+db.docs.filter(v=>!v.trash).sort((a,b)=>version(b).time-version(a).time).map(v=>
 '<button class="result" data-doc="'+E(v.title.toLowerCase())+'" data-do="doc:'+v.id+'">'+icon('file-text')+'<span>'+E(v.title)+'<small>'+E(cut(words(v.blocks),30))+' · '+fmt(version(v).time)+'</small></span>'+(d===v?icon('check'):'')+'</button>').join('')+'<p class="hint" id="noResults" hidden>未找到笔记，清空搜索词再试。</p>',btn('new','新建笔记','plus','primary'),'search')
}
function newDoc(){
 modal('新建笔记','<input autofocus id="ntitle" placeholder="未命名笔记"><textarea id="ntext" rows="6" placeholder="粘贴已有笔记，或保持空白…"></textarea><div id="size" class="hint">纯文本 · 空行分段 · 最多 50,000 字</div><div id="np"></div>',btn('close','取消')+btn('newPreview','预览','eye','outline')+btn('create','创建笔记','plus','primary'),'new')
}
function validateText(){
 const title=$('ntitle').value.trim(),text=$('ntext').value.replace(/\r\n?/g,'\n');
 const diff=Math.max(len(text)-50000,len(title)-100);
 $('size').textContent=diff>0?'请减少 '+diff+' 个字符（标题 100 字，正文 50,000 字）':len(text)+' / 50,000 · 空行分段';
 q('[data-do="create"]').disabled=diff>0;$('np').innerHTML='';
 return diff>0?null:{title,text}
}
function docMenu(d){
 cache.item=d.id;
 modal(d.title,'<div class="menulist">'+btn('rename:'+d.id,'重命名','pencil')+btn('duplicate:'+d.id,'另存副本','copy')+
 (d===current()?btn('version:0','版本历史与比较','history')+btn('export','复制净稿或带回会话','copy')+btn('questions','本稿问题','history')+btn('graph','查看分支图','git-branch')+btn('sync','保存状态','check-check')+btn('tray','查看摘句','quote')+btn('manual','粘贴材料','clipboard')+btn('pack','保存私有包','archive')+btn('demo','演示情境','flask-conical'):'')+
 btn('delete:'+d.id,'移入回收站','trash-2','danger')+'</div>')
}
function trash(){
 modal('回收站',note('本地演示 · 保留 30 天，到期后在下次打开原型时清理。')+db.docs.filter(d=>d.trash).map(d=>box('<b>'+E(d.title)+'</b>'+note('到期 '+fmt(d.trash+30*864e5,true))+btn('undoDelete:'+d.id,'还原','undo-2')+btn('purge:'+d.id,'永久删除','trash-2','danger'))).join('')+(!db.docs.some(d=>d.trash)?box('回收站为空'):''))
}
function exportView(){
 if(host)return host.handoff();
 const d=current();if(!sync())return;const v=version(d),needs=!!(d.proposal||pending(d).length);
 cache.exportN=v.n;
 modal('已确认的正文 · v'+v.n,'<label><input type="checkbox" id="withTitle" checked>包含标题</label>'+
 note('仅包含这一版正文，不含回答、提案和图解。请自行检查个人信息。')+
 '<textarea readonly id="plain" rows="8"></textarea>'+
 (needs?'<label class="warn"><input type="checkbox" id="still">还有 '+pending(d).length+' 项待复核、'+(d.proposal?1:0)+' 份待审提案，仍按当前正文导出</label>':''),
 btn('takeToHost',host?'插入会话草稿':'放入输入框','corner-down-right','primary')+btn('handover','只带几句')+'<div class="grow"></div>'+btn('copy','复制','copy','outline')+btn('download','TXT','download','','下载 TXT'),'export');exportText()
}
function exportText(){
 const d=current(),v=version(d),text=($('withTitle').checked?v.title+'\n\n':'')+words(v.blocks);
 $('plain').value=text;
 for(const id of ['copy','download','takeToHost'])q('[data-do="'+id+'"]').disabled=($('still')&&!$('still').checked)||!words(v.blocks).trim();
 return text
}
function hostClips(){
 modal('从 dsh 取材',note('模拟单次授权 · 个人空间 / '+E(current().title)+'。仅使用下方勾选的片段，不访问宿主会话。可手动粘贴替换。')+
 [scaleText,softText].map((text,i)=>'<div class="box"><label><input type="checkbox" data-host="'+i+'" checked>片段 '+(i+1)+'</label><textarea rows="2" id="frag'+i+'">'+E(text)+'</textarea></div>').join('')+
 '<p id="hc">仅带入 2 条 · 不写入正文</p>',(db.permit?btn('revoke','撤销授权','unlink','danger'):'')+foot('grant','允许并带入'),'host')
}
function carry(handover=false,reorder=false){
 const extra=reorder?$('additional')?.value||'':'';
 const d=current();
 if(!reorder&&(handover||!u.bring.length))u.bring=[...d.blocks.map(b=>b.t),...d.tray.map(t=>t.text)].map(text=>({text,on:false}));
 modal(handover?'继续聊 · 自选材料':'只带几句',note('只复制勾选的文字。外部宿主是否使用记忆由其设置决定。')+
 u.bring.map((v,i)=>'<div class="hrow"><input aria-label="带上第 '+(i+1)+' 条" data-bring="'+i+'" type="checkbox" '+(v.on?'checked':'')+'><textarea rows="2" data-btext="'+i+'">'+E(v.text)+'</textarea>'+ib('bringUp:'+i,'arrow-up','上移')+'</div>').join('')+
 (handover?'<textarea id="additional" placeholder="补充当前问题">'+E(extra)+'</textarea>':''),
 foot(handover?'copyCarry':'doneCarry',handover?'复制所选文字':'使用这些片段'),handover?'handover':'carry')
}
function questions(){
 const d=current();modal('本稿问题','<input id="findQ" placeholder="按问题查找" autofocus>'+d.nodes.slice().reverse().map(n=>'<section data-question="'+E(n.title.toLowerCase())+'"><h4>'+E(n.title)+'</h4>'+
 n.answers.map((a,i)=>{const v=d.versions.find(v=>v.record.items?.some(t=>t.aid===a.id));return btn('see:'+n.id+':'+i,'回答 '+(i+1)+(v?' · 曾用于 v'+v.n:' · 未参与写入')+(n.id===u.parent&&i===n.at?' · 正在追问':''),'message-square','outline')}).join('')+'</section>').join('')+'<p id="noResults" hidden>没有匹配问题，请清空条件。</p>',btn('blank','从空白再问','plus','primary'),'questions')
}
function see(id,i){
 const n=nd(id),a=n?.answers[i];if(!a)return toast('这次回答已不可用');
 modal(n.title,note('回答 '+(i+1)+' · 历史快照 · 未核实')+box(E(a.text)+' '+E(a.extra))+note('查看不会替换原问题、未发输入和下一问的上下文。'),btn('close','返回原段')+btn('fromOld:'+id+':'+i,'从这次回答追问','git-branch','primary','',!a.complete))
}
function pack(){
 if(!sync())return;
 modal('导出私有包',note('包含正文、版本、历史问题、回答与取材。排除未决提案、输入草稿和授权。请勿公开分享。')+box(E(current().title)),foot('packDownload','下载私有包'))
}
function safeDoc(d){
 const str=t=>typeof t==='string',id=t=>str(t)&&/^[a-z0-9]{6,32}$/.test(t),ids=list=>Array.isArray(list)&&list.every(x=>id(x.id))&&new Set(list.map(x=>x.id)).size===list.length;
 const blocks=b=>ids(b)&&b.length&&b.every(x=>str(x.t))&&len(words(b))<=50000;
 const links=l=>ids(l)&&l.every(x=>id(x.source)&&id(x.target)&&str(x.base));
 if(!id(d.id)||!str(d.title)||len(d.title)>100||!blocks(d.blocks)||!links(d.links)||!['attention','page','layers','formula','prob'].includes(d.kind)||!ids(d.nodes)||d.nodes.length>500||!ids(d.tray)||!Number.isSafeInteger(d.rev))return false;
 const known=new Map();
 for(const n of d.nodes){
  if(!str(n.title)||!ids(n.answers)||!n.answers.length||!Number.isInteger(n.at)||!n.answers[n.at]||!Array.isArray(n.context)||!n.context.every(str)||!str(n.draft))return false;
  if(n.parent&&!known.get(n.parent)?.has(n.parentAid))return false;
  if(!n.answers.every(a=>str(a.text)&&str(a.extract)&&str(a.extra)))return false;
  known.set(n.id,new Set(n.answers.map(a=>a.id)))
 }
 const mat=x=>str(x.text)&&str(x.title)&&(!x.nid||known.get(x.nid)?.has(x.aid));
 return d.tray.every(mat)&&Array.isArray(d.versions)&&d.versions.length&&!dirty(d)&&d.versions.every((v,i)=>v.n===i+1&&str(v.title)&&str(v.label)&&Number.isFinite(v.time)&&blocks(v.blocks)&&links(v.links)&&v.record&&(!v.record.items||Array.isArray(v.record.items)&&v.record.items.every(mat))&&(!v.record.restored||Number.isInteger(v.record.restored)&&v.record.restored>0&&v.record.restored<v.n))
}
$('upload').onchange=async()=>{
 const f=$('upload').files[0];$('upload').value='';if(!f)return;
 try{
  if(f.size>5000000)throw Error();
  const obj=JSON.parse(await f.text()),d=obj.doc;
  if(!db.logged||obj.format!=='GitBrain-local-1'||!safeDoc(d))throw Error();
  d.id=uid();d.trash=0;d.proposal=null;delete d.alt;d.nodes.forEach(n=>{n.draft='';n.answers.forEach(a=>{delete a.input;delete a.omit})});cache.import=d;
  modal('导入一份独立副本',box(E(d.title))+note(d.versions.length+' 个版本 · '+d.nodes.length+' 个问题。不会替换已有笔记或恢复外部授权。'),foot('import','新建副本'))
 }catch{toast('格式、版本、大小或来源关系无效，未导入')}
}
function settings(){
 modal('个人空间',note(storage?'演示数据仅保存在当前浏览器，未连接云端与真实模型。':'当前环境无法持久保存。关闭前请下载需要的笔记。')+
 '<div class="menulist">'+btn('demo','演示情境与异常','flask-conical')+btn('upload','导入私有包','upload')+
 (db.permit?btn('revoke','撤销 dsh 演示授权','unlink'):'')+btn('logout','退出演示身份','log-out')+'</div>')
}
function demo(){
 modal('演示情境',note('笔记可直接编辑，回答使用本地示例。重现以下场景只会新建演示副本，保留现有笔记。')+
 '<div class="menulist">'+[['fresh','重新体验 · 两条分支'],['read','从安静阅读开始'],['formula','条件变化 · 试算与复核'],['missing','原段被另一窗口删除'],['withdraw','已用材料被撤回'],['lost','提交后回执丢失'],['drafts','同稿的两份离线草稿'],['conflict','本机标题与另一端公式冲突']].map(([k,t])=>btn('sample:'+k,t,'play')).join('')+'</div><h4>当前笔记 · 下一次操作</h4><div class="hrow wrap">'+
 [['stream','回答中断'],['empty','空提案'],['receipt','回执丢失'],['clipboard','复制受阻'],['expire','身份过期'],['disk','存储已满']].map(([k,t])=>btn('fault:'+k,t,'','outline')).join('')+btn('offline',online?'模拟断网':'恢复连接','cloud-off','outline')+'</div>',btn('close','关闭'),'demo')
}
function sample(k){
 const d=initial().docs[k==='formula'?1:0];if(host)d.example=true;db.docs.unshift(d);online=true;fault='';
 switchTo(d,k==='fresh');
 if(['missing','withdraw','lost'].includes(k)){
  const items=d.nodes.slice(1).map(n=>({id:uid(),title:n.title,text:getA(n).extract,nid:n.id,aid:getA(n).id,condition:'',on:true}));
  d.tray=items;beginProposal({bid:d.diagramId,before:original,text:joint,items:clone(items),multi:true});d.proposal.text=joint.replace('再用','随后用');
  if(k==='missing'){d.blocks.splice(1,1);append(d,'另一窗口删除原段')}
  if(k==='withdraw')reviseTray(t=>t[1].on=false);
  if(k==='lost'){fault='receipt';confirmPatch()}
  persist();render()
 }
 if(k==='drafts'||k==='conflict'){
  d.alt={title:'我的注意力复习笔记',base:3,text:words(d.blocks)};
  if(k==='conflict'){d.blocks[1].t=joint;append(d,'另一端修正公式')}
  persist();render();drafts(k==='conflict')
 }
}
function drafts(conflict){
 const d=current(),v=version(d);
 modal(conflict?'草稿基线已变化':'发现两份本机草稿',
 box('已确认 v'+v.n+'　'+E(d.title)+'<p>'+E(v.blocks[1]?.t)+'</p>')+
 box('本机 A · 基于 v3　'+E(d.alt.title)+note(E(d.alt.text))+btn('altTitle','复制本机标题','copy'))+
 (conflict?note('保留目前的公式，确认只带回本机标题。'):box('本机 B · 基于 v3　考前复习'+note('另一份标题与正文均保留在独立副本。'))),
 btn('close',conflict?'继续编辑 v'+v.n:'暂缓')+btn('keepDraft','另存 A')+btn('applyTitle',conflict?'只合入标题':'继续 A，另存 B','check','primary'), 'drafts')
}

const quiet=matchMedia('(prefers-reduced-motion:reduce)');
const glide={duration:290,easing:'cubic-bezier(.21,.81,.36,1)'};
let lastPanel;
function entrance(){
 const mode=u.graph?'graph':u.panel?'explore':'read';
 if(!quiet.matches&&mode!==lastPanel){
  const el=q(u.graph?'.graph':u.panel?'#explore':'.center');
  el?.animate([{opacity:.35,transform:'translateY(5px)'},{opacity:1,transform:'none'}],glide)
 }
 lastPanel=mode
}
function syncPane(){
 const app=$('app');app.classList.toggle('slim',paneWidth()<520);
 app.classList.toggle('tiny',paneWidth()<375)
}
function flight(from,to,label){
 const dest=q(to),start=q(from);
 if(quiet.matches||!dest)return;
 dest.animate([{boxShadow:'0 0 0 3px #7e79ff88'},{boxShadow:'0 0 0 0 #7e79ff00'}],{duration:620,delay:150});
 if(!start||mobile())return;
 const a=start.getBoundingClientRect(),b=dest.getBoundingClientRect(),chip=document.createElement('span');
 chip.className='flying';chip.textContent=label;
 chip.style.left=a.left+'px';chip.style.top=a.top+'px';$('app').append(chip);
 const dx=b.left-a.left,dy=b.top-a.top;
 chip.animate([{opacity:0},{opacity:1,transform:'translate(8px,-14px)'},{opacity:1,transform:'translate('+dx*.76+'px,'+(dy*.76-40)+'px)'},{opacity:0,transform:'translate('+dx+'px,'+dy+'px) scale(.5)'}],{duration:540,easing:'ease-in-out'}).onfinish=()=>chip.remove()
}
function changeDimension(i){
 const old=all('.art path,.art rect');
 u.dim=i;
 for(const fig of all('.figure'))fig.outerHTML=figure();
 if(scene==='figure')showFigure();
 if(!quiet.matches)all('.art path,.art rect').forEach((el,n)=>{
   const src=old[n];if(!src)return;
   const keys=el.tagName==='rect'?['height','y']:['d'];
   for(const key of keys){
    const prev=src.getAttribute(key),next=el.getAttribute(key);
    if(prev===next)continue;
    const a=document.createElementNS('http://www.w3.org/2000/svg','animate');
    Object.entries({attributeName:key,from:prev,to:next,dur:'0.38s'}).forEach(([k,v])=>a.setAttribute(k,v));el.append(a);a.beginElement()
   }
 });
 q('[data-do="dim:'+i+'"]',scene==='figure'?$('dialog'):$('sheet'))?.focus({preventScroll:true})
}
function revealTray(){
 const el=$('tray');if(!el)return;
 el.scrollIntoView({block:'nearest'});
 if(!quiet.matches)el.animate([{opacity:0,transform:'translateY(-7px)'},{opacity:1,transform:'none'}],glide)
}
function grab(id,target=''){
 const n=nd(id),a=getA(n);if(!a?.complete)return;
 if(target)u.dropTarget=target;
 const text=u.take?.aid===a.id&&[a.text,a.extra,a.text+'\n'+a.extra].some(v=>v.includes(u.take.text))?u.take.text:a.extract;
 u.take=null;closeFly();
 addMaterial(text,n)
}
function stitch(hand=false){
 const d=current(),items=clone(checked());if(!items.length||d.lock||!sync())return;
 const b=block(u.dropTarget||u.sel?.bid||d.blocks[0].id);
 if(!b)return toast('原段已删除，请重新选位置');
 if(d.proposal)return plan('tray');
 u.plan={kind:'tray',items,bid:b.id,n:version(d).n,range:'all',method:hand?'hand':'auto',rev:d.rev};
 make()
}
function takeToHost(){
 if(dirty(current())||version(current()).n!==cache.exportN)return exportView();
 const value=exportText();
 if(host){
  if(!host.append(value))return toast('当前宿主无法插入，请用复制。');
  closeDialog();return toast('已放入会话输入框，尚未发送')
 }
 closeDialog();rememberInput();u.panel='ask';u.q=[u.q,value].filter(Boolean).join('\n\n');rememberInput();persist();render();$('prompt').focus()
}

function reviewHost(value=''){
 if(host)return host.receive({text:value,source:'手动粘贴'});

 modal('摘到笔记',note('只把本次选中的文字放进当前笔记的候选区。可先删去不需要的部分。')+
 '<textarea rows="5" id="hostExcerpt" placeholder="粘贴想保留的原句">'+E(value)+'</textarea>'+box(E(current()?.title||'新笔记')),foot('clipHere','放入候选区'))
}
function clipHere(){
 const text=$('hostExcerpt').value;if(!text.trim())return toast('需要一段文字');
 closeDialog();
 if(!current()){const d=createDoc('未命名笔记','');db.docs.unshift(d);switchTo(d)}
 addMaterial(text,null,'dsh · 手选原文')
}
root.addEventListener('pointerdown',e=>{
 if(u.fly==='selection'&&!e.target.closest('#fly')){u.take=null;closeFly()}
});
let dragging='';
root.addEventListener('dragstart',e=>{
 const pick=e.target.closest('.pick');if(!pick)return;
 dragging=pick.dataset.do.split(':')[1];e.dataTransfer.setData('text/x-gitbrain',dragging);$('app').classList.add('aim')
});
root.addEventListener('dragover',e=>{
 if(!dragging)return;
 const target=e.target.closest('.edit');
 if(target){e.preventDefault();q('.edit.dropTo')?.classList.remove('dropTo');target.classList.add('dropTo')}
});
function clearDrag(){
 dragging='';$('app').classList.remove('aim');q('.edit.dropTo')?.classList.remove('dropTo')
}
root.addEventListener('dragend',clearDrag);
root.addEventListener('drop',e=>{
 const target=e.target.closest('.edit');if(!dragging||!target)return;
 e.preventDefault();const id=dragging;clearDrag();grab(id,target.dataset.b)
});
function hostPrompt(text){
 modal('继续追问',note('以下文字会追加到 dsh 的输入框，发送前可以继续修改。')+'<textarea rows="5" id="hostAsk">'+E(text)+'</textarea>',foot('doHostPrompt','放入输入框'))
}
function insertPrompt(){
 const text=$('hostAsk').value;if(!text.trim())return toast('请填写文字');
 if(!host.append(text))return toast('暂时无法放入输入框，请手动复制。');
 closeDialog();return toast('已放入会话，等待你发送')
}
let linkFrame=0;
function scheduleLinks(){
 if(!host&&!linkFrame)linkFrame=requestAnimationFrame(drawLinks)
}
function drawLinks(){
 linkFrame=0;const svg=$('links');if(!svg)return;
 if(mobile()||!u.tray||u.chatOnly){svg.innerHTML='';return}
 const l=$('queryScroll').getBoundingClientRect(),r=$('sheet').getBoundingClientRect(),paper=$('tray')?.getBoundingClientRect();
 if(!paper)return;
 const lines=current().tray.map((t,i)=>{
  const source=q('[data-n="'+t.nid+'"] .excerpt'),target=q('[data-index="'+i+'"] .stamp');
  if(!source||!target||getA(nd(t.nid))?.id!==t.aid)return '';
  const a=source.getBoundingClientRect(),b=target.getBoundingClientRect(),x=l.right-24,y=a.bottom-6,X=paper.left,Y=b.top+b.height/2;
  if(y<=l.top||y>=l.bottom||Y<=Math.max(paper.top,r.top)||Y>=Math.min(paper.bottom,r.bottom))return '';
  const color=getComputedStyle(source).getPropertyValue('--edge');
  const start=Math.min(x,source.getClientRects()[source.getClientRects().length-1].right+10);
  return '<g stroke="'+color+'" fill="none" opacity="'+(t.on?'.87':'.52')+'"><path d="M'+start+' '+y+' H'+x+'" opacity=".46" stroke-dasharray="2 4"/><path d="M'+x+' '+y+' C'+(x+46)+' '+y+' '+(X-44)+' '+Y+' '+X+' '+Y+'" stroke-width="1.6" '+(t.on?'':'stroke-dasharray="3 4"')+'/><circle cx="'+x+'" cy="'+y+'" r="4" fill="white" stroke-width="2"/><circle cx="'+X+'" cy="'+Y+'" r="3" fill="'+color+'"/></g>'
 }).join('');
 if(linksCache!==lines||svg.innerHTML===''){svg.innerHTML=lines;linksCache=lines}
}
let linksCache='';
root.addEventListener('scroll',scheduleLinks,true);
root.addEventListener('pointermove',()=>{if(drag)scheduleLinks()});

function act(cmd){
 const [k,v,w]=cmd.split(':'),i=Number(v),d=current(),n=nd(u.focus),a=getA(n),p=d?.proposal,x=db.docs.find(y=>y.id===v)||d;
 if(!db.logged&&k!=='login')return;
 if(host&&host.act(k,v,w))return;
 switch(k){
 case 'close':return closeDialog();
 case 'left':u.left=!u.left;if(mobile()&&u.left)u.panel='';break;
 case 'doc':return switchTo(x);
 case 'search':return listModal();
 case 'settings':return settings();
 case 'login':db.logged=true;persist();break;
 case 'logout':if(d&&dirty(d))return modal('有 1 份未同步修改',note('可先下载草稿后退出，或继续同步。'),btn('sync','继续同步')+btn('exitDraft','另存后退出','','primary'));return exit();
 case 'exitDraft':download('未同步草稿.txt',d.title+'\n'+words(d.blocks));return exit();
 case 'new':return newDoc();
 case 'newPreview':{const o=validateText();if(o)$('np').innerHTML=box(E(o.title||'未命名笔记')+'\n\n'+E(o.text),'pre');return}
 case 'newMenu':return modal('添加笔记','<div class="menulist">'+btn('new','空白或粘贴原文','file-plus-2')+btn('newBlank','从空白再问','git-branch')+btn('upload','导入私有包','upload')+btn('sample:fresh','打开示例笔记','book-open')+'</div>');
 case 'newBlank':if(!d){const book=createDoc('未命名笔记','');db.docs.unshift(book);switchTo(book)}u.newBlank=true;return act('blank');
 case 'create':{const val=validateText();if(!val)return;const book=createDoc(val.title,val.text);db.docs.unshift(book);return switchTo(book)}
 case 'upload':return $('upload').click();
 case 'import':db.docs.unshift(cache.import);switchTo(cache.import);cache.import=null;return;
 case 'docMenu':return docMenu(x);
 case 'duplicate':{const book=createDoc(x.title+' · 副本',words(x.blocks));db.docs.unshift(book);return switchTo(book)}
 case 'star':d.star=!d.star;break;
 case 'rename':return modal('重命名笔记','<input id="rename" autofocus value="'+E(x.title)+'">',foot('named:'+x.id,'保存'));
 case 'named':{const t=$('rename').value.trim()||'未命名笔记';if(len(t)>100)return toast('标题最多 100 字');x.title=t;closeDialog();if(x===d)sync();else append(x,'更改标题');break}
 case 'delete':return modal('移入回收站？',box(E(x.title))+note('正文、提案与版本一起移入，保留至 '+fmt(Date.now()+30*864e5,true))+(dirty(x)?note('未同步修改将随笔记保留。'):''),foot('bin:'+x.id,'移入回收站',!!x.proposal?.waiting));
 case 'bin':if(task?.doc===x.id)stop();x.trash=Date.now();cache={};if(x===d)switchTo(db.docs.find(y=>!y.trash));else {closeDialog();render();persist()}return toast('已移入回收站','undoDelete:'+x.id,'撤销');
 case 'trash':return trash();
 case 'undoDelete':if(!x?.trash)return;x.trash=0;if(x.proposal)x.proposal.stale='version';return switchTo(x);
 case 'purge':return modal('永久删除这份笔记？',note('历史和提案也将删除，无法恢复。输入标题「'+E(x.title)+'」确认。')+'<input id="confirmName">',foot('purgeNow:'+x.id,'永久删除'));
 case 'purgeNow':if(!x?.trash||$('confirmName').value!==x.title)return toast('标题不一致');db.docs=db.docs.filter(y=>y!==x);persist();render();return trash();
 case 'sync':return modal('保存状态',box(syncLabel())+note('演示使用本地版本模拟同步，不连接服务器。'+(storage?'数据仅留在当前浏览器。':'本次修改尚未持久保存，请下载。')),btn('rawDraft','复制草稿','copy')+btn('offline',online?'模拟离线':'恢复连接')+btn('syncNow','立即保存','save','primary'));
 case 'rawDraft':return copyText('未确认草稿\n'+words(d.blocks));
 case 'syncNow':closeDialog();return sync();
 case 'offline':online=!online;closeDialog();if(online)sync();toast(online?'已恢复连接':'离线 · 可以继续编辑本机稿');break;
 case 'ask':closeFly();u.hideTools=false;u.panel=u.panel?'':'ask';if(compact())u.left=false;if(mobile())u.tray=false;break;
 case 'readMode':case 'branchMode':{
  closeFly();u.graph=false;u.left=false;u.panel=k==='branchMode'?'ask':'';u.hideTools=false;u.tray=false;break
 }
 case 'graph':closeDialog();closeFly();u.graph=!u.graph;u.chatOnly=false;if(mobile()&&u.graph)u.panel='';break;
 case 'drafts':return drafts(version(d).n!==d.alt.base);
 case 'altTitle':return copyText(d.alt.title);
 case 'menu':return docMenu(d);
 case 'noteOnly':u.chatOnly=false;u.panel='';break;
 case 'chatOnly':u.chatOnly=!u.chatOnly;u.panel='ask';u.graph=false;break;
 case 'direct':case 'partial':case 'redo':case 'editQ':
  closeDialog();u.focus=v;
  return act(({direct:'plan:answer',partial:'collect',redo:'regen',editQ:'renameQ'})[k]);
 case 'wholeA':{closeDialog();const item=nd(v),reply=getA(item);return addMaterial([reply.text,reply.extra].filter(Boolean).join('\n'),item)}
 case 'useReply':return grab(v);
 case 'replyTools':return replyTools(v);
 case 'composeHere':u.chatOnly=false;if(!p?.waiting)u.proposalOpen=false;u.tray=true;if(mobile())u.panel='';render();return revealTray();
 case 'showBoth':u.panel='ask';u.chatOnly=false;u.hideTools=false;break;
 case 'hostFollow':return hostPrompt([getA(nd(v)).text,getA(nd(v)).extra].join('\n'));
 case 'doHostPrompt':return insertPrompt();
 case 'takeToHost':return takeToHost();
 case 'clipHere':return clipHere();
 case 'stitch':return stitch();
 case 'hostReview':return reviewHost();
 case 'editMat':return modal('整理摘句',box(E(d.tray[i].text))+'<div class="menulist">'+btn('up:'+i,'上移','arrow-up','','',i===0)+btn('down:'+i,'下移','arrow-down','','',i===d.tray.length-1)+btn('drop:'+i,'移出候选','x','danger')+'</div>');
 case 'collectMore':u.tray=true;u.panel='ask';break;
 case 'scope':return modal('选择改写范围',note('只用勾选的摘句。默认整段，原文将在确认后才改变。')+'<div class="menulist">'+btn('plan:tray','选择原词、整段或段后','pen-line')+btn('previewMat','逐句检查材料','eye')+(checked().length===2?btn('mutex','两句有分歧','split'):'')+'</div>');
 case 'minus':u.zoom=Math.max(.45,u.zoom-.1);break;
 case 'plus':u.zoom=Math.min(1.6,u.zoom+.1);break;
 case 'tall':u.height=u.height===210?300:u.height===300?148:210;break;
 case 'art':u.hideArt=!u.hideArt;break;
 case 'figureInfo':return showFigure();
 case 'dim':return changeDimension(i);
 case 'addBlock':{const b={id:uid(),t:''};d.blocks.splice(v?d.blocks.indexOf(block(v))+1:d.blocks.length,0,b);closeFly();render();schedule();spotlight(b.id);return focusEdit(b.id,0)}
 case 'selectBlock':u.sel={bid:v,text:block(v).t,from:0};return selectFly(true);
 case 'dropBlock':closeFly();u.tray=false;u.dropTarget='';if(d.blocks.length===1)d.blocks[0].t='';else d.blocks=d.blocks.filter(z=>z.id!==u.sel.bid);u.sel=null;schedule();break;
 case 'explain':u.whole=false;return showExplain();
 case 'clearSel':{u.showMark=false;u.hideTools=true;closeFly();render();if(block(u.sel?.bid))focusEdit(u.sel.bid,u.sel.from+u.sel.text.length);return}
 case 'runExplain':return askQuestion($('custom').value.trim()||'如何理解'+u.sel.text+'？','explain');
 case 'askSel':if(host){closeFly();return hostPrompt(u.sel.text)}rememberInput();closeFly();u.focus=null;u.panel='ask';u.parent=null;u.q='';u.omit=[];u.reset=false;render();return $('prompt').focus();
 case 'writeSel':return plan('selection');
 case 'view':return openQuestion(v,false);
 case 'node':closeDialog();return openQuestion(v);
 case 'continue':openQuestion(n.id);contextDialog();return;
 case 'fork':{const id=n?.parent||n?.id;if(id)openQuestion(id);render();$('prompt').focus();return toast('下一问基于「'+cut(nd(id)?.title||'当前选文',14)+'」')}
 case 'context':return contextDialog();
 case 'contextDone':closeDialog();break;
 case 'nextA':case 'prevA':rememberInput();n.at=(n.at+(k==='prevA'?-1:1)+n.answers.length)%n.answers.length;recallInput();break;
 case 'renameQ':closeDialog();rememberInput();u.parent=n.parent;recallInput();u.q=[u.q,n.title].filter(Boolean).join('\n');render();$('prompt')?.focus();return;
 case 'send':if(u.newBlank&&u.reset&&u.q.trim()){
  const b=createDoc('未命名笔记','');db.docs.unshift(b);const prompt=u.q;switchTo(b);u.q=prompt;u.reset=true;u.panel='ask'
 }return askQuestion(u.q.trim());
 case 'regen':rememberInput();return askQuestion(n.title,'regen');
 case 'stop':return stop();
 case 'checkReq':getA(nd(v)).error=false;toast('已确认中断，未产生完整回答。可以重新生成。');break;
 case 'personal':return addMaterial(getA(nd(v)).text,null,'个人材料 · 未完成');
 case 'questions':return questions();
 case 'see':return see(v,+w);
 case 'fromOld':closeDialog();rememberInput();nd(v).at=+w;u.parent=null;openQuestion(v);return contextDialog();
 case 'blank':closeDialog();rememberInput();u.omit=[];u.bring=[];u.reset=true;u.panel='ask';u.left=false;u.q='';render();return $('prompt').focus();
 case 'blankEnd':u.reset=false;u.newBlank=false;recallInput();break;
 case 'carry':return carry();
 case 'handover':return carry(true);
 case 'bringUp':if(i>0)u.bring.splice(i-1,0,u.bring.splice(i,1)[0]);return carry(scene==='handover',true);
 case 'doneCarry':closeDialog();u.omit=[];break;
 case 'copyCarry':return copyText(u.bring.filter(t=>t.on).map(t=>t.text).concat($('additional').value).join('\n'));
 case 'tray':closeDialog();u.tray=!u.tray;if(mobile())u.panel='';render();if(u.tray)revealTray();return;
 case 'collect':{
  const text=u.take?.aid===a.id&&[a.text,a.extra].some(z=>z.includes(u.take.text))?u.take.text:a.extract;u.take=null;
  modal('摘取原句',note(E(n.title)+' · 回答 '+(n.at+1))+'<textarea id="excerpt" rows="4" readonly>'+E(text)+'</textarea>'+note('选中其中一部分可缩短摘句。不选择则保留全文。加入后仍需勾选。'),foot('addExtract','放入取材区'));return
 }
 case 'addExtract':{const el=$('excerpt'),part=el.value.slice(el.selectionStart,el.selectionEnd);closeDialog();return addMaterial(part||el.value,n,'',part?String(el.selectionStart):'')}
 case 'manual':return modal('粘贴已有材料','<input id="mt" placeholder="来源标题或链接（可选）"><textarea id="raw" placeholder="粘贴原句…"></textarea>'+note('用户提供 · 未核实，不会自动打开链接。'),foot('addManual','放入取材区'));
 case 'addManual':{const text=$('raw').value,title=$('mt').value;closeDialog();return addMaterial(text,null,'未核实 · '+(title||'手动材料'))}
 case 'origin':{const t=d.tray[i];return t.nid?see(t.nid,nd(t.nid).answers.findIndex(r=>r.id===t.aid)):modal(t.title,box(E(t.text)))}
 case 'up':case 'down':closeDialog();return moveTray(i,i+(k==='up'?-1:1));
 case 'drop':closeDialog();return reviseTray(t=>t.splice(i,1));
 case 'undoTray':if(!u.last)return toast('没有可以撤销的取舍');{const z=u.last;reviseTray(()=>d.tray=z);u.last=null;return}
 case 'previewMat':return modal('将使用 '+checked().length+' 条材料',checked().map(t=>box(E(t.condition)+' '+E(t.text))).join('')+note('未采用 '+(d.tray.length-checked().length)+' 条')+d.tray.filter(t=>!t.on).map(t=>note(E(t.text))).join('')+note('未采用内容不会进入草拟，下一步另选目标。'),foot('plan:tray','选择位置',!checked().length||d.lock));
 case 'mutex':d.lock=true;persist();render();return modal('两条材料存在分歧',note('只保留一条，或分别写明适用条件。未处理前无法草拟。')+checked().map((t,j)=>box(E(t.text)+'<input id="term'+j+'" placeholder="补充适用条件">'+btn('only:'+j,'只用这条','check','link'))).join(''),btn('only:-1','都暂缓')+btn('resolve','分情况采用','','primary'));
 case 'only':case 'resolve':{const pair=checked(),terms=pair.map((_,j)=>$('term'+j).value.trim());if(k==='resolve'&&terms.some(t=>!t))return toast('请填写两条条件');closeDialog();return reviseTray(()=>pair.forEach((t,j)=>{if(k==='only')t.on=j===i;else t.condition=terms[j]}))}
 case 'plan':closeDialog();return plan(v);
 case 'replacePlan':d.proposal=null;u.proposalOpen=false;closeDialog();return plan(v,true);
 case 'range':u.plan.range=v;return planForm();
 case 'method':u.plan.method=v;return planForm();
 case 'make':return make();
 case 'expanded':closeDialog();return plan('tray');
 case 'accept':if(p)return confirmPatch();return;
 case 'receipt':return confirmPatch(true);
 case 'peek':u.peek=!u.peek;break;
 case 'later':p.parked=true;u.proposalOpen=false;break;
 case 'resume':closeDialog();if(mobile())u.panel='';u.tray=false;p.parked=false;u.proposalOpen=true;render();q('.patch').scrollIntoView({block:'nearest'});return;
 case 'reject':if(!p||p.waiting)return;d.proposal=null;u.proposalOpen=false;toast('已拒绝，保留 v'+version(d).n);break;
 case 'copyPatch':return copyText(p.text);
 case 'realign':return realign();
 case 'alignAfter':case 'alignReplace':{const target=block($('rebind').value);if(!target)return toast('请选择目标段');return beginProposal({bid:target.id,before:k==='alignAfter'?'':target.t,after:k==='alignAfter',text:p.text,generated:''})}
 case 'history':u.history=!u.history;return historyModal();
 case 'version':case 'source':return historyModal(i,k==='source');
 case 'answerOf':{const t=d.versions[i-1].record.items[+w];return see(t.nid,nd(t.nid).answers.findIndex(x=>x.id===t.aid))}
 case 'compare':return compare(i===version(d).n?Math.max(1,i-1):i,version(d).n);
 case 'restore':return confirmRestore(i);
 case 'doRestore':{u.dropTarget='';u.tray=false;
  if(version(d).n!==cache.restore.base||dirty(d))return toast('当前版本已变');const z=clone(d.versions[cache.restore.n-1]);
  d.title=z.title;d.blocks=z.blocks;d.links=z.links;append(d,'恢复 v'+z.n,{restored:z.n});closeDialog();u.sel=null;toast('已恢复为 v'+version(d).n);break
 }
 case 'export':return exportView();
 case 'download':case 'copy':{
  if(dirty(d)||version(d).n!==cache.exportN)return exportView();
  const text=exportText();return k==='copy'?copyText(text):download(d.title+'-v'+version(d).n+'.txt',text)
 }
 case 'copyDownload':return download('笔记.txt',$('manualCopy').value);
 case 'pack':return pack();
 case 'packDownload':{const doc=clone(d);delete doc.sentQuestions;delete doc.request;doc.proposal=null;delete doc.alt;doc.nodes.forEach(y=>{y.draft='';y.answers.forEach(a=>{delete a.input;delete a.omit})});download(d.title+'.json',JSON.stringify({format:'GitBrain-local-1',doc}),'application/json');return closeDialog()}
 case 'host':if(!d)return toast('请先新建笔记');return host?reviewHost():hostClips();
 case 'grant':{
  const texts=all('[data-host]:checked').map(el=>$('frag'+el.dataset.host).value).filter(t=>t.trim());if(!texts.length)return toast('请指定片段');
  db.permit=true;closeDialog();u.left=false;texts.forEach(t=>addMaterial(t,null,'dsh · 手动提供 · 未核实'));return
 }
 case 'revoke':db.permit=false;closeDialog();toast('已撤销模拟授权，已引入的材料仍保留');break;
 case 'bind':case 'relink':{
  closeFly();const options=id=>d.blocks.map((z,i)=>'<option value="'+z.id+'" '+(id===z.id?'selected':'')+'>'+E(cut(z.t,30))+'</option>').join('');
  modal('关联前提','<label>这个段落<select id="tar" '+(p?'disabled':'')+'>'+options(p?.bid||u.sel?.bid)+'</select></label><label>依赖于<select id="src">'+options(d.blocks[0].id)+'</select></label>'+note(p?'仅在接受提案后建立关系。':'事后补充，不改变原先的来源记录。'),foot('doBind:'+(v||''),'确认关联'));return
 }
 case 'doBind':{const source=$('src').value,target=$('tar').value;if(source===target)return toast('请选两个不同的段');if(p)p.bind=source;else {d.links=d.links.filter(l=>l.id!==v);d.links.push({id:uid(),source,target,base:block(source).t});version(d).links=clone(d.links)}closeDialog();toast('已记录关联');break}
 case 'conditions':return conditions();
 case 'condition':return condition();
 case 'tryCond':{
  const mode=$('cmode').value,t=$('cond').value,b=d.blocks[0],j=Number(t.match(/=\s*(\d+)/)?.[1]);if(!j)return toast('请写出 dₖ = 正整数');
  if(mode==='test')return modal('试算结果',box('除数 '+Math.sqrt(j)+'，得分 '+16/Math.sqrt(j))+note('正式稿未改变。'),btn('condition','返回')+btn('close','完成','','primary'));
  if(d.proposal)return toast('请先处理已有提案');
  return beginProposal({bid:b.id,before:mode==='other'?'':b.t,after:mode==='other',text:mode==='remove'?'':(mode==='other'?'另一例 · ':'')+t})
 }
 case 'reviewOk':case 'reviewPatch':{
  const l=d.links.find(z=>z.id===v),s=block(l.source),b=block(l.target);if(!s||!b)return toast('位置失效，请重新关联');
  if(k==='reviewOk'){l.base=s.t;version(d).links=clone(d.links);persist();render();return conditions()}
  if(p)return toast('请先处理当前提案');const div=Math.sqrt(Number(s.t.match(/=\s*(\d+)/)?.[1]));
  const text=d.kind==='formula'&&div?(b.t.includes('除数')?'除数 √dₖ = '+div+'。':'缩放后得分为 16 ÷ '+div+' = '+16/div+'。'):b.t;
  return beginProposal({bid:b.id,before:b.t,text,condition:v,observed:s.t})
 }
 case 'demo':return demo();
 case 'sample':return sample(v);
 case 'fault':closeDialog();if(v==='expire')return exit();if(v==='disk')return modal('本机也未保存',note('模拟存储空间已满，请在离开前复制草稿。')+box(E(words(d.blocks))),btn('rawDraft','复制当前草稿','copy','primary'));fault=v;return toast('已设置下次操作的演示情境');
 case 'keepDraft':case 'applyTitle':{
  if(k==='keepDraft'||version(d).n===3)db.docs.push(createDoc(k==='keepDraft'?d.alt.title:'考前复习',d.alt.text));
  if(k==='applyTitle'){d.title=d.alt.title;append(d,'手动合入标题')}
  delete d.alt;closeDialog();break
 }
 default:return toast('此操作暂时不可用')
 }
 persist();render()
}
function exit(){if(task)stop();closeFly();closeDialog();db.logged=false;persist();render()}
root.addEventListener('click',e=>{
 if(e.target.dataset.use!=null&&!selection()?.toString())return q('[data-take="'+e.target.dataset.use+'"]')?.click();
 const b=e.target.closest('[data-do]');if(b&&!b.disabled)act(b.dataset.do)
});
root.addEventListener('change',e=>{
 const t=e.target,i=t.dataset;
 if(t.id==='place'){u.plan.bid=t.value;u.plan.range='all';planForm()}
 if(t.id==='whole'){const input=$('custom').value;u.whole=t.checked;showExplain();$('custom').value=input}
 if(t.id==='withTitle'||t.id==='still')exportText();
 if(t.id==='verA'||t.id==='verB')compare(+$('verA').value,+$('verB').value);
 if(i.take!=null){const k=+i.take;reviseTray(rows=>rows[k].on=t.checked);q('[data-take="'+k+'"]')?.focus()}
 if(i.host!=null)$('hc').textContent='仅带入 '+all('[data-host]:checked').length+' 条 · 不写入正文';
 if(i.context!=null){if(t.checked)u.omit=u.omit.filter(k=>k!==+i.context);else u.omit.push(+i.context)}
 if(i.context!=null){rememberInput();persist()}
 if(i.bring!=null)u.bring[+i.bring].on=t.checked
});
let composing=false;
root.addEventListener('compositionstart',()=>composing=true);
root.addEventListener('compositionend',e=>{composing=false;if(e.target.dataset.b)e.target.dispatchEvent(new Event('input',{bubbles:true}))});
root.addEventListener('input',e=>{
 const t=e.target,d=current();
 if(t.dataset.b&&!composing){
  if(host)host.edited(t);
  u.hideTools=true;const b=block(t.dataset.b);b.t=t.innerText.replace(/\r\n?/g,'\n');u.sel={bid:b.id,text:b.t,from:0};closeFly();
  schedule()
 }
 if(t.id==='prompt'){u.q=t.value;rememberInput();persist()}
 if(t.id==='patchText'){
  d.proposal.text=t.value;const warning=reason(d.proposal);$('blocker').textContent=warning;
  if(q('[data-do="accept"]'))q('[data-do="accept"]').disabled=!!warning;persist()
 }
 if(t.id==='search'||t.id==='findQ'){
  const type=t.id==='search'?'doc':'question',items=all('[data-'+type+']');
  items.forEach(b=>b.hidden=!b.dataset[type].toLowerCase().includes(t.value.trim().toLowerCase()));$('noResults').hidden=items.some(x=>!x.hidden)
 }
 if(t.id==='ntitle'||t.id==='ntext')validateText();
 if(t.dataset.btext!=null)u.bring[+t.dataset.btext].text=t.value
});
function detectSelection(){
 const s=selection();if(!s?.rangeCount||s.isCollapsed||$('dialog').open)return;
 const r=s.getRangeAt(0),el=r.commonAncestorContainer,base=(el.nodeType===1?el:el.parentElement)?.closest('.edit,[data-answer]');
 if(!base)return;
 if(base.dataset.answer){
  const n=nd(base.dataset.answer);if(!getA(n)?.complete)return;
  u.take={aid:getA(n).id,text:s.toString()};
  const r=s.getRangeAt(0).getBoundingClientRect(),f=$('fly'),bb=$('app').getBoundingClientRect();
  f.innerHTML='<div class="float">'+btn('useReply:'+n.id,'摘到笔记','quote','link')+'</div>';
  u.fly='selection';f.style.top=Math.max(0,r.top-bb.top-f.offsetHeight-6)+'px';f.style.left=Math.min(r.left-bb.left,bb.width-f.offsetWidth-8)+'px';return
 }
 const before=r.cloneRange();before.selectNodeContents(base);before.setEnd(r.startContainer,r.startOffset);
 const text=r.toString();if(!text)return;
 u.sel={bid:base.dataset.b,text,from:before.toString().length};s.removeAllRanges();selectFly()
}
root.addEventListener('pointerup',e=>{if(e.target.closest('.edit,[data-answer]'))setTimeout(detectSelection,0)});
root.addEventListener('keydown',e=>{
 if(e.isComposing||composing)return;
 if($('dialog').open){if(host&&e.key==='Escape'){closeDialog();return}if(e.key==='Enter'&&e.target.id==='rename')q('.mfoot .primary').click();return}
 if(!db.logged)return;
 const mod=e.ctrlKey||e.metaKey;
 if(e.key==='Escape'){if(u.chatOnly)act('showBoth');else if(u.left)act('left');else if(u.fly==='selection'){closeFly();u.take=null}else if(u.fly)act('clearSel');else if(u.proposalOpen&&!current().proposal?.waiting)act('later');else if(u.graph)act('graph');else if(u.tray)act('tray');else if(u.panel)act('ask');return}
 if(!host&&mod&&e.key.toLowerCase()==='k'){e.preventDefault();listModal()}
 if(mod&&e.key.toLowerCase()==='s'){e.preventDefault();sync()}
 if(e.key==='Enter'&&!e.shiftKey){
  if(e.target.id==='prompt'||e.target.id==='custom'){e.preventDefault();act(e.target.id==='custom'?'runExplain':'send')}
  else if(e.target.matches('h1'))act('rename');
  else if(e.target.dataset.b){
   const el=e.target,b=block(el.dataset.b),r=selection().getRangeAt(0),q=r.cloneRange();q.selectNodeContents(el);q.setEnd(r.startContainer,r.startOffset);e.preventDefault();
   const offset=q.toString().length,rest=b.t.slice(offset+r.toString().length);b.t=b.t.slice(0,offset);act('addBlock:'+b.id);
   const next=current().blocks[current().blocks.indexOf(b)+1];next.t=rest;render();focusEdit(next.id,0);schedule()
  }
 }
 if(e.key==='Backspace'&&e.target.dataset.b&&!e.target.textContent.trim()&&current().blocks.length>1){
  const b=block(e.target.dataset.b),i=current().blocks.indexOf(b),dest=current().blocks[i-1]||current().blocks[1];e.preventDefault();u.sel={bid:b.id};act('dropBlock');focusEdit(dest.id,dest.t.length)
 }
});
root.addEventListener('keyup',e=>{if(e.key==='Shift'&&e.target.dataset.b)detectSelection()});
root.addEventListener('scroll',e=>{if(e.target.id==='sheet'&&u.fly&&u.fly!=='selection')placeFly()},true);
let drag;
root.addEventListener('pointerdown',e=>{
 if(e.target.id==='resize'||e.target.id==='gdrag'){e.target.setPointerCapture(e.pointerId);drag={type:e.target.id,x:e.clientX,y:e.clientY,w:$('sheet').offsetWidth,h:u.height};e.preventDefault()}
});
root.addEventListener('pointermove',e=>{
 if(!drag)return;
 if(drag.type==='resize'){resizeW=Math.max(390,Math.min(innerWidth-390,drag.w+drag.x-e.clientX));$('app').style.setProperty('--rw',resizeW+'px')}
 else{u.height=Math.min(innerHeight*.42,Math.max(135,drag.h+e.clientY-drag.y));q('.graph').style.height=u.height+'px'}
});
root.addEventListener('pointerup',()=>drag=null);
root.addEventListener('dragstart',e=>{if(e.target.dataset.index)e.dataTransfer.setData('text/x-gb',e.target.dataset.index)});
root.addEventListener('dragover',e=>{if(e.target.closest('.material'))e.preventDefault()});
root.addEventListener('drop',e=>{const b=e.target.closest('.material'),from=e.dataTransfer.getData('text/x-gb');if(b&&from){e.preventDefault();moveTray(+from,+b.dataset.index)}});
let lastWidth=innerWidth;
window.addEventListener('resize',()=>{if(host)return;
 if(innerWidth!==lastWidth){u.left=false;lastWidth=innerWidth;if(mobile()&&u.panel&&u.tray)u.panel='';render()}
},{signal:controller.signal});
db.docs=db.docs.filter(d=>!d.trash||Date.now()-d.trash<30*864e5);
render();

      // Keep this outside #app so changing notebooks or opening a branch
      // never replaces the exit control. Do not close the in-memory tab.
      host.listen();
      host.readStore();
      const leave=document.createElement('button');
      leave.type='button';
      leave.className='gb-return';
      leave.title='返回 dsh';
      leave.setAttribute('aria-label','关闭笔记，回到对话');
      leave.innerHTML=icon('x',19);
      async function returnToChat(){
        await host.flush();
        if(controller.signal.aborted)return;
        if(host.frame){
          restoreNavigation();host.setMode('off');
          requestAnimationFrame(()=>{if(host.mode==='off')host.frame.opener?.focus({preventScroll:true})});
          return
        }
        const sidebar=api.sidebarRight;
        const session=sidebar.mounted?.getSnapshot?.();
        if(session!==undefined&&session!==host.sessionId)return;
        const target=sidebar.focusedTarget?.(root.host);
        if(target?.host==='float')sidebar.dock(target.paneId);
        if(sidebar.isFullscreen?.())sidebar.exitFullscreen?.();
        if(sidebar.isExpanded())sidebar.toggleExpanded();
      }
      leave.addEventListener('click',returnToChat);
      root.insertBefore(leave,$('app'));
      root.addEventListener('keydown',e=>{
        if(e.key!=='Escape'||e.isComposing||composing||e.repeat||e.defaultPrevented)return;
        // Dialogs and local layers have their own Escape behavior.
        if(u.capture&&!$('dialog').open){e.preventDefault();e.stopPropagation();act('gbCancel');return}
        if($('gb-demo-slot')?.querySelector('.editing')||$('dialog').open||u.chatOnly||u.left||u.fly||u.proposalOpen||u.graph||u.panel)return;
        e.preventDefault();e.stopPropagation();returnToChat()
      },{capture:true,signal:controller.signal});
      const observer=new ResizeObserver(()=>{syncPane();host.draw()});
      observer.observe(host.root.host);
      return {
        mode(next){host.mode=next;syncPane();host.draw();host.refreshNav()},
        navigate(cmd){
          if(!storeLoaded)return;
          if($('dialog').open)return toast('请先处理当前窗口');
          if(u.capture||u.transport?.type==='ask'||u.transport?.type==='clip')return toast('请先处理当前输入');
          if(current()&&dirty(current())&&!sync())return;
          if(cmd==='doc:'+current()?.id&&!u.transport)return;
          u.transport=null;act(cmd)
        },
        receive(text){
          if(!db.logged)return;
          if(!storeLoaded){queuedCapture=text;return}
          if($('dialog').open)return toast('请先处理当前窗口，再重新摘句');
          host.receive(text)
        },
        dispose(){
          if(navigation?.sessionId===host.sessionId)publish(null);
          host.flush();observer.disconnect();cancelAnimationFrame(pendingDraw);controller.abort();clearTimeout(task?.timer);clearTimeout(saveTimer);clearTimeout(toastTimer);
          host.root.replaceChildren()
        }
      }
    }
    function SideDoor({sessionId}){
      if(!frames.has(sessionId))return h(Notebook,{sessionId});
      return h('button',{type:'button',style:{...actionStyle,margin:20},onClick:()=>{
        if(api.sidebarRight.isExpanded())api.sidebarRight.toggleExpanded();
        open(sessionId)
      }},'打开 GitBrain 写作空间')
    }
    function Notebook({sessionId,frame,mode}){
      const ref=useRef(null),surface=useRef(null);
      useLayoutEffect(()=>{
        const el=ref.current;
        const root=el.shadowRoot||el.attachShadow({mode:'open'});
        const binding=api.sessions.binding(sessionId);
        const host={root,sessionId,frame,mode,bridge:createBridge(api),
          setMode(next){if(frame)frame.mode(next)},
          locate(messageId){
            const anchor=anchors.get(sessionId+'/'+messageId);
            if(!anchor?.isConnected)return false;
            frame?.mode('pair');
            requestAnimationFrame(()=>{anchor.scrollIntoView({block:'center'});anchor.focus()});return true
          },
          append(text){
            const scope=api.sessions.scope(sessionId);
            const input=scope?.get('conversation')?.input;
            if(!binding||!input||binding!==api.sessions.binding(sessionId))return false;
            try{
              if(input.requestDraftInitialization(binding,{prompt:text,whenDraftExists:'append'})!=='applied')return false
            }catch{return false}
            requestAnimationFrame(()=>{if(api.sessions.binding(sessionId)===binding)input.for?.(scope)?.focus?.()});
            return true
          }
        };
        const content=surface.current=mount(host);
        mounted.set(sessionId,content);
        const item=pending.get(sessionId);
        if(item){pending.delete(sessionId);content.receive(item)}
        return ()=>{if(mounted.get(sessionId)===content)mounted.delete(sessionId);content.dispose()}
      },[sessionId,frame]);
      useLayoutEffect(()=>{surface.current?.mode(mode)},[mode]);
      return h('div',{ref,'data-gitbrain':'note','data-mode':mode||'side',style:{width:'100%',height:'100%',minWidth:0,display:'block',overflow:'hidden'}})
    }
    return {
      inject:['slots','connection','sidebarRightTabs','sidebarRight','sessions','uiConversation','layout'],
      apply(ctx){
        api=ctx;
        ctx.slots.inject('sidebar.session.action',()=>ctx.slots.register({name:'sidebar.session.action',id,order:110},Sidebar));
        ctx.slots.inject(frameSeat,()=>ctx.slots.register({name:frameSeat,id,order:90},Frame));
        ctx.slots.inject(entrySeat,()=>ctx.slots.register({name:entrySeat,id,order:40},Entry));
        ctx.effect(()=>ctx.sidebarRightTabs.register({
          id,kind,keepMounted:true,title:()=> 'GitBrain',
          guide:[{id:'notebook',order:80,title:()=> 'GitBrain',description:()=> '把会话里的原句整理成笔记 · 体验版'}]
        }), 'GitBrain page');
        ctx.slots.inject(seat,()=>ctx.slots.register({name:seat,key:id},SideDoor));
        ctx.slots.inject(selectionSeat,()=>ctx.slots.register({name:selectionSeat,id:id+'.pick',order:100},Pick));
        ctx.slots.inject(replySeat,()=>ctx.slots.register({name:replySeat,id:id+'.reply',order:20},Reply))
      }
    }
  }
});
