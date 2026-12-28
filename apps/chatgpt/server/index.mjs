import { createServer } from 'node:http'
import { readFileSync, mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { z } from 'zod'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js'
import { registerAppTool, registerAppResource, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import { createStore, schemas } from './workspace.mjs'

const pluginVersion = import.meta.gitbrainVersion
const defaultUri = pluginVersion ? 'ui://gitbrain/workspace-'+pluginVersion+'.html' : 'ui://gitbrain/workspace-v23-absorb.html'
const descriptions = {
  open_home:'打开 GitBrain 首页，提供最近话题、开始起稿、空白写作和示例画布。用户只要求打开 GitBrain 时使用。',
  get_home:'只读恢复当前 GitBrain 首页或文稿',
  home_action:'当前内联首页的导航和起稿状态',
  fail_draft:'本轮首页起稿不能完成时，使用本轮 request 告知原卡片失败原因。',
  submit_draft:'每条新的 GitBrain 首页起稿消息都是独立请求，按本轮 request 分别调用一次。照抄 request，提交标题与完整 Markdown 首答，原组件会自动进入画布。不要另开工作区。',
  open_workspace: '在 GitBrain 多节点画布打开原题和解答。传入标题、用户原题和完整首答，保留条件。',
  archive_branch: '将分支及其子节点移入回收区或恢复',
  stage_proposal: '将当前 GitBrain 画布追问的回复暂存为独立分支，不直接更改原文。照抄 workspace、node、revision、request，reply 填完整回答，replacement 只替换选区。修改题目且解答需要同步时，另用 linkedAnswer 提供修改后整道题的完整解答。由用户分两步确认。',
  get_workspace: '读取原画布',
  fork_node: '将追问回答展开为独立文稿',
  reset_positions:'恢复画布自动排布，保留宽度与折叠状态',
  layout_node: '保存节点位置、宽度或折叠状态',
  save_document: '保存指定文稿',
  notebook:'仅供画布管理草稿、历史、附件和本机导出',
  begin_branch: '创建划词或收束分支',
  record_decision:'确认、修订或撤回工作区决策，不改正文',
  decide_proposal: '在原画布确认或拒绝'
}
export function createMcp(store, html, trace = () => {}, inlineReplies = false) {
  const uri = inlineReplies ? 'ui://gitbrain/workspace-v23-inline-absorb.html' : defaultUri
  const server = new McpServer({ name: 'gitbrain', version: pluginVersion || '0.1.0' })
  registerAppResource(server, 'workspace', uri, {mimeType: RESOURCE_MIME_TYPE}, async () => {
    trace('resource/read '+(pluginVersion || 'workspace-v23'))
    return { contents: [{ uri, mimeType: RESOURCE_MIME_TYPE, text: html,
      _meta: { ui: { csp: { connectDomains: [], resourceDomains: [] } } } }]
    }
  })
  for (const [name, inputSchema] of Object.entries(schemas)) {
    const open = name === 'open_workspace'
    const stage = name === 'stage_proposal'
    // Both single-user HTTP hosts receive a fresh
    // private widget payload after a successful one-time proposal.
    const resume = stage && inlineReplies
    const home = name==='open_home' || name==='home_action' || name==='get_home'
    const ui = resume ? {resourceUri:uri, visibility:['model']} : open || name==='open_home' ? { resourceUri: uri } : { visibility: [stage || name==='submit_draft' || name==='fail_draft' ? 'model' : 'app'] }
    registerAppTool(server, name, {
      description: descriptions[name], inputSchema,
      ...(name==='open_home'?{outputSchema:{view:z.literal('home')}}:{}),
      ...(open ? { outputSchema: { title: schemas.open_workspace.title, revision: z.int().nonnegative() } } : {}),
      annotations: { readOnlyHint: name === 'get_workspace' || name==='get_home', destructiveHint: ['save_document','decide_proposal','archive_branch','notebook'].includes(name), openWorldHint: false },
      _meta: { ui, ...(resume || open || name==='open_home' ? { 'openai/outputTemplate': uri } : {}) }
    }, async args => {
      try {
        const data = store.run(name, args, {resume})
        trace(name)
        if(name==='get_home' && args.rendered)trace('rendered '+args.rendered)
        if(home)return {...(name==='open_home'?{structuredContent:{view:'home'}}:{}),content:[{type:'text',text:'GitBrain 首页已就绪'}],_meta:{home:store.legacy?{...data,legacy:true,pluginVersion}:data}}
        if(name==='fail_draft')return {content:[{type:'text',text:'已通知首页，未创建文稿。'}]}
        if(name==='submit_draft')return {content:[{type:'text',text:'首答已保存，原画布可读取。'}]}
        if (name === 'get_workspace' && args.rendered) {
          trace('rendered ' + args.rendered.join(' '))
        }
        const text = open ? '文稿已保存，画布是否显示取决于客户端。' : resume ? '已提交提案，请在最新回复的画布审阅' : stage ? '已提交提案，请在原画布审阅' : '完成'
        return {
          content: [{ type: 'text', text }],
          ...(open || resume ? { structuredContent:{ title:data.title, revision:data.revision } } : {}),
          ...(stage && !resume ? {} : { _meta: { board: data, ...(resume ? {inlineReply:true} : {}) } })
        }
      } catch (error) {
        return { isError: true, content: [{ type: 'text', text: error.message }] }
      }
    })
  }
  if(store.update)registerAppTool(server,'plugin_update',{
    description:'从 GitBrain Team 检查版本，用户在首页确认后更新本机插件',
    inputSchema:{token:z.uuid(),action:z.enum(['check','install']),ticket:z.uuid().optional()},
    _meta:{ui:{visibility:['app']}},
    annotations:{readOnlyHint:false,destructiveHint:true,openWorldHint:true}
  },async args=>{
    try{
      const home=store.run('get_home',{token:args.token})
      if(home.pending||home.board)throw Error('请先返回空闲的首页。')
      const update=await store.update(args)
      return {content:[{type:'text',text:'版本信息已返回首页'}],_meta:{update}}
    }catch(e){return {isError:true,content:[{type:'text',text:e.message}]}}
  })
  if(store.legacy)registerAppTool(server,'legacy_documents',{
    description:'在本机选择、导入或打开旧版文稿',
    inputSchema:{token:z.uuid(),action:z.enum(['list','import','open']),id:z.uuid().optional()},
    _meta:{ui:{visibility:['app']}},
    annotations:{destructiveHint:false,openWorldHint:false}
  },async args=>{
    try{return {content:[{type:'text',text:'本地文稿操作完成'}],_meta:{library:await store.legacy(args)}}}
    catch(e){return {isError:true,content:[{type:'text',text:e.message}]}}
  })
  return server
}

export function widgetHtml(packages) {
  const dir = import.meta.dirname
  if (pluginVersion) return readFileSync(join(dir,'workspace.html'),'utf8')
  // The standalone installation has no access to the monorepo's editor sources.
  if (!existsSync(join(dir,'../../web/src/features/document/editor.ts'))) {
    return readFileSync(join(dir,'dist/workspace-v23.html'),'utf8')
  }
  const {buildSync}=createRequire(import.meta.url)('esbuild')
  const result = buildSync({
    metafile:!!packages,
    entryPoints:[join(dir,'widget.js')], outdir:join(dir,'dist'), bundle:true, write:false,
    jsx:"automatic",minify:true, loader:{'.woff2':'dataurl'}, external:['*.woff','*.ttf'],
    define:{'process.env.NODE_ENV':'"production"'}
  })
  if(packages)packages.push(...Object.keys(result.metafile.inputs))
  const files=result.outputFiles
  const script = files.find(f=>f.path.endsWith('.js')).text
  const css = files.find(f=>f.path.endsWith('.css')).text.replace(/,url\([^)]+\.(?:woff|ttf)["']?\) format\([^)]+\)/g,'')
  return readFileSync(join(dir,'widget.html'), 'utf8')
    // Scope the web reading surface to the widget, leaving Home and its handoff untouched.
    .replace('/*canvas*/', () => readFileSync(join(dir,'../../web/src/canvas.css'),'utf8').replaceAll('body:has(.board)',':scope'))
    .replace('/*inline*/', () => readFileSync(join(dir,'../../web/src/features/convergence/converge.css'),'utf8')+'\n'+readFileSync(join(dir,'inline-canvas.css'),'utf8'))
    .replace('/*styles*/', () => css)
    .replace('/*bundle*/', () => script.replaceAll('</script', '<\\/script'))
}

export function listen(port = 8787, file, trialPath) {
  if (trialPath !== undefined && (file !== ':memory:' || !/^\/[a-f0-9]{48}\/mcp$/.test(trialPath))) {
    throw Error('临时联调必须使用独立内存库和随机路径')
  }
  const dir = import.meta.dirname
  if (!file) {
    mkdirSync(join(dir, 'data'), { recursive: true })
    file = join(dir, 'data/local.sqlite')
  }
  const store = createStore(file, process.env.GITBRAIN_USER || 'local', process.env.GITBRAIN_PROJECT || 'demo')
  const html = widgetHtml()
  async function mcp(req,res) {
    res.setHeader('Cache-Control','no-store')
    if (req.method !== 'POST') return res.writeHead(405, { Allow:'POST' }).end()
    // Keep diagnostics opt-in and limited to operation names, never input or routing data.
    const trace = trialPath && process.env.GITBRAIN_TRIAL_TRACE === '1'
      ? event=>console.error(new Date().toISOString(),'trial',event)
      : undefined
    const server = createMcp(store,html,trace,true)
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
    res.on('close', () => server.close())
    try {
      await server.connect(transport)
      await transport.handleRequest(req,res)
    } catch {
      if (!res.headersSent) res.writeHead(500)
      res.end()
    }
  }
  if (trialPath) {
    let remaining = 150
    const trial = createServer({requestTimeout:15000}, (req,res) => {
      if (process.env.GITBRAIN_TRIAL_TRACE === '1') {
        const route = req.url === trialPath ? 'mcp' : 'other'
        res.once('finish', () => console.error(new Date().toISOString(), route, req.method, res.statusCode))
      }
      if (req.url !== trialPath) return res.writeHead(404).end()
      if (req.headers.origin && req.headers.origin !== 'https://chatgpt.com') return res.writeHead(403).end()
      if (--remaining < 0) return res.writeHead(429).end()
      if (Number(req.headers['content-length']) > 131072) return res.writeHead(413).end()
      return mcp(req,res)
    })
    trial.on('close', store.close)
    return trial.listen(port,'127.0.0.1')
  }
  const demo = readFileSync(join(dir,'demo.html'), 'utf8')
  const http = createServer((req,res) => {
    const host = '127.0.0.1:' + http.address().port
    if (req.headers.host !== host || (req.headers.origin && req.headers.origin !== 'http://' + host)) {
      return res.writeHead(403).end()
    }
    if (req.url === '/' && req.method === 'GET') {
      return res.writeHead(200, { 'Cache-Control':'no-store', 'Content-Type':'text/html; charset=utf-8', 'X-Frame-Options':'DENY' }).end(demo)
    }
    if (req.url !== '/mcp') return res.writeHead(404).end()
    return mcp(req,res)
  })
  http.on('close', store.close)
  return http.listen(port, '127.0.0.1')
}
if (import.meta.main) {
  const http = listen(Number(process.env.PORT || 8787))
  http.on('listening', () => console.log('http://127.0.0.1:' + http.address().port))
}
