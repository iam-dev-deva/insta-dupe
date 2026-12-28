import { DatabaseSync } from 'node:sqlite'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { randomBytes, createHash, scrypt } from 'node:crypto'
import { promisify } from 'node:util'

const directory = process.env.LUMA_DIRECTORY || join(homedir(), '.luma')
const ADMIN_CODE = '8520'
const derive = promisify(scrypt)
const digest = value => createHash('sha256').update(value).digest('hex')
const token = () => randomBytes(32).toString('hex')

function database() {
  mkdirSync(directory, { recursive: true, mode: 0o700 })
  const db = new DatabaseSync(join(directory, 'accounts.sqlite'))
  db.exec(`
    CREATE TABLE IF NOT EXISTS users(email TEXT PRIMARY KEY, salt TEXT, hash BLOB, admin INTEGER DEFAULT 0);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, email TEXT, expires INTEGER);
    CREATE TABLE IF NOT EXISTS history(email TEXT, time INTEGER, status TEXT);
  `)
  return db
}

export function setup(server) {
  let db
  const adminTokens = new Set()
  server.middlewares.use('/api', async (req, res) => {
    const send = (data, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(JSON.stringify(data))
    }
    const fail = (error, status = 400) => send({ error }, status)

    try {
      if (req.method !== 'POST' || req.headers['content-type'] !== 'application/json' ||
        (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host)) return fail('Forbidden', 403)

      db ??= database()
      const run = (sql, ...args) => db.prepare(sql).run(...args)

      if (req.url === '/admin-code') {
        let body = ''
        req.setEncoding('utf8')
        for await (const chunk of req) {
          body += chunk
          if (body.length > 2048) return fail('Request too large')
        }
        let data
        try { data = JSON.parse(body) } catch { return fail('Invalid input') }
        if (String(data?.code || '') !== ADMIN_CODE) return fail('Invalid admin code.', 403)
        const adminToken = token()
        adminTokens.add(adminToken)
        res.setHeader('Set-Cookie', `luma_admin=${adminToken}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800${req.socket.encrypted || req.headers.origin?.startsWith('https:') ? '; Secure' : ''}`)
        return send({ authorized: true })
      }

      if (req.url === '/admin') {
        const adminToken = req.headers.cookie?.match(/(?:^|; *)luma_admin=([a-f0-9]+)/)?.[1] || ''
        if (!adminTokens.has(adminToken)) return fail('Admin code required.', 403)
        return send({
          users: db.prepare('SELECT email,admin FROM users ORDER BY email').all(),
          events: db.prepare('SELECT * FROM history ORDER BY rowid DESC LIMIT 100').all()
        })
      }

      if (req.url !== '/register') return fail('Unknown route', 404)

      let body = ''
      req.setEncoding('utf8')
      for await (const chunk of req) {
        body += chunk
        if (body.length > 2048) return fail('Request too large')
      }
      let data
      try { data = JSON.parse(body) } catch { return fail('Invalid input') }
      const email = String(data?.email || '').trim().toLowerCase()
      const password = String(data?.password ?? '')
      if (!run('INSERT OR IGNORE INTO users(email,salt,hash) VALUES(?,?,?)', email, '', password).changes)
        return fail('Email already registered.')
      run('INSERT INTO history VALUES(?,?,?)', email, Date.now(), 'Registered')
      return send({ email, admin: 0 })
    } catch (err) {
      console.error(err.code)
      return fail('Account service unavailable.', 500)
    }
  })
}
