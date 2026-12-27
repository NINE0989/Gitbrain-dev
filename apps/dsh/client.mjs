import { dshCapture } from './selection.ts'
import {activeProject,prefixFor} from './project.mjs'

window.__ModuleLoader__.load({
  id:'dsh-gitbrain',
  factory(require){
    const {createElement:h,useState,useRef,useEffect,useSyncExternalStore}=require('react')
    return {inject:['slots','layout','theme','sessions','workspaces','uiConversation'],apply(ctx){
      let pending=null
      const key='gitbrain'
      let activeFrame
      function syncTheme(){
        const root=activeFrame?.contentDocument?.documentElement
        if(root)root.dataset.mode=ctx.theme.getTheme().active.colorScheme
      }
      ctx.on('theme/change',syncTheme)
      function conversation(workspace){
        const active=activeProject(ctx)
        if(active?.workspace!==workspace) return
        const row=active.session
        const binding=ctx.sessions.binding(row.id)
        const scope=ctx.sessions.scope(row.id)
        const input=scope?.get('conversation')?.input
        const editor=input?.for(scope)
        if(!binding || !editor?.canInsertReferences() || editor.state.getSnapshot().phase!=='plain') return
        return {binding,input,title:row.displayTitle || row.title || '当前会话'}
      }
      function Icon({size=20}){
        return h('svg',{width:size,height:size,viewBox:'0 0 24 24',fill:'none',stroke:'currentColor',strokeWidth:1.7,'aria-hidden':true},
          h('path',{d:'M3 12C9 12 8 4 14 4S19 12 21 12C15 12 16 20 10 20S5 12 3 12ZM3 12H21'}),
          ...[3,21].map(cx=>h('circle',{key:cx,cx,cy:12,r:1.7,fill:'currentColor'})))
      }
      function Selection({readText,clearSelection,dismiss,sessionId,useSessions,messageId}){
        const title=useSessions(s=>s.byId[sessionId]?.displayTitle??s.byId[sessionId]?.title)
        const [issue,setIssue]=useState('')
        const owner=useRef(sessionId)
        owner.current=sessionId
        useEffect(()=>()=>{owner.current=null},[])
        async function open(){
          try{
            const active=activeProject(ctx)
            if(active?.session.id!==sessionId){setIssue('请先选择所属工作区的会话');return}
            let text
            if(messageId){
              const chat=ctx.uiConversation.binding(sessionId).target('chat').getSnapshot()
              const turns=chat?.timeline.turns.values()??[]
              for(const turn of turns){
                const tail=turn.data.get('turn-tail')?.closing
                if(tail?.finalNode?.messageId===messageId){
                  text=tail.blocks.filter(block=>block.kind==='text').map(block=>block.text).join('')
                  break
                }
              }
            }else text=readText()
            const capture=await dshCapture(async()=>text?{text,title:String(title||'dsh 摘录').slice(0,300)}:null).capture()
            const next=activeProject(ctx)
            if(!capture || owner.current!==sessionId || next?.session.id!==sessionId || next.workspace!==active.workspace){
              setIssue('请重新选中文字');return
            }
            pending={capture,answer:!!messageId,sessionId,workspace:active.workspace}
            ctx.layout.selectPanel(key)
            clearSelection?.()
            dismiss?.()
          }catch{pending=null;setIssue('请重新选择 1 至 32000 个字符')}
        }
        const label=messageId?'用这条回答打开 GitBrain':'在 GitBrain 中打开'
        return h('button',{type:'button',title:issue||label,'aria-label':label,onPointerDown:e=>e.preventDefault(),onClick:open,
          style:{display:'inline-flex',alignItems:'center',gap:6,padding:'5px 9px',border:0,borderRadius:8,
            background:'transparent',color:'inherit',font:'inherit',cursor:'pointer'}},
          h(Icon,{size:16}),issue||(messageId?null:label))
      }
      function subscribe(listener){
        const sessions=ctx.sessions.list.subscribe(listener)
        const projects=ctx.workspaces.list.subscribe(listener)
        return ()=>{sessions();projects()}
      }
      const current=()=>activeProject(ctx)?.workspace
      function Panel(){
        const workspace=useSyncExternalStore(subscribe,current)
        if(!workspace) return h('section',{style:{margin:'auto',width:'100%',maxWidth:440,padding:'min(7vw,40px)',lineHeight:1.7}},
          h(Icon,{size:34}),
          h('h2',{style:{margin:'18px 0 8px',fontSize:23,fontWeight:600}},'先选一个工作区'),
          h('p',{style:{fontSize:15,opacity:.8}},'点左侧「工作区」旁的 + 选择文件夹，再新建或打开会话。回到 GitBrain 后，你就能在这个工作区起稿、追问和保存画布。'),
          h('button',{onClick:()=>ctx.layout.selectPanel(null),style:{marginTop:20,padding:'8px 18px',border:'1px solid currentColor',
            borderRadius:12,color:'inherit',background:'transparent',fontSize:14,cursor:'pointer'}},'返回 dsh 聊天'))
        return h(ProjectPanel,{key:workspace,workspace})
      }
      function ProjectPanel({workspace}){
        const frame=useRef(null)
        const [slow,setSlow]=useState(false)
        const [start]=useState(()=>{
          let hash=''
          try{ hash=sessionStorage.getItem(prefixFor(workspace)+'gitbrain:dsh:panel')||'' }catch{}
          return '/api/gitbrain/index.html'+(/^(demo|[0-9a-f-]{36})$/.test(hash)?'#'+hash:'')
        })
        useEffect(()=>{
          activeFrame=frame.current
          let target
          const timer=setTimeout(()=>setSlow(true),12000)
          function receive(e){
            if(e.origin!==location.origin || e.source!==frame.current?.contentWindow || current()!==workspace) return
            if(e.data==='gitbrain:back'){ctx.layout.selectPanel(null);return}
            if(e.data?.type==='gitbrain:check'){
              target=conversation(workspace)
              e.source.postMessage({type:'gitbrain:destination',title:target?.title},location.origin)
              return
            }
            if(e.data?.type==='gitbrain:append'){
              const old=target
              target=undefined
              const next=conversation(workspace), text=e.data.text
              if(old && next && old.binding===next.binding && old.title===next.title &&
                 typeof text==='string' && text.trim() && text.length<=32000 &&
                 next.input.requestDraftInitialization(next.binding,{prompt:text,whenDraftExists:'append'})==='applied'){
                ctx.layout.selectPanel(null)
              }else e.source.postMessage({type:'gitbrain:destination'},location.origin)
              return
            }
            if(e.data!=='gitbrain:ready') return
            syncTheme()
            clearTimeout(timer)
            setSlow(false)
            if(pending){
              if(pending.workspace===workspace && activeProject(ctx)?.session.id===pending.sessionId){
                const {capture,answer}=pending
                e.source.postMessage({type:'gitbrain:excerpt',capture,answer},location.origin)
              }
              pending=null
            }
          }
          window.addEventListener('message',receive)
          return ()=>{activeFrame=null;pending=null;clearTimeout(timer);window.removeEventListener('message',receive)}
        },[])
        return h('div',{style:{height:'100%',width:'100%',position:'relative',overflow:'hidden'}},
          h('iframe',{ref:frame,src:start,'data-workspace':workspace,onLoad:syncTheme,title:'GitBrain',style:{border:0,width:'100%',height:'100%',display:'block'}}),
          slow?h('button',{onClick:()=>ctx.layout.selectPanel(null),style:{position:'absolute',top:12,left:12}},
            '工作区未加载，请检查插件和登录状态 · 返回聊天'):null)
      }
      function register(name,options,view){
        ctx.slots.inject(name,()=>ctx.slots.register({name,...options},view))
      }
      register('main',{key},Panel)
      register('sidebar.panellist',{id:key,label:'GitBrain',order:200},Icon)
      register('conversation.chat.selection-actions',{id:'gitbrain.open',label:'GitBrain',order:100},Selection)
      register('conversation.chat.assistant-actions',{id:'gitbrain.answer',label:'GitBrain',order:110},Selection)
    }}
  }
})
