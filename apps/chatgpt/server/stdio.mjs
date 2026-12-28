import { mkdirSync, appendFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import { createMcp, widgetHtml } from './index.mjs'
import { createStore } from './workspace.mjs'

import {legacyLibrary} from './marketplace/legacy.mjs'
import {updater} from './marketplace/update.mjs'

// STDOUT is reserved for MCP. This adapter never starts an HTTP listener.
const dir = process.env.GITBRAIN_DATA_DIR || join(import.meta.dirname, 'data')
mkdirSync(dir, {recursive:true})
const store = createStore(join(dir,'codex.sqlite'), 'local', process.env.GITBRAIN_PROJECT || 'codex')
if(import.meta.gitbrainVersion){
  store.legacy=legacyLibrary(join(dir,'codex.sqlite'))
  store.update=updater(import.meta.gitbrainVersion)
}
// Opt-in diagnostics never record the manuscript, arguments, identifiers or key.
function trace(event) {
  try {
    if (existsSync(join(dir,'trace.enabled'))) {
      appendFileSync(join(dir,'ui.log'), new Date().toISOString() + ' ' + event + '\n')
    }
  } catch { /* diagnostics must not affect tool results */ }
}
const server = createMcp(store, widgetHtml(), trace)
server.server.oninitialized = () => {
  const ui = server.server.getClientCapabilities()?.extensions?.['io.modelcontextprotocol/ui']
  trace('initialize ui=' + Boolean(ui))
}
process.once('exit', () => store.close())
await server.connect(new StdioServerTransport())
