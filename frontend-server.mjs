import 'dotenv/config'
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'

const backendUrl = process.env.BACKEND_URL?.trim()
console.log('Backend URL:', backendUrl)

if (!backendUrl) {
  throw new Error('BACKEND_URL is required')
}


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
  for (const name of ['content-type', 'cookie', 'authorization', 'accept']) {
    if (req.headers[name]) headers[name] = req.headers[name]
  }

  const base = new URL(backendUrl)
  const target = new URL(req.url || '/', 'http://localhost')
  const upstreamUrl = new URL(
    `${base.pathname.replace(/\/+$/, '')}${target.pathname}${target.search}`,
    base.origin
  )

  const response = await fetch(upstreamUrl, {
    method: req.method,
    headers,
    body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
  })

  const outHeaders = {}
  response.headers.forEach((value, key) => {
    const lower = key.toLowerCase()
    if (['content-encoding', 'transfer-encoding', 'content-length', 'set-cookie'].includes(lower)) return
    outHeaders[key] = value
  })

  const setCookies = response.headers.getSetCookie?.() || []
  if (setCookies.length) outHeaders['set-cookie'] = setCookies

  const data = Buffer.from(await response.arrayBuffer())
  outHeaders['content-length'] = String(data.length)
  res.writeHead(response.status, outHeaders)
  res.end(data)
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
