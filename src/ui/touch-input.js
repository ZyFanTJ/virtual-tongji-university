// Capture each control's own finger so moving, looking and pressing an action can overlap.
export function capturePointer(element, {start, move, end}) {
  let pointer = null
  function reset() {
    if (pointer === null) return
    const id = pointer
    pointer = null
    if (element.hasPointerCapture(id)) element.releasePointerCapture(id)
    end?.()
  }
  element.addEventListener('pointerdown', event => {
    if (pointer !== null || event.button !== 0 || start(event) === false) return
    event.preventDefault()
    pointer = event.pointerId
    element.setPointerCapture(pointer)
  })
  element.addEventListener('pointermove', event => {
    if (event.pointerId === pointer) move?.(event)
  })
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    element.addEventListener(name, event => { if (event.pointerId === pointer) reset() })
  }
  return reset
}

export function bindStick(element, change) {
  let cx, cy, radius
  function drag(event) {
    const dx = event.clientX - cx, dy = event.clientY - cy
    const distance = Math.hypot(dx, dy), limit = Math.max(radius, distance)
    const x = dx / limit, y = dy / limit
    element.style.setProperty('--stick-x', x * radius + 'px')
    element.style.setProperty('--stick-y', y * radius + 'px')
    const strength = Math.max(0, (Math.min(1, distance / radius) - .12) / .88)
    change(distance ? dx / distance * strength : 0, distance ? -dy / distance * strength : 0)
  }
  return capturePointer(element, {
    start(event) {
      const box = element.getBoundingClientRect()
      cx = box.left + box.width / 2
      cy = box.top + box.height / 2
      radius = Math.max(1, box.width * .32)
      element.classList.add('engaged')
      drag(event)
    },
    move: drag,
    end() {
      element.classList.remove('engaged')
      element.style.removeProperty('--stick-x')
      element.style.removeProperty('--stick-y')
      change(0, 0)
    }
  })
}

export const touchLayout = globalThis.matchMedia?.('(pointer: coarse), (max-width: 700px)') ?? {matches:false}

export function watchInputLoss(reset) {
  window.addEventListener('blur', reset)
  window.addEventListener('pagehide', reset)
  window.addEventListener('resize', reset)
  document.addEventListener('visibilitychange', () => { if (document.hidden) reset() })
}
