import { createHash, randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { dirname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { once } from 'node:events'
import { exampleServer } from './example.mjs'

const host = '127.0.0.1'
const live = process.argv.includes('--live')
const webPort = live ? 54882 : 54880
const modelPort = 54881
const profile = live ? 'gb-live' : 'gb-trial'
const plugin = 'dsh-gitbrain'
const version = '0.3.3'
const archive = plugin + '-' + version + '.tgz'
const key = randomUUID()
const mock = live ? null : exampleServer(key)
let child

function stop() {
  if (child?.exitCode === null && !child.killed) child.kill()
  mock?.close()
  mock?.closeAllConnections()
  process.stdin.pause()
}

async function bind(server, port) {
  try {
    server.listen(port, host)
    await once(server, 'listening')
  } catch {
    throw Error('本机端口 ' + port + ' 不可用。请检查是否已启动试用，原有进程未改动。')
  }
}

function locateDSH() {
  const roots = process.env.GITBRAIN_DSH_DIR ? [process.env.GITBRAIN_DSH_DIR] : [
    'D:\\DSH', join(process.env.LOCALAPPDATA, 'Programs', 'DeepSeek Harness'),
    join(process.env.ProgramFiles, 'DeepSeek Harness')
  ]
  for (const dir of roots) {
    const exe = resolve(dir, 'DeepSeek Harness.exe')
    const asar = resolve(dir, 'resources', 'app.asar')
    if (existsSync(exe) && existsSync(asar)) {
      const bundled=existsSync(join(dir,'resources','runtime','primary-runtime','dependencies','pnpm','bin','pnpm.mjs'))
      const pkg=bundled?['dsh-desktop-host','lib','cli.js']:['dsh','lib','bin.js']
      return { exe, bin: join(asar, 'dsh', 'node_modules', '@deepseek-ai', ...pkg) }
    }
  }
  throw Error('未找到 DeepSeek Harness。请按 README 设置 GITBRAIN_DSH_DIR，指向兼容的 dsh 安装目录。')
}

function launch(browserDir, url) {
  const edge = [process.env['ProgramFiles(x86)'], process.env.ProgramFiles, process.env.LOCALAPPDATA]
    .filter(Boolean).map(root => join(root, 'Microsoft', 'Edge', 'Application', 'msedge.exe')).find(p => existsSync(p))
  const show = () => console.log('请在本机浏览器打开临时登录地址，请勿分享。\n' + url)
  if (!edge || process.argv.includes('--no-open')) return show()
  const browser = spawn(edge, ['--no-first-run', '--user-data-dir=' + browserDir, url],
    { detached: true, stdio: 'ignore' })
  browser.once('error', show)
  browser.unref()
}

// Trial ZIPs have no dependencies. Preflight official stable / RC builds only.
// The manager also checks the packaged engines.dsh range on installation.
export function supportsTrial(runtime) {
  const match = /^0\.([34])\.(0|[1-9]\d*)(?:-rc\.(0|[1-9]\d*))?(?:\+[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*)?$/.exec(runtime)
  if (!match) return false
  const [, minor, patch, rc] = match
  return patch !== '0' || rc === undefined || Number(rc) >= (minor === '3' ? 4 : 1)
}

async function main() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA || Number(process.versions.node.split('.')[0]) < 24)
    throw Error('请在 Windows 使用 Node.js 24 或更高版本。')
  const { exe, bin } = locateDSH()
  const source = [join(import.meta.dirname, archive), join(import.meta.dirname, '..', 'dist', archive)]
    .find(p => existsSync(p))
  if (!source) throw Error('缺少 ' + archive + '。请先解压完整试用包，或按源码说明构建插件。')
  const parent = join(realpathSync(process.env.LOCALAPPDATA), 'GitBrain')
  const root = join(parent, live ? 'live-v02' : 'trial-v02')
  const home = join(root, 'dsh')
  const cwd = join(root, 'workspace')
  const tmp = join(root, 'tmp')
  const browser = join(root, 'browser')
  const env = {
    SystemRoot: process.env.SystemRoot, ComSpec: process.env.ComSpec,
    PATH: dirname(process.execPath) + ';' + process.env.PATH, PATHEXT: process.env.PATHEXT,
    TEMP: tmp, TMP: tmp, USERPROFILE: root, HOME: root, APPDATA: join(root, 'roaming'),
    LOCALAPPDATA: join(root, 'local'), DSH_HOME: home, ELECTRON_RUN_AS_NODE: '1'
  }
  if (mock) {
    await bind(mock, modelPort)
    Object.assign(env,{GITBRAIN_TRIAL: '1', DEEPSEEK_BASE_URL: 'http://' + host + ':' + modelPort + '/v1', DEEPSEEK_API_KEY: key})
  }
  const check = createServer()
  await bind(check, webPort)
  await new Promise(done => check.close(done))
  for (const dir of [parent, root, home, join(home, 'profiles'), cwd, tmp, browser, env.LOCALAPPDATA, env.APPDATA]) {
    mkdirSync(dir, { recursive: true })
    if (realpathSync(dir).toLowerCase() !== dir.toLowerCase()) throw Error('试用目录包含重定向，请检查 ' + dir)
  }

  function run(args, web = false) {
    const preload = web ? ['--import', pathToFileURL(join(import.meta.dirname, 'lifetime.mjs')).href] : []
    const proc = spawn(exe, [...preload, bin, ...args], { cwd, env, windowsHide: true,
      stdio: web ? ['ignore', 'pipe', 'pipe', 'ipc'] : ['ignore', 'pipe', 'pipe'] })
    child = proc
    return new Promise((resolve, reject) => {
      let output = ''
      let ready = false
      const timer = setTimeout(() => {
        proc.kill()
        reject(Error('dsh 启动超时，请检查版本、端口及插件安装状态。'))
      }, 90000)
      proc.stderr.resume()
      proc.stdout.setEncoding('utf8').on('data', part => {
        if (ready) return
        output = (output + part).slice(-16384)
        if (!web) return
        const found = output.match(/http:\/\/127\.0\.0\.1:\d+\/\?token=\S+(?=\s)/)
        if (!found || new URL(found[0]).port !== String(webPort)) return
        clearTimeout(timer)
        ready = true
        if(live) {
          console.log('已就绪 · 使用独立 dsh 配置，请在 dsh 中设置模型或登录。生成可能计费。')
          console.log('点击左侧 GitBrain 即可使用。空白写作和手动编辑无需模型。')
        } else {
          console.log('\n已就绪 · 在 GitBrain 写下「校园夜间巴士要不要按需停靠？」')
          console.log('试着划选一句，分别问「司机怎么做」和「有什么风险」。')
          console.log('仅提供预设示例。请勿登录、粘贴隐私资料或修改模型。')
        }
        console.log('保存后关闭标签页，回到本窗口按 Enter 结束。\n')
        launch(browser, found[0])
        process.stdin.once('data', stop)
        process.stdin.once('end', stop)
      })
      proc.on('error', error => { clearTimeout(timer); reject(error) })
      proc.once('close', code => {
        clearTimeout(timer)
        child = undefined
        if ((web && ready && proc.killed) || (!web && code === 0)) resolve(output.trim())
        else reject(Error('dsh ' + (web ? '服务意外退出' : args[0] + ' 失败') + '，退出码 ' + code +
          '。请检查安装和隔离目录。'))
      })
    })
  }

  console.log('\nGitBrain × dsh   /   '+(live?'独立工作区 · 真实模型':'本地示例')+'\n' + root)
  const runtime = await run(['--version'])
  if (!supportsTrial(runtime))
    throw Error('当前 dsh '+runtime+' 与试用包不匹配。请使用 0.3 系列（从 0.3.0-rc.4 起）或 0.4 系列（从 0.4.0-rc.1 起）的正式版或候选版。')
  const manifest = join(home, 'profiles', profile, 'package.json')
  if (!existsSync(dirname(manifest))) {
    console.log('正在初始化独立配置…')
    await run(['--profile', profile, '--from-default-profile', 'web', '--dump-config'])
  }
  // A signed-out Web profile may have no initial project. Give this private
  // trial a selectable folder without importing any personal workspaces.
  const store = join(home,'storages')
  const state = join(store,'workspace.json')
  if (!existsSync(state)) {
    mkdirSync(store,{recursive:true})
    if (realpathSync(store).toLowerCase() !== store.toLowerCase()) throw Error('工作区配置目录存在重定向，已停止。')
    const id=randomUUID(), now=new Date().toISOString()
    writeFileSync(state,JSON.stringify({
      unit:{name:'workspace',version:2},
      global:{initialized:true,workspaceIds:[id],defaultWorkspaceId:id,pinnedSessionIds:[],archivedSessionIds:[]},
      tables:{workspaces:{[id]:{title:live?'GitBrain 工作区':'示例工作区',path:cwd,sessionIds:[],createdAt:now,updatedAt:now}}}
    }),{flag:'wx'})
  }
  if (!existsSync(manifest) || realpathSync(manifest).toLowerCase() !== manifest.toLowerCase())
    throw Error('试用配置不完整或包含重定向。请检查 ' + dirname(manifest))
  const data = readFileSync(source)
  const hash = createHash('sha256').update(data).digest('hex')
  const pack = join(root, plugin + '-' + hash + '.tgz')
  if (!existsSync(pack)) writeFileSync(pack, data, { flag: 'wx' })
  if (!readFileSync(pack).equals(data)) throw Error('试用包副本损坏，未覆盖。请检查 ' + pack)
  const installed = () => {
    const pkg = JSON.parse(readFileSync(manifest, 'utf8'))
    const spec = pkg.dependencies?.[plugin]
    return spec?.endsWith(plugin + '-' + hash + '.tgz') &&
      pkg.dsh?.profile?.bundles?.includes(plugin) &&
      existsSync(join(dirname(manifest), 'node_modules', plugin, 'package.json'))
  }
  if (!installed()) {
    console.log('正在从本地安装 GitBrain ' + version + '…')
    await run(['plugin', '--profile', profile, 'add', '--offline', '--ignore-scripts', pack])
    if (!installed()) throw Error('未能确认插件在试用配置中启用。')
  }
  console.log('正在启动 dsh…')
  await run(['--profile', profile, '--no-open', '--host', host, '--port', String(webPort)], true)
  console.log('本次运行已结束。再次打开可继续。')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const signal of ['SIGHUP', 'SIGINT', 'SIGTERM']) process.once(signal, stop)
  process.once('exit', stop)
  try { await main() }
  catch (error) { console.error(error.message); process.exitCode = 1 }
  finally { stop() }
}
