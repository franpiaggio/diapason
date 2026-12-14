import assert from 'node:assert/strict'
import {test} from 'node:test'
import {phrase} from '../public/src/musica.js'
import {planHands} from '../public/src/mano/apoyos.js'
import {placement, solvePose, blendPose} from '../public/src/mano/postura.js'
import {handGeometry} from '../public/src/mano/diapason.js'

const {events} = phrase('arp', 0, 'maj7', 0)
const plans = planHands(events, events.map(e => e.notes.map(n => n.d)))
const poses = events.map((event, i) => placement(event.notes, 3, plans[i]))
const front = handGeometry({width:1120, height:345, low:3, high:8, angle:.44, turn:.225, front:true})
const distance = (a, b) => Math.hypot(...a.map((x, i) => x - b[i]))

function projectedBend(joints, camera=front, base=3) {
  const [m, p, d] = [base, base-1, base-2].map(i => camera.P(...joints[i]))
  const a = Math.atan2(p[1] - m[1], p[0] - m[0])
  const b = Math.atan2(d[1] - p[1], d[0] - p[0])
  return Math.acos(Math.cos(a - b)) * 180 / Math.PI
}

test('Do mayor, paso 5 de 14. El índice conserva su plano cuando el medio cambia de cuerda', () => {
  const {events} = phrase('arp', 0, 'major', 0)
  const plans = planHands(events, events.map(e => e.notes.map(n => n.d)))
  const poses = events.map((e, i) => placement(e.notes, 3, plans[i]))
  const {s, f, d} = events[4].notes[0]
  assert.deepEqual([s, f, d], [2, 5, 2])
  assert.deepEqual(poses[4].rock, [0, 1, 0, 0])
  assert.equal(poses[4].down[0], 0)
  const mobile = handGeometry({width:456, height:265, low:3, high:8, angle:.44, turn:.225, front:true})
  for (let i = 0; i < poses.length - 1; i++) {
    for (let step = 0; step <= 12; step++) {
      const pose = blendPose(poses[i], poses[i+1], step / 12)
      const {joints} = solvePose({...pose, spread:true})
      const label = 'Paso ' + (i + 1) + ', fotograma ' + step
      for (const camera of [front, mobile]) {
        assert.ok(projectedBend(joints, camera, 17) < 5, label)
      }
      const a = joints[16], b = joints[15]
      const tip = b.map((v, k) => v + (v - a[k]) * 11.1 / distance(a, b))
      assert.ok(distance(tip, pose.keys[0]) < .1, label)
    }
  }
})

test('Do maj7, pasos 8 y 9. El meñique llega al Si de la primera cuerda y vuelve sin plegarse', () => {
  const mobile = handGeometry({width:351, height:222, low:3, high:7, angle:.44, turn:.225, front:true})
  for (const i of [7, 8]) {
    const {s, f, d} = events[i].notes[0]
    assert.deepEqual([s, f, d], [1, 7, 4])
    assert.deepEqual(poses[i].down, [1, 0, 0, 1])
  }
  for (const i of [5, 6, 7, 8, 9]) {
    for (let step = 0; step <= 24; step++) {
      const pose = blendPose(poses[i], poses[i + 1], step / 24)
      const {joints} = solvePose({...pose, spread:true})
      const label = 'Paso ' + (i + 1) + ', fotograma ' + step
      for (const camera of [front, mobile]) {
        assert.ok(projectedBend(joints, camera) < 45, label)
      }
      assert.ok(distance(joints[2], joints[7]) > 12, label)
      if (pose.down[3] === 1) {
        assert.ok(projectedBend(joints) < 25, label)
        const [b, a] = joints
        const tip = b.map((v, k) => v + (v - a[k]) * 9.6 / distance(a, b))
        assert.ok(distance(tip, pose.keys[3]) < .1, label)
      }
    }
  }
})

test('Con cejilla en Mi7, el meñique libre acompaña la palma sin pisar', () => {
  const {grip} = phrase('chord', 4, '7', 3)
  const pose = placement(grip)
  assert.equal(pose.bar, 1)
  assert.equal(pose.down[3], 0)
  assert.ok(pose.keys[3][2] > 5)
  assert.ok(projectedBend(solvePose(pose).joints) < 45)
})

test('Do maj7 en quinta, paso 15. El meñique llega al traste 7 sin quebrarse de costado', () => {
  const target = poses[14]
  const {s, f, d} = events[14].notes[0]
  assert.deepEqual([s, f, d], [5, 7, 4])
  assert.deepEqual(target.down, [1, 0, 0, 1])
  const before = projectedBend(solvePose(target).joints)
  const after = projectedBend(solvePose({...target, spread:true}).joints)
  assert.ok(after < 25 && after < before * .65, 'Ángulo en grados ' + after)
})

test('Al volver de Sol a Mi y Do, el índice y el meñique conservan su trayectoria', () => {
  for (const i of [13, 14]) {
    for (let step = 0; step <= 24; step++) {
      const pose = blendPose(poses[i], poses[i + 1], step / 24)
      const {joints} = solvePose({...pose, spread:true})
      const label = 'Paso ' + (i + 1) + ', fotograma ' + step
      assert.ok(distance(joints[2], joints[7]) > 12, label)
      // La malla se prolonga más allá del último hueso. Distancias en milímetros.
      for (const [j, finger, extension] of [[18, 0, 11.1], [3, 3, 9.6]]) {
        const a = joints[j - 2], b = joints[j - 3]
        const tip = b.map((v, k) => v + (v - a[k]) * extension / distance(a, b))
        assert.ok(distance(tip, pose.keys[finger]) < .1, label)
      }
    }
  }
})
