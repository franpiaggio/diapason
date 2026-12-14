import assert from 'node:assert/strict'
import {readFileSync, realpathSync} from 'node:fs'
import {sep} from 'node:path'
import {test} from 'node:test'

const root = new URL('../public/', import.meta.url)
const index = new URL('index.html', root)
const html = readFileSync(index, 'utf8')

// Comprobar también el destino real para detectar enlaces a otro proyecto.
function local(ref, base) {
  const url = new URL(ref, base)
  assert.ok(url.href.startsWith(root.href), 'Referencia externa ' + ref)
  assert.ok(realpathSync(url).startsWith(realpathSync(root) + sep), 'Destino externo ' + ref)
  return url
}

test('Los módulos de la aplicación y la mano se resuelven dentro de public', () => {
  const visited = new Set()
  function visit(url) {
    if (visited.has(url.href)) return
    visited.add(url.href)
    const js = readFileSync(url, 'utf8')
    for (const [, ref] of js.matchAll(/^import\s+(?:.*?\s+from\s+)?['"]([^'"]+)['"]/gm)) {
      visit(local(ref, url))
    }
  }
  const script = html.match(/<script\b[^>]*src="([^"]+)"/)
  assert.ok(script)
  visit(local(script[1], index))
  for (const file of ['app.js', 'musica.js', 'partitura.js', 'audio.js', 'mano/postura.js', 'mano/malla.js']) {
    assert.ok(visited.has(new URL('src/' + file, root).href), file)
  }
})

test('La hoja de estilos y la tipografía se cargan desde el sitio local', () => {
  const css = html.match(/<link\b[^>]*rel="stylesheet"[^>]*href="([^"]+)"/)
  assert.ok(css)
  const sheet = local(css[1], index)
  const source = readFileSync(sheet, 'utf8')
  const assets = [...source.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)].map(m => local(m[1], sheet))
  const inter = assets.find(url => url.pathname.endsWith('/assets/inter.woff2'))
  assert.ok(inter)
  assert.equal(readFileSync(inter).toString('ascii', 0, 4), 'wOF2')
})

test('Las once muestras solicitadas por el motor de audio son MP3 locales', async t => {
  const requests = []
  t.mock.method(globalThis, 'fetch', async ref => {
    requests.push(ref)
    return {ok:false}
  })
  await import('../public/src/audio.js')
  const samples = requests.map(ref => local(ref, index))
  const expected = [40,44,48,52,56,60,64,68,72,76,79].map(n => 'assets/nylon/' + n + '.mp3')
  assert.deepEqual(samples.map(url => url.href.slice(root.href.length)).sort(), expected)
  for (const url of samples) {
    const bytes = readFileSync(url)
    assert.ok(bytes.length > 1024, url.pathname)
    assert.ok(bytes.toString('ascii', 0, 3) === 'ID3' || (bytes.readUInt16BE(0) & 0xffe0) === 0xffe0, url.pathname)
  }
})
