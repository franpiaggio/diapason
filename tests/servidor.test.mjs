import assert from 'node:assert/strict'
import { test } from 'node:test'
import { serve } from '../scripts/servidor.mjs'

async function request(url, method='GET') {
  const response = {
    headers: {},
    setHeader(name, value) { this.headers[name] = value },
    writeHead(status, headers) { this.status = status; Object.assign(this.headers, headers) },
    end(body) { this.body = body }
  }
  await serve({url,method}, response)
  return response
}

test('La raíz acepta parámetros de ejercicio y sirve los recursos con su tipo de contenido', async () => {
  for(const [url,type] of [
    ['/?modo=arp&tipo=maj7&paso=14','text/html'], ['/src/app.js','text/javascript'],
    ['/src/mano/postura.js','text/javascript'], ['/assets/estilo.css','text/css'],
    ['/assets/nylon/40.mp3','audio/mpeg'], ['/assets/inter.woff2','font/woff2']
  ]) {
    const res = await request(url)
    assert.equal(res.status,200)
    assert.equal(res.headers['Content-Type'].split(';')[0],type)
    assert.equal(res.body.length, res.headers['Content-Length'])
    const head = await request(url, 'HEAD')
    assert.equal(head.status,200)
    assert.equal(head.body, undefined)
  }
})

test('El servidor sólo permite lecturas de archivos públicos', async () => {
  for(const path of ['/package.json','/scripts/compilar.mjs','/.git/config','/%2e%2e%2f.git/config','/src/','/%ff']) {
    assert.ok([400,404].includes((await request(path)).status))
  }
  assert.equal((await request('/', 'POST')).status,405)
})
