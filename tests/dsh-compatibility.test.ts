import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'

const launcher = '../apps/dsh/trial/start.mjs'
const {supportsTrial} = await import(launcher)
const manifest = JSON.parse(readFileSync(new URL('../apps/dsh/plugin/package.json',import.meta.url),'utf8'))

test('DSH release window starts on supported RCs and stops before any 0.5 prerelease',()=>{
  // The host's semver resolver includes prereleases. A plain <0.5.0 would admit 0.5.0-rc.1.
  assert.equal(manifest.engines.dsh,'>=0.3.0-rc.4 <0.4.0-0 || >=0.4.0-rc.1 <0.5.0-0')
  for(const v of ['0.3.0-rc.4','0.3.0-rc.5','0.3.0-rc.10','0.3.0','0.3.1',
    '0.4.0-rc.1','0.4.0-rc.2','0.4.0','0.4.1-rc.1','0.4.12+win.1']){
    assert.equal(supportsTrial(v),true,v)
  }
  for(const v of ['0.2.9','0.3.0-rc.3','0.4.0-rc.0','0.4.0-beta.2','0.5.0-0',
    '0.5.0-rc.1','0.5.0','1.0.0','0.4.0-rc.01','0.4.0abc','']){
    assert.equal(supportsTrial(v),false,v)
  }
})

test('trial launcher requests the same package version as the plugin',()=>{
  const source=readFileSync(new URL(launcher,import.meta.url),'utf8')
  assert.ok(source.includes("const version = '"+manifest.version+"'"))
})
