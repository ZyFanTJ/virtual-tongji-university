// Find the usable length of a third-person camera arm, in metres. The lens
// needs a small hard clearance. A widening probe around the arm lets a wall
// edge shorten the view gradually as the player strafes or turns past it.
export function clearCameraReach(eye, direction, length, blocked) {
  const slope = Math.max(3, length / .80)
  const steps = Math.max(1, Math.ceil(length / .18))
  let reach = length

  function hits(distance, extra) {
    // Grow away from the player so a wall directly in front of their face
    // does not shorten an otherwise unobstructed camera arm behind them.
    const along = distance + extra
    const y = eye.y + direction.y * along
    return blocked(eye.x + direction.x * along, eye.z + direction.z * along,
      y - .16 - extra, y + .16 + extra, .19 + extra)
  }

  for (let i = 0; i <= steps; i++) {
    const distance = Math.min(length * i / steps, reach)
    const extra = (reach - distance) / slope
    if (!hits(distance, extra)) {
      if (distance === reach) break
      continue
    }
    if (!extra || hits(distance, 0)) {
      let lo = i ? length * (i - 1) / steps : 0, hi = distance
      while (hi - lo > .005) {
        const mid = (lo + hi) / 2
        if (hits(mid, 0)) hi = mid
        else lo = mid
      }
      return lo
    }
    let lo = 0, hi = extra
    while ((hi - lo) * slope > .012) {
      const mid = (lo + hi) / 2
      if (hits(distance, mid)) hi = mid
      else lo = mid
    }
    reach = distance + lo * slope
  }
  return reach
}
