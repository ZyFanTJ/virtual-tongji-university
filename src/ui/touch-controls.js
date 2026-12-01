import {bindStick, capturePointer, watchInputLoss} from './touch-input.js'

const actions = {
  jump:'跳跃', fly:'飞行', land:'降落', up:'上升', down:'下降',
  brake:'刹车', bell:'车铃', fuel:'加油', eat:'用餐'
}

export function bindTouchControls({jump, fly, land, bell, fuel, eat, invalidate}) {
  const state = {side:0, forward:0, brake:false, up:false, down:false}
  const run = {jump, fly, land, bell, fuel, eat}
  const primary = document.getElementById('touchPrimary')
  const secondary = document.getElementById('touchSecondary')
  const landing = document.getElementById('touchLand')
  landing.onclick = land
  const resets = [bindStick(document.getElementById('walkStick'), (side, forward) => {
    state.side = side
    state.forward = forward
    invalidate()
  })]
  for (const button of [primary, secondary]) {
    let held
    resets.push(capturePointer(button, {
      start() {
        const action = button.dataset.action
        if (!['brake','up','down'].includes(action)) return false
        held = action
        state[held] = true
        button.classList.add('engaged')
        invalidate()
      },
      end() {
        state[held] = false
        button.classList.remove('engaged')
        invalidate()
      }
    }))
    button.onclick = () => run[button.dataset.action]?.()
  }
  function reset() { for (const release of resets) release() }
  function setState(activity, flying, descending, swimming) {
    const vehicle = activity === 'bike' || activity === 'car'
    const main = flying ? 'up' : vehicle ? 'brake' : 'jump'
    const aux = flying ? 'down' : activity === 'car' ? 'fuel' : activity === 'bike' ? 'bell' : activity === 'meal' ? 'eat' : 'fly'
    for (const [button, action] of [[primary, main], [secondary, aux]]) {
      if (button.dataset.action !== action) {
        button.dataset.action = action
        button.textContent = actions[action]
      }
      button.hidden = descending || (action === 'jump' && swimming)
    }
    landing.hidden = !flying
  }
  watchInputLoss(reset)
  return {state, reset, setState}
}
