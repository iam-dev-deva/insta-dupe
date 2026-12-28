import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { setup } from './auth.mjs'

export default defineConfig({
  devtools:false,
  plugins:[react(), {name:'instagram-api',configureServer:setup,configurePreviewServer:setup}]
})
