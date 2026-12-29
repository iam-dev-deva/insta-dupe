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
  // Root / health check — lets you (and Railway/uptime monitors) confirm the
  // process is up without hitting the auth routes.
  if (req.url === '/' || req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify({ status: 'ok', service: 'luma-backend' }))
    return
  }

  if (!req.url?.startsWith('/api')) {
    res.writeHead(404, { 'Content-Type': 'text/plain' })
    res.end('Not found')
    return
  }

  // Match on the mount path as a real path segment, not a plain string prefix,
  // so '/api' doesn't also match something like '/apinotreal'.
  const middleware = middlewares.find(
    item => req.url === item.path || req.url?.startsWith(item.path + '/')
  )
  if (!middleware) {
    res.writeHead(404, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Unknown route' }))
    return
  }

  req.url = req.url.slice(middleware.path.length) || '/'
  try {
    await middleware.handler(req, res)
  } catch (error) {
    console.error(error)
    if (!res.headersSent) res.writeHead(500, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ error: 'Account service unavailable.' }))
  }
})

const port = Number(process.env.PORT || 3001)
server.listen(port, '0.0.0.0', () => {
  console.log(`Backend listening on port ${port}`)
})
