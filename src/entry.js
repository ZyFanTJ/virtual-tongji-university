import {spawnPoints} from './campus/spawns.js'

const curtain = document.querySelector('#loading')
const status = document.querySelector('#status')
const query = new URLSearchParams(location.search)
let choice, world, failed = false
function enter(index) {
  if (failed) return
  choice = index
  if (world) {
    if (index >= 0) world.spawn(index)
    else world.open(true)
    curtain.classList.add('hidden')
    return
  }
  status.textContent = index < 0 ? '正在准备校园全图…' : '正在准备' + spawnPoints[index][0] + '…'
  for (const button of curtain.querySelectorAll('[data-spawn]')) {
    button.setAttribute('aria-pressed', String(Number(button.dataset.spawn) === index))
  }
}
const initial = !query.get('view') && !query.get('building')
if (initial) {
  curtain.classList.add('spawnPicker')
  const map = document.createElement('div'), list = document.createElement('div')
  map.className = 'arrivalMap'; list.className = 'arrivalList'
  function button(parent, index, label) {
    const el = document.createElement('button')
    el.type = 'button'; el.textContent = label; el.dataset.spawn = index
    el.onclick = () => enter(index); parent.append(el)
    return el
  }
  spawnPoints.forEach(([name,x,z], i) => {
    const pin = button(map, i, String(i+1))
    pin.setAttribute('aria-label', name)
    pin.style.left = (x+840)/1680*100 + '%'
    pin.style.top = (z+805)/1610*100 + '%'
    button(list, i, (i+1)+'　'+name)
  })
  button(list,-1,'校园全图')
  curtain.insertBefore(map,status); curtain.insertBefore(list,status)
  status.textContent = '请选择出生点'
  document.addEventListener('keydown', e => {
    if (!curtain.classList.contains('hidden') && /^[1-5]$/.test(e.key) && !e.ctrlKey && !e.altKey && !e.metaKey) {
      e.preventDefault(); e.stopImmediatePropagation(); enter(Number(e.key)-1)
    }
  },true)
  performance.mark('campus-spawn-picker')
}
import('./main.js').then(module => module.start()).then(map => {
  world = map
  performance.mark('campus-world-ready')
  if (!initial) curtain.classList.add('hidden')
  else if (choice !== undefined) enter(choice)
  else status.textContent = '请选择出生点'
}).catch(error => {
  failed = true; console.error(error)
  status.textContent = '校园未能加载：' + error.message
})
