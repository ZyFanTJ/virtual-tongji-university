import {spawnPoints} from './spawns.js'

const storageKey = 'jiading.lastVisit.v1'

export function readLastVisit() {
  try {
    const visit = JSON.parse(localStorage.getItem(storageKey))
    if (visit && [visit.x, visit.y, visit.z, visit.yaw].every(Number.isFinite) &&
        Math.abs(visit.x) <= 20000 && Math.abs(visit.z) <= 20000 && Math.abs(visit.y) <= 1200 &&
        typeof visit.place === 'string' && visit.place.length <= 80) return visit
  } catch {}
  return null
}

export function saveVisits(viewer, places) {
  const landmarks = [...spawnPoints.map(([name, x, z]) => ({name, x, z})), ...places]
  let nextSample = 0, lastPose
  function save() {
    const pose = viewer.explorer.safeGroundPose()
    if (!pose || (lastPose && Math.hypot(pose.x-lastPose.x, pose.y-lastPose.y, pose.z-lastPose.z) < .05 &&
        Math.abs(pose.yaw-lastPose.yaw) < .01)) return
    let place = '上次的位置', best = 90
    for (const landmark of landmarks) {
      const distance = Math.hypot(pose.x-landmark.x, pose.z-landmark.z)
      if (distance < best) {
        best = distance
        place = landmark.name + (distance > 15 ? '附近' : '')
      }
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify({...pose, place}))
      lastPose = pose
    } catch {}
  }
  viewer.onFrame(now => {
    if (now < nextSample || document.hidden) return
    nextSample = now + 2000
    save()
  })
  document.addEventListener('campusarrival', save)
  document.addEventListener('visibilitychange', () => { if (document.hidden) save() })
  window.addEventListener('pagehide', save)
}
