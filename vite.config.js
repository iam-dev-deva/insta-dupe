import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'
import { setup } from './auth.mjs'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  process.env.TURSO_DATABASE_URL ??= env.TURSO_DATABASE_URL
  process.env.TURSO_AUTH_TOKEN ??= env.TURSO_AUTH_TOKEN
  return {
    devtools:false,
    plugins:[react(), {name:'instagram-api',configureServer:setup,configurePreviewServer:setup}]
  }
})
