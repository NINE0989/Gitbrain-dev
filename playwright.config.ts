import { defineConfig } from '@playwright/test'

export default defineConfig({
  testMatch: 'tests/*.spec.ts',
  use: {
    channel: process.env.GITBRAIN_BROWSER || 'msedge',
    baseURL: 'http://127.0.0.1:4189'
  },
  webServer: {
    command: 'npm run preview -w @gitbrain/web -- --host 127.0.0.1 --port 4189 --strictPort --bypass-lock',
    url: 'http://127.0.0.1:4189',
    reuseExistingServer: false
  }
})
