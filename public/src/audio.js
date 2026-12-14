// Guitarra de nylon de Musyng Kite, vía https://github.com/gleitz/midi-js-soundfonts
// CC BY-SA 3.0 · https://creativecommons.org/licenses/by-sa/3.0/
// El HTML portátil incluye el audio. El servidor lo entrega con los otros recursos.
const url = midi => typeof __NYLON__ === 'undefined'
  ? './assets/nylon/'+midi+'.mp3'
  : __NYLON__[midi]
const roots = [40,44,48,52,56,60,64,68,72,76,79]
// Desviación del ataque respecto de La 440, en cents, medida en los parciales dominantes.
const cents = [-1,2,9,6,7,11,5,10,6,5,5]
const samples = new Map()
const active = new Set()
let context, guitar, ready, muted = false

// Adelantar sólo la descarga. El contexto se abre con el gesto de la persona.
const buffers = new Map(roots.map(midi=>[midi,
  fetch(url(midi)).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null)
]))
async function load(midi) {
  const bytes = await buffers.get(midi)
  buffers.delete(midi)
  if (!bytes) return
  const buffer = await context.decodeAudioData(bytes)
  // Algunos decodificadores conservan los milisegundos de silencio del MP3.
  const first = buffer.getChannelData(0).findIndex(x => Math.abs(x) > .005)
  samples.set(midi, {buffer, offset: Math.max(0, first / buffer.sampleRate - .001)})
}

export async function unlock() {
  if (!context) {
    context = new (window.AudioContext || window.webkitAudioContext)({latencyHint:'interactive'})
    guitar = context.createGain()
    guitar.gain.value = muted ? 0 : 1
    guitar.connect(context.destination)
  }
  const resume = context.state === 'running' ? null : context.resume()
  // El primer gesto no queda bloqueado si tarda la red. Cada nota puede
  // usar su propia muestra tan pronto como esté disponible.
  ready ??= Promise.race([
    Promise.allSettled(roots.map(load)),
    new Promise(resolve => setTimeout(resolve, 160))
  ])
  await Promise.all([resume, ready])
  return context
}

export function mute(enabled) {
  muted = !!enabled
  if (guitar) guitar.gain.setTargetAtTime(muted ? 0 : 1, context.currentTime, .004)
}

function schedule(source, envelope, output, start, end, offset = 0) {
  const gate = context.createGain()
  const voice = {source, gate, start}
  source.connect(envelope).connect(gate).connect(output)
  source.onended = () => {
    active.delete(voice)
    gate.disconnect()
  }
  active.add(voice)
  if (source.buffer) source.start(start, offset)
  else source.start(start)
  source.stop(end)
}

export function cancel() {
  if (!context) return
  const now = context.currentTime
  for (const {source, gate, start} of active) {
    // Cortar antes del ataque las voces en cola. Las demás se apagan
    // suavemente sin alterar su envolvente de pulsación.
    gate.gain.setValueAtTime(start > now ? 0 : 1, now)
    gate.gain.linearRampToValueAtTime(0, now + .012)
    source.stop(now + .013)
  }
  active.clear()
}

function pulse(when, accent) {
  const tick = context.createOscillator()
  tick.frequency.value = accent ? 1540 : 1020
  const env = context.createGain()
  env.gain.setValueAtTime(0, when)
  env.gain.linearRampToValueAtTime(accent ? .15 : .105, when + .001)
  env.gain.exponentialRampToValueAtTime(.0001, when + .045)
  schedule(tick, env, context.destination, when, when + .05)
}

function string(midi, start, release, level) {
  const nearest = roots.reduce((a,b) => Math.abs(midi - a) <= Math.abs(midi - b) ? a : b)
  const sample = samples.get(nearest)
  let source
  if (sample) {
    source = context.createBufferSource()
    source.buffer = sample.buffer
    source.playbackRate.value = 2 ** ((midi - nearest - cents[roots.indexOf(nearest)] / 100) / 12)
  } else {
    // Reserva para el primer ataque o para un MP3 que no se pudo decodificar.
    source = context.createOscillator()
    source.type = 'triangle'
    source.frequency.value = 440 * 2 ** ((midi - 69) / 12)
    level *= .72
  }
  const env = context.createGain()
  env.gain.setValueAtTime(0, start)
  env.gain.linearRampToValueAtTime(level, start + .002)
  if (!sample) env.gain.setTargetAtTime(0, start + .006, .25)
  env.gain.setTargetAtTime(0, release, .026)
  schedule(source, env, guitar, start, release + .18, sample?.offset)
}

export function play(midis, when, duration, click = false, accent = false) {
  if (!context) return
  const start = Math.max(context.currentTime, when)
  if (click) pulse(start, accent)
  // El bajo entra en el pulso y las primas le siguen al rasguear.
  const level = .48 / Math.sqrt(midis.length || 1)
  midis.forEach((midi,i) => string(midi, start + i * .01, start + Math.max(.09, duration), level))
}
