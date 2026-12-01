import assert from 'node:assert/strict'
import test from 'node:test'
import {BoxGeometry, Vector3} from 'three'
import {body, place, touchesCircle} from '../src/viewer/contacts.js'
import {clearCameraReach} from '../src/viewer/follow-camera.js'
import {createWallIndex} from '../src/viewer/walls.js'

const eyeHeight = 1.76
const back = new Vector3(0, 0, 1)

test('strafing past a thin pillar pulls the camera in progressively and keeps the lens clear', () => {
  const walls = createWallIndex()
  walls.addGeometry(new BoxGeometry(.24, 4, .24), new Vector3(0, 2, 1.02))
  const eye = new Vector3(0, eyeHeight, 0)
  for (const length of [3.35, 3.85, 6.5]) {
    let last = length
    for (let i = -40; i <= 40; i++) {
      eye.x = i * .05
      const reach = clearCameraReach(eye, back, length, walls.cameraBlocked)
      assert.ok(Math.abs(reach - last) < length * .07, 'a 5 cm strafe should not jump across the arm')
      assert.equal(walls.cameraBlocked(eye.x, reach, eye.y - .16, eye.y + .16, .19), false)
      if (i === 0) assert.ok(reach > .65 && reach < .72)
      last = reach
    }
    assert.equal(last, length)
  }
})

test('moving characters block the walker without taking control of the camera', () => {
  const walls = createWallIndex(), person = body('student')
  walls.addObstacle((...query) => touchesCircle(person, ...query))
  const eye = new Vector3(0, eyeHeight, 0)
  for (let i = -10; i <= 10; i++) {
    place(person, i / 10, .11, 1, 0)
    assert.equal(walls.blocked(person.x, 1, .4, 1.8, .28), true)
    assert.equal(clearCameraReach(eye, back, 3.35, walls.cameraBlocked), 3.35)
  }
})

test('facing a wall keeps the open view behind the player, including near a low ceiling', () => {
  const walls = createWallIndex(), eye = new Vector3(0, eyeHeight, 0)
  walls.addGeometry(new BoxGeometry(6, 4, .1), new Vector3(0, 2, -.34))
  assert.equal(clearCameraReach(eye, back, 3.35, walls.cameraBlocked), 3.35)
  walls.addGeometry(new BoxGeometry(6, .1, 8), new Vector3(0, 2.65, 0))
  const up = new Vector3(0, .78, .62).normalize()
  const reach = clearCameraReach(eye, up, 3.35, walls.cameraBlocked)
  assert.ok(reach > 0 && eye.y + reach * up.y + .16 <= 2.60)
})
