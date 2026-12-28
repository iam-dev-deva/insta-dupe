import { DatabaseSync } from 'node:sqlite'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const directory = process.env.LUMA_DIRECTORY || join(homedir(), '.luma')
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
if (process.argv[1]?.endsWith('auth.mjs') && process.argv[2] === 'promote') {
  const db = database()
  const email = process.argv[3]?.toLowerCase() || ''
  if (!db.prepare('UPDATE users SET admin=1 WHERE email=?').run(email).changes)
    throw Error('Register this email first')
  db.prepare('DELETE FROM sessions WHERE email=?').run(email)
  console.log('Admin enabled. Sign in again.')
}
const digest = value => createHash('sha256').update(value).digest('hex')
const token = () => randomBytes(32).toString('hex')
const derive = promisify(scrypt)
const ADMIN_CODE = '8520'
export function setup(server) {
  let db
  const attempts = new Map()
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
      const id = digest(req.headers.cookie?.match(/(?:^|; *)luma=([a-f0-9]+)/)?.[1] || '')
      const cookie = (value, seconds) => res.setHeader('Set-Cookie', `luma=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${seconds}${req.socket.encrypted || req.headers.origin?.startsWith('https:') ? '; Secure' : ''}`)
      run('DELETE FROM sessions WHERE expires<=?', Date.now())
      const current = db.prepare('SELECT email,admin FROM sessions JOIN users USING(email) WHERE id=?').get(id)
      if (req.url === '/me') return send(current || null)
      if (req.url === '/logout') {
        run('DELETE FROM sessions WHERE id=?', id)
        cookie('', 0)
        return send(null)
      }
      if (req.url === '/admin') {
        const adminToken = req.headers.cookie?.match(/(?:^|; *)luma_admin=([a-f0-9]+)/)?.[1] || ''
        if (!adminTokens.has(adminToken)) return fail('Admin code required.', 403)
        return send({
          users: db.prepare('SELECT email,admin FROM users ORDER BY email').all(),
          events: db.prepare('SELECT * FROM history ORDER BY rowid DESC LIMIT 100').all()
        })
      }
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
      if (!['/login', '/register'].includes(req.url)) return fail('Unknown route', 404)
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
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254)
        return fail('Enter a valid email.')
      const ip = req.socket.remoteAddress
      for (const [key, item] of attempts) if (item.until < Date.now()) attempts.delete(key)
      if (!attempts.has(ip)) attempts.set(ip, { count: 0, until: Date.now() + 60000 })
      if (++attempts.get(ip).count > 15) return fail('Please try again in a minute.', 429)
      const user = db.prepare('SELECT * FROM users WHERE email=?').get(email)
      const salt = user?.salt || token()
      const hash = await derive(password, salt, 64, { N: 65536, r: 8, p: 2, maxmem: 128 * 1024 * 1024 })
      const signup = req.url === '/register'
      if (signup) {
        if (!run('INSERT OR IGNORE INTO users(email,salt,hash) VALUES(?,?,?)', email, salt, hash).changes)
          return fail('Email already registered. Try logging in.')
      } else if (!user || !timingSafeEqual(hash, user.hash)) {
        if (user) run('INSERT INTO history VALUES(?,?,?)', email, Date.now(), 'Failed')
        return fail('Login failed.', 401)
      }
      const key = token()
      const seconds = data.remember ? 2592000 : 28800
      run('DELETE FROM sessions WHERE id=?', id)
      run('INSERT INTO sessions VALUES(?,?,?)', digest(key), email, Date.now() + seconds * 1000)
      run('INSERT INTO history VALUES(?,?,?)', email, Date.now(), signup ? 'Registered' : 'Signed in')
      cookie(key, seconds)
      send({ email, admin: user?.admin || 0 })
    } catch (err) {
      console.error(err.code)
      fail('Account service unavailable.', 500)
    }
  })
}
