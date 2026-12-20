import assert from 'node:assert/strict'
import {test} from 'node:test'
import {phrase, types} from '../public/src/musica.js'
import {score} from '../public/src/partitura.js'
import {planHands} from '../public/src/mano/apoyos.js'
import {placement, solvePose} from '../public/src/mano/postura.js'

const tuning = [null, 64, 59, 55, 50, 45, 40]
const letters = [0, 2, 4, 5, 7, 9, 11]

function verifyNotes(p, pc, label) {
  assert.equal(p.events[0].notes[0].midi % 12, pc, label)
  if (p.grip) {
    const strings = p.grip.map(n => n.s)
    assert.deepEqual(p.events.at(0).notes, p.grip, label)
    assert.deepEqual(p.events.at(-1).notes, p.grip, label)
    assert.deepEqual(p.events.slice(1, -1).map(e => e.notes[0].s),
      [...strings, ...strings.toReversed()], label)
  }
  const plans = planHands(p.events, p.events.map(e => e.notes.map(n => n.d)))
  for (const [i, event] of p.events.entries()) {
    const step = label + ', paso ' + (i + 1)
    const pose = placement(p.grip || event.notes, 1, p.grip ? {} : plans[i])
    assert.ok(solvePose({...pose, spread: !p.grip}).xyz.every(Number.isFinite), step)
    for (const note of event.notes) {
      const {s, f, d, midi, alt, name} = note
      const written = Math.floor(note.step / 7) * 12 + letters[note.step % 7] + alt
      assert.equal(written, tuning[s] + f, step)
      assert.equal(midi, written, step)
      assert.ok(p.type.intervals.includes((midi - pc + 12) % 12), step)
      assert.ok(Number.isInteger(d) && (f === 0 ? d === 0 : d >= 1 && d <= 4), step)
      assert.ok(name && !name.includes('undefined'), step)
    }
  }
}

function verifyBars(p, label) {
  assert.ok(Number.isInteger(p.bars) && p.bars > 0, label)
  for (let bar = 0; bar < p.bars; bar++) {
    const events = p.events.filter(e => e.bar === bar)
    const where = label + ', compás ' + (bar + 1)
    assert.equal(events.reduce((sum, e) => sum + e.duration, 0), 8, where)
    for (const e of events.filter(e => e.duration === 1)) {
      const partner = p.events[e.index + (e.start % 2 ? -1 : 1)]
      assert.equal(partner?.duration, 1, where)
      assert.equal(partner.bar, bar, where)
    }
    for (const tab of [true, false]) {
      const svg = score(p, bar, 1, 340, tab, true)
      assert.doesNotMatch(svg, /NaN|undefined|Infinity/, where)
      const jumps = [...svg.matchAll(/data-jump="(\d+)"/g)].map(match => +match[1])
      assert.deepEqual(jumps, events.map(e => e.index), where)
      if (tab) {
        const frets = [...svg.matchAll(/<text class="fret"[^>]*>(\d+)<\/text>/g)].map(m => +m[1])
        assert.deepEqual(frets, events.flatMap(e => e.notes.map(n => n.f)), where)
      } else {
        assert.match(svg, /href="#s-g8"/, where)
        const heads = svg.match(/href="#s-(?:black|half|whole)"/g) || []
        assert.equal(heads.length, events.flatMap(e => e.notes).length, where)
      }
      if (p.solo) {
        const wholeNotes = svg.match(/href="#s-whole"/g) || []
        assert.equal(wholeNotes.length, tab ? 1 : p.grip.length, where)
      }
    }
  }
}

for (const [kind, name] of [['arp', 'Arpegios'], ['scale', 'Escalas'], ['chord', 'Acordes']]) {
  test(name + ' en las doce tonalidades mantienen mano, sonido, tab y partitura en sincronía', t => {
    let positions = 0
    for (const type of types[kind]) {
      for (let pc = 0; pc < 12; pc++) {
        const initial = phrase(kind, pc, type.id, 0)
        assert.ok(initial.positions.length > 0)
        for (const pos of initial.positions.keys()) {
          const p = pos === 0 ? initial : phrase(kind, pc, type.id, pos)
          const label = p.key.root.name + ' ' + type.label + ', ' + p.positions[pos].label
          assert.equal(p.selected, pos, label)
          verifyNotes(p, pc, label)
          verifyBars(p, label)
          positions++
        }
      }
    }
    assert.ok(positions > 0)
    t.diagnostic(positions + ' posiciones verificadas')
  })
}

test('Solo acorde conserva cada digitación en un único ataque de cuatro pulsos', t => {
  let count = 0
  for (const type of types.chord) {
    for (let pc = 0; pc < 12; pc++) {
      const positions = phrase('chord', pc, type.id, 0).positions
      for (const [pos, position] of positions.entries()) {
        const normal = phrase('chord', pc, type.id, pos)
        const p = phrase('chord', pc, type.id, pos, {solo: true})
        const label = p.key.chord + ', ' + position.label
        assert.equal(normal.solo, false, label)
        assert.equal(p.solo, true, label)
        assert.deepEqual(p.grip, normal.grip, label)
        assert.deepEqual(p.events, [{notes: normal.grip, duration: 8, start: 0, bar: 0, index: 0}], label)
        assert.equal(p.bars, 1, label)
        verifyBars(p, label)
        count++
      }
    }
  }
  assert.ok(count > 0)
  t.diagnostic(count + ' posiciones verificadas')
})

test('La opción Solo acorde no modifica arpegios ni escalas', () => {
  for (const kind of ['arp','scale']) {
    const normal = phrase(kind, 0, 'major', 0)
    assert.deepEqual(phrase(kind, 0, 'major', 0, {solo:true}), normal)
  }
})

test('El Do de la quinta cuerda en traste 3 suena como Do3 y se escribe como Do4', () => {
  const n = phrase('arp', 0, 'major', 0).events[0].notes[0]
  assert.deepEqual([n.s, n.f, n.midi, n.step], [5, 3, 48, 28])
})

test('La menor en quinta cuerda comienza en el traste 12', () => {
  const n = phrase('arp', 9, 'minor', 0).events[0].notes[0]
  assert.deepEqual([n.name, n.s, n.f], ['La', 5, 12])
})
