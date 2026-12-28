import { randomBytes } from 'node:crypto'
import { listen } from './index.mjs'

// One ephemeral server per attempt. The URL grants access to the test tools.
const path = '/' + randomBytes(24).toString('hex') + '/mcp'
const server = listen(0, ':memory:', path)
server.on('listening', () => {
  console.log('http://127.0.0.1:' + server.address().port + path)
})
setTimeout(() => {
  server.close()
  server.closeAllConnections()
}, 15 * 60 * 1000).unref()
