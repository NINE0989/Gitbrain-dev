// Installed as a client module. Only the selection action receives text from dsh.
window.__ModuleLoader__.load({
  id: __PACKAGE_ID__,
  factory(require) {
    const {createElement:h,useRef,useLayoutEffect}=require('react');
    const id=__PACKAGE_ID__, kind='gitbrain-prototype', seat='sidebar.right.pane.tab';
    const selectionSeat='conversation.chat.selection-actions', replySeat='conversation.chat.assistant-actions';
    const mounted=new Map(), pending=new Map();
    let api;
    function open(sessionId,text) {
      const item={text};
      pending.set(sessionId,item);
      api.sidebarRight.openTab(kind);
      const surface=mounted.get(sessionId);
      if(surface){pending.delete(sessionId);surface.receive(text)}
      else setTimeout(()=>{if(pending.get(sessionId)===item)pending.delete(sessionId)},15000)
    }
    function Pick({sessionId,readText,clearSelection,dismiss}) {
      return h('button',{type:'button',style:{
        color:'var(--dsw-alias-label-primary)',background:'none',border:0,
        font:'var(--dsw-font-xs-13)',cursor:'pointer',padding:'5px 10px'
      },onPointerDown:e=>e.preventDefault(),onClick:()=>{
        const text=readText();
        if(text?.trim()){open(sessionId,text);clearSelection()}
        dismiss()
      }},'摘到笔记')
    }
    function Manual({sessionId}){
      return h('button',{type:'button',title:'打开笔记，可手动粘贴原句',
        style:{background:'transparent',border:0,fontSize:13,color:'var(--dsw-alias-label-secondary)',cursor:'pointer'},
        onClick:()=>open(sessionId,'')},'摘到笔记')
    }
    function mount(host){
      host.root.innerHTML=__GB_COMPONENT__;
      __GB_SCRIPT__
      const observer=new ResizeObserver(syncPane);
      observer.observe(host.root.host);
      return {
        receive(text){
          if(!db.logged)return;
          if($('dialog').open)return toast('请先处理当前窗口，再重新摘句');
          reviewHost(text)
        },
        dispose(){
          observer.disconnect();controller.abort();clearTimeout(task?.timer);clearTimeout(saveTimer);clearTimeout(toastTimer);
          host.root.replaceChildren()
        }
      }
    }
    function Notebook({sessionId}){
      const ref=useRef(null);
      useLayoutEffect(()=>{
        const el=ref.current;
        const root=el.shadowRoot||el.attachShadow({mode:'open'});
        const content=mount({root,append(text){
          const binding=api.sessions.binding(sessionId);
          const conversation=api.sessions.scope(sessionId)?.get('conversation');
          if(!binding||!conversation?.input)return false;
          return conversation.input.requestDraftInitialization(binding,{prompt:text,whenDraftExists:'append'})==='applied'
        }});
        mounted.set(sessionId,content);
        const item=pending.get(sessionId);
        if(item){pending.delete(sessionId);content.receive(item.text)}
        return ()=>{if(mounted.get(sessionId)===content)mounted.delete(sessionId);content.dispose()}
      },[sessionId]);
      return h('div',{ref,'data-gitbrain':'note',style:{width:'100%',height:'100%',minWidth:0,display:'block',overflow:'hidden'}})
    }
    return {
      inject:['slots','sidebarRightTabs','sidebarRight','sessions'],
      apply(ctx){
        api=ctx;
        ctx.effect(()=>ctx.sidebarRightTabs.register({
          id,kind,keepMounted:true,title:()=> 'GitBrain',
          guide:[{id:'notebook',order:80,title:()=> 'GitBrain',description:()=> '把会话里的原句整理成笔记 · 体验版'}]
        }), 'GitBrain page');
        ctx.slots.inject(seat,()=>ctx.slots.register({name:seat,key:id},Notebook));
        ctx.slots.inject(selectionSeat,()=>ctx.slots.register({name:selectionSeat,id:id+'.pick',order:100},Pick));
        ctx.slots.inject(replySeat,()=>ctx.slots.register({name:replySeat,id:id+'.reply',order:20},Manual))
      }
    }
  }
});
