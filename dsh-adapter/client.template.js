// Only explicit user actions can copy selected text or one completed reply.
window.__ModuleLoader__.load({
  id: __PACKAGE_ID__,
  factory(require) {
    const {createElement:h,useRef,useState,useContext,createContext,useLayoutEffect}=require('react');
    const id=__PACKAGE_ID__,kind='gitbrain-prototype';
    const seat='sidebar.right.pane.tab',frameSeat='conversation.hero.frame',entrySeat='conversation.input.left';
    const selectionSeat='conversation.chat.selection-actions',replySeat='conversation.chat.assistant-actions';
    const FrameContext=createContext(null);
    const mounted=new Map(), pending=new Map(), frames=new Map(), anchors=new Map();
    __GB_BRIDGE__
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
      host.root.innerHTML=__GB_COMPONENT__;
      __GB_NATIVE__
      __GB_SCRIPT__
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
