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
    __BRIDGE__
    function mountCanvas(container,connection){
      __CANVAS_APP__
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
      inject:['slots','sessions','uiConversation','layout',__BRIDGE_INJECT__],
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
