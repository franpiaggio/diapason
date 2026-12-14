import { createServer } from 'node:http'
import { readFile, realpath } from 'node:fs/promises'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const base = await realpath(fileURLToPath(new URL('../public/', import.meta.url)))
const mime = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.css', 'text/css; charset=utf-8'],
  ['.js', 'text/javascript; charset=utf-8'], ['.woff2', 'font/woff2'],
  ['.mp3', 'audio/mpeg'], ['.txt', 'text/plain; charset=utf-8']
])

export async function serve(req, res) {
  const fail = code => {
    res.writeHead(code)
    res.end()
  }
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.setHeader('Allow', 'GET, HEAD')
    return fail(405)
  }
  try {
    const path = decodeURIComponent(new URL(req.url, 'http://localhost/').pathname)
    if (path.includes('\0') || path.split('/').some(part => part.startsWith('.'))) return fail(400)
    const file = await realpath(resolve(base, path === '/' ? 'index.html' : '.' + path))
    const type = mime.get(extname(file))
    if (!type || !file.startsWith(base + sep)) return fail(404)
    const bytes = await readFile(file)
    res.writeHead(200, {
      'Content-Type': type, 'Content-Length': bytes.length,
      'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer'
    })
    res.end(req.method === 'HEAD' ? undefined : bytes)
  } catch (error) {
    fail(error instanceof URIError ? 400 : 404)
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 4173)
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Puerto inválido')
  const server = createServer(serve)
  server.on('error', error => {
    console.error('No se pudo abrir el puerto %d (%s).', port, error.code)
    if (error.code === 'EADDRINUSE') console.error('Probá con PORT=4174 npm run dev')
    process.exitCode = 1
  })
  server.listen(port, '127.0.0.1', () => {
    const url = 'http://localhost:' + port + '/'
    console.log('Diapasón · ' + url + ' · Ctrl+C para detener')
  })
}
