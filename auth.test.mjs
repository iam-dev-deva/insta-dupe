import {createServer} from 'vite'
import {mkdtempSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
process.env.LUMA_DIRECTORY=mkdtempSync(join(tmpdir(),'luma-test-'))
const server=await createServer({server:{host:'127.0.0.1',port:5198}})
await server.listen()
try{
  let cookie=''
  const email='test@example.org'
  async function request(route,status=200,password='example-password'){
    const response=await fetch(server.resolvedUrls.local[0]+'api/'+route,{
      method:'POST',headers:{cookie,'Content-Type':'application/json'},
      body:JSON.stringify({email,password})})
    const data=await response.json()
    assert.equal(response.status,status,JSON.stringify(data))
    cookie=response.headers.get('set-cookie')?.split(';')[0]??cookie
    return data
  }
  await request('register')
  assert.equal((await request('me')).email,email)
  await request('admin',403)
  await request('logout')
  assert.equal(await request('me'),null)
  await request('login',401,'incorrect-password')
  execFileSync(process.execPath,['auth.mjs','promote',email])
  await request('login')
  const report=await request('admin')
  assert.deepEqual(report.users,[{email,admin:1}])
  assert.deepEqual(report.events.map(e=>e.status),['Signed in','Failed','Registered'])
  console.log('Account tests passed')
}finally{await server.close()}
