import {touchLayout} from './touch-input.js'

export function initMobileLayout() {
  const root = document.documentElement
  function layout() {
    root.classList.toggle('touchLayout', touchLayout.matches)
    if (!touchLayout.matches && document.getElementById('touchKit').open) document.getElementById('touchKit').close()
  }
  layout()
  touchLayout.addEventListener('change', layout)
  const viewport = window.visualViewport
  if (viewport) {
    function sizeDialogs() {
      root.style.setProperty('--visible-height', viewport.height + 'px')
      root.style.setProperty('--visible-top', viewport.offsetTop + 'px')
    }
    sizeDialogs()
    viewport.addEventListener('resize', sizeDialogs)
    viewport.addEventListener('scroll', sizeDialogs)
  }
}

export function bindMobileMenus(viewer, openCamera, inspect) {
  const $ = id => document.getElementById(id)
  const kit = $('touchKit'), toolbar = $('hotbar'), menu = $('movementSettings')
  const anchor = document.createComment('player hotbar')
  toolbar.before(anchor)
  $('radarMap').onclick = () => $('worldMap').click()
  const views=$('touchViews')
  for(const button of document.querySelectorAll('.dock [data-view]'))views.add(new Option(button.textContent,button.dataset.view))
  views.onchange=()=>{
    document.querySelector('.dock [data-view="'+views.value+'"]')?.click()
    views.value=''
  }
  $('openKit').onclick = () => {
    if (!viewer.explorer.active || document.querySelector('dialog[open]')) return
    viewer.explorer.pauseInput()
    $('kitSlots').append(toolbar)
    kit.showModal()
  }
  toolbar.addEventListener('click', event => {
    if (kit.open && event.target.closest('[data-item]')) kit.close()
  })
  kit.addEventListener('close', () => {
    anchor.after(toolbar)
    if (!document.querySelector('dialog[open]')) viewer.renderer.domElement.focus({preventScroll:true})
  })
  $('openCamera').onclick = () => { kit.close(); openCamera() }
  for (const button of $('touchSceneMenu').querySelectorAll('[data-control]')) {
    button.onclick = () => { menu.close(); $(button.dataset.control).click() }
  }
  $('inspectAhead').onclick = () => { menu.close(); inspect() }
}
