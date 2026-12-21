import { defineConfig } from '@playwright/test'

// The shared Playwright config owns port 4189. The homepage verification runs
// on its own preview port so it can proceed while another worktree (for example
// the DSH plugin preview) is using 4189. Override with GITBRAIN_HOME_PORT.
const port = Number(process.env.GITBRAIN_HOME_PORT || 4192)

export default defineConfig({
  testDir: '../tests',
  use: {
    channel: process.env.GITBRAIN_BROWSER || 'msedge',
    baseURL: `http://127.0.0.1:${port}`
  },
  webServer: {
    command: `npm run preview -w @gitbrain/web -- --host 127.0.0.1 --port ${port} --strictPort --bypass-lock`,
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: false
  }
})
