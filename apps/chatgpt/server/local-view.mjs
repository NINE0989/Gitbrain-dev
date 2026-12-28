import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { createStore } from './workspace.mjs'
import { widgetHtml } from './index.mjs'

// An explicit, single-document preview. Never serve the MCP endpoint or the board key.
export function preview(file, project, title, port = 0) {
  const db = new DatabaseSync(file, {readOnly:true})
  let row
  try {
    row = db.prepare("SELECT data FROM boards WHERE scope=? AND json_extract(data,'$.title')=? ORDER BY rowid DESC LIMIT 1")
      .get(JSON.stringify(['local',project]),title)
  } finally { db.close() }
  if (!row) throw Error('未找到指定标题的本地文稿')
  const {workspace,key} = JSON.parse(row.data)
  const html = widgetHtml().replace('<html lang="zh">','<html lang="zh" data-local><title>GitBrain · 本地画布</title>')
  const store = createStore(file,'local',project)
  const server = createServer(async (req,res) => {
    const host = '127.0.0.1:' + server.address().port
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Content-Security-Policy',"default-src 'none'; connect-src 'self'; font-src data:; img-src blob: data:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
    res.setHeader('Content-Type','text/plain; charset=utf-8')
    if (req.headers.host !== host) return res.writeHead(403).end()
    if (req.method === 'GET' && req.url === '/') {
      return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(html)
    }
    if (req.url !== '/document' || req.method !== 'POST' || req.headers.origin !== 'http://' + host ||
        req.headers['content-type'] !== 'application/json') return res.writeHead(403).end()
    try {
      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 512000) return res.writeHead(413).end()
      }
      const {name,args} = JSON.parse(body)
      if (!['get_workspace','save_document','begin_branch','decide_proposal','fork_node','layout_node','reset_positions','archive_branch','record_decision','notebook'].includes(name)) return res.writeHead(403).end()
      const board = store.run(name,{...args,workspace,key})
      delete board.key
      res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify(board))
    } catch (error) {
      res.writeHead(400).end(error.name === 'Error' ? error.message : '文稿请求无效')
    }
  })
  server.on('close',store.close)
  return server.listen(port,'127.0.0.1')
}

if (import.meta.main) {
  const file = join(process.env.GITBRAIN_DATA_DIR || join(import.meta.dirname,'data'),'codex.sqlite')
  const server = preview(file, process.env.GITBRAIN_PROJECT || 'codex', process.argv[2])
  server.on('listening', () => console.log('http://127.0.0.1:' + server.address().port))
  setTimeout(() => server.close(), 60 * 60 * 1000).unref()
}
