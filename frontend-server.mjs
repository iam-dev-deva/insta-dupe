import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const backendUrl = process.env.BACKEND_URL
if (!backendUrl) throw new Error('BACKEND_URL is required')

const contentTypes = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
}

async function proxyApi(req, res) {
  const chunks = []
  for await (const chunk of req) chunks.push(chunk)
  const headers = {}
  if (req.headers['content-type']) headers['content-type'] = req.headers['content-type']
  if (req.headers['content-length']) headers['content-length'] = req.headers['content-length']

  const response = await fetch(new URL(req.url, backendUrl), {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
  })
  res.writeHead(response.status, Object.fromEntries(response.headers))
  res.end(Buffer.from(await response.arrayBuffer()))
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.url?.startsWith('/api/')) {
      await proxyApi(req, res)
      return
    }

    const pathname = new URL(req.url || '/', 'http://localhost').pathname
    let filePath = join(process.cwd(), 'dist', normalize(pathname).replace(/^[/\\]+/, ''))
    try {
      await readFile(filePath)
    } catch {
      filePath = join(process.cwd(), 'dist', 'index.html')
    }
    const body = await readFile(filePath)
    res.writeHead(200, { 'Content-Type': contentTypes[extname(filePath)] || 'application/octet-stream' })
    res.end(body)
  } catch (error) {
    console.error(error)
    res.writeHead(502, { 'Content-Type': 'text/plain' })
    res.end('Bad gateway')
  }
})

const port = Number(process.env.PORT || 3000)
server.listen(port, '0.0.0.0', () => {
  console.log(`Frontend listening on port ${port}`)
})
