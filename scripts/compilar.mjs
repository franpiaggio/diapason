import { build } from 'esbuild'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url)
const source = new URL('public/', root)
const read = name => readFile(new URL(name, source), 'utf8')
async function dataURL(name, mime) {
  const bytes = await readFile(new URL(name, source))
  return 'data:' + mime + ';base64,' + bytes.toString('base64')
}

const folder = 'assets/nylon/'
const notes = (await readdir(new URL(folder, source))).filter(name => /^\d+\.mp3$/.test(name))
if (!notes.length) throw new Error('Faltan las muestras de guitarra')
const samples = Object.fromEntries(await Promise.all(notes.sort().map(async name => [
  name.slice(0, -4), await dataURL(folder + name, 'audio/mpeg')
])))

const { outputFiles } = await build({
  absWorkingDir: fileURLToPath(source),
  entryPoints: ['src/app.js'],
  bundle: true,
  charset: 'utf8',
  target: 'es2020',
  format: 'iife',
  legalComments: 'inline',
  define: { __NYLON__: JSON.stringify(samples) },
  write: false
})

const font = await dataURL('assets/inter.woff2', 'font/woff2')
const license = await read('assets/Inter-LICENSE.txt')
const css = (await read('assets/estilo.css')).replace('url(inter.woff2)', () => 'url(' + font + ')')
const html = (await read('index.html'))
  .replace('<link rel="stylesheet" href="assets/estilo.css">', () => '<style>/*\n' + license + '*/\n' + css + '</style>')
  .replace('<script type="module" src="src/app.js"></script>', () => '<script>\n' + outputFiles[0].text + '\n</script>')
if (!html.includes(font) || !Object.values(samples).every(value => html.includes(value))
    || /<script [^>]*src=|<link rel="stylesheet"/i.test(html)) {
  throw new Error('Faltan recursos por integrar en el archivo portátil')
}
await mkdir(new URL('docs/', root), { recursive: true })
await writeFile(new URL('docs/.nojekyll', root), '')
await writeFile(new URL('docs/index.html', root), html)
console.log('Generado docs/index.html con %d muestras', notes.length)
