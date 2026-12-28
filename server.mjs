import http from 'node:http'
import { readFileSync, existsSync } from 'node:fs'

function loadLocalEnv() {
  const envFile = new URL('./.env.local', import.meta.url)
  if (!existsSync(envFile)) return
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const match = line.match(/^([^=]+)=(.*)$/)
    if (match && process.env[match[1]] === undefined) process.env[match[1]] = match[2]
  }
}

loadLocalEnv()
const { setup } = await import('./auth.mjs')

const middlewares = []
setup({
  middlewares: {
    use(path, handler) {
      middlewares.push({ path, handler })
    },
  },
})

const server = http.createServer(async (req, res) => {
  if (!req.url?.startsWith('/api')) {
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('Not found')
    return
  }

  const middleware = middlewares.find(item => req.url?.startsWith(item.path))
  if (!middleware) {
    res.writeHead(404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Unknown route' }))
    return
  }

  req.url = req.url.slice('/api'.length) || '/'
  try {
    await middleware.handler(req, res)
  } catch (error) {
    console.error(error)
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Account service unavailable.' }))
  }
})

const port = Number(process.env.PORT || 3000)
server.listen(port, '0.0.0.0', () => {
  console.log(`Backend listening on port ${port}`)
})
