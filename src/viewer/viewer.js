import {worldTime} from '../campus/world-time.js'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { softwareMaterial } from './software-material.js'
import { createExplorer } from './explorer.js'

function installEnvironment(renderer, scene) {
  const sky = new THREE.Mesh(new THREE.SphereGeometry(12, 24, 12), new THREE.ShaderMaterial({
    side: THREE.BackSide,
    vertexShader: 'varying vec3 v;void main(){v=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: 'varying vec3 v;void main(){vec3 n=normalize(v);vec3 c=mix(vec3(.64,.70,.69),vec3(.26,.49,.73),smoothstep(0.,.9,n.y));c=mix(c,vec3(.19,.22,.16),1.-smoothstep(-.35,0.,n.y));float s=max(dot(n,normalize(vec3(-.7,.82,.6))),0.);gl_FragColor=vec4(c+vec3(2.9,2.2,1.4)*pow(s,130.),1.);}',
  }))
  const skyScene = new THREE.Scene().add(sky)
  const pmrem = new THREE.PMREMGenerator(renderer)
  const environment = pmrem.fromScene(skyScene, 0.05)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.52
  pmrem.dispose(); sky.geometry.dispose(); sky.material.dispose()
}

function deviceName(gl) {
  const info = gl.getExtension('WEBGL_debug_renderer_info')
  return gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)
}
const softwareDevice = /basic render driver|swiftshader|llvmpipe|softpipe|software rasterizer|\bwarp\b/i
export function createViewer(canvas) {
  const powerPreference = 'high-performance'
  // MSAA is fixed at context creation. Spend the software rasterizer's budget
  // on actual image pixels so small storefront lettering remains legible.
  const probe = document.createElement('canvas').getContext('webgl2', { powerPreference })
  const antialias = !probe || !softwareDevice.test(deviceName(probe))
  probe?.getExtension('WEBGL_lose_context')?.loseContext()
  const renderer = new THREE.WebGLRenderer({ canvas, antialias, powerPreference })
  const device = deviceName(renderer.getContext())
  const software = softwareDevice.test(device)
  const displayMaterial = material => software ? softwareMaterial(material) : material
  const mobile = matchMedia('(max-width: 700px)').matches
  renderer.shadowMap.enabled = !software
  renderer.shadowMap.type = THREE.PCFShadowMap
  renderer.shadowMap.autoUpdate = false
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  const scene = new THREE.Scene()
  scene.background = new THREE.Color(0xdce4e2)
  scene.fog = new THREE.FogExp2(0xe6e7df, 0.000185)
  if (!software) installEnvironment(renderer, scene)
  const camera = new THREE.PerspectiveCamera(43, 1, 0.48, 10500)
  const controls = new OrbitControls(camera, canvas)
  controls.enableDamping = true
  controls.dampingFactor = 0.105
  controls.zoomToCursor = false
  controls.screenSpacePanning = false
  controls.maxPolarAngle = Math.PI * 0.485
  controls.minDistance = 6
  controls.maxDistance = 4600
  const light = new THREE.DirectionalLight(0xffebce, 2.27)
  light.castShadow = true
  light.shadow.mapSize.setScalar(mobile ? 1024 : 2048)
  light.shadow.bias = -0.0001
  const hemisphere=new THREE.HemisphereLight(0xf2f8ff, 0xa9afa1, 1.32)
  scene.add(light,light.target,hemisphere)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(25000, 25000),
    displayMaterial(new THREE.MeshStandardMaterial({ color: 0xc4c9c0, roughness: 1 })))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -4.25
  floor.receiveShadow = true
  scene.add(floor)
  let scheduled = 0, npcTimer = 0, animationOnly = false, flight, shadowRadius = 0
  let moving = false, settleTimer = 0, width, height
  let fullRatio, sceneRatio
  let motionScale = 1, intervalStart, intervals = 0
  function tuneResolution(now) {
    if (!moving || document.hidden) { intervalStart = undefined; intervals = 0; return }
    if (intervalStart === undefined) { intervalStart = now; return }
    intervals++
    const elapsed = now - intervalStart
    if (elapsed < 550) return
    const ms = elapsed / intervals
    if (ms > 30) motionScale = Math.max(0.82, motionScale - 0.06)
    else if (ms < 21) motionScale = Math.min(1, motionScale + 0.05)
    intervalStart = now
    intervals = 0
  }
  const listeners = new Set()
  const animationListeners = new Set()
  const detailListeners = new Set()
  let lastDetail = -Infinity
  const clock=worldTime(scene,light,hemisphere,renderer,invalidate)
  const explorer = createExplorer({ canvas, scene, camera, controls, invalidate, cameraChanged,
    cancelFlight: () => { flight = null } })
  function setRatio(ratio) {
    if (renderer.getPixelRatio() !== ratio) renderer.setPixelRatio(ratio)
  }
  function settle() {
    moving = false
    settleTimer = 0
    invalidate()
  }
  function cameraChanged() {
    moving = true
    clearTimeout(settleTimer)
    settleTimer = setTimeout(settle, 140)
    invalidate()
  }
  function invalidate(shadows = false) {
    if (shadows === true) renderer.shadowMap.needsUpdate = true
    if (!scheduled) scheduled = requestAnimationFrame(draw)
  }
  let cameraRig=null,lastActorShadow=-Infinity
  function updateShadow() {
    const radius = THREE.MathUtils.clamp(camera.position.distanceTo(controls.target) * 0.74, explorer.active?52:120, 1500)
    if (Math.abs(radius - shadowRadius) < radius * 0.25 &&
        light.target.position.distanceToSquared(controls.target) < (radius * 0.25) ** 2) return
    shadowRadius = radius
    light.target.position.copy(controls.target)
    light.position.copy(controls.target).addScaledVector(clock.direction,3900)
    Object.assign(light.shadow.camera, { left: -radius, bottom: -radius, right: radius, top: radius, near: 600, far: 7000 })
    light.shadow.camera.updateProjectionMatrix()
    light.shadow.normalBias = radius > 800 ? 0.65 : explorer.active ? .035 : .14
    renderer.shadowMap.needsUpdate = true
  }
  function draw(now) {
    if (npcTimer) { clearTimeout(npcTimer); npcTimer = 0 }
    scheduled = 0
    if (flight) {
      const t = Math.min((now - flight.start) / flight.duration, 1)
      const k = t * t * (3 - 2 * t)
      camera.position.lerpVectors(flight.from, flight.to, k)
      controls.target.lerpVectors(flight.fromTarget, flight.target, k)
      if (t < 1) invalidate()
      else flight = null
    }
    if (explorer.active) explorer.update(now)
    else if(flight)camera.lookAt(controls.target)
    else controls.update()
    // At campus overview heights the street-level near plane wastes depth
    // precision on empty air and the road paint starts fighting the pavement.
    if(cameraRig)cameraRig(now)
    const near = Math.max(explorer.active ? .06 : .48,
      Math.min(12, Math.floor(Math.max(0,camera.position.y-85)/12)*.35))
    if (camera.near!==near) { camera.near=near; camera.updateProjectionMatrix() }
    camera.updateMatrixWorld()
    tuneResolution(now)
    setRatio(sceneRatio * motionScale)
    if ((!moving && (!animationOnly || now-lastDetail >= 400)) || now-lastDetail >= (explorer.active?400:220)) {
      lastDetail = now
      if (!software) updateShadow()
      for (const fn of detailListeners) fn()
    }
    animationOnly = false
    let nearbyAnimation = explorer.animateOutfit
    for (const fn of animationListeners) if (fn(now)) nearbyAnimation = true
    if(!software&&explorer.active&&clock.direction.y>0&&(moving||nearbyAnimation)&&now-lastActorShadow>=120){
      renderer.shadowMap.needsUpdate=true;lastActorShadow=now
    }
    renderer.render(scene, camera)
    for (const fn of listeners) fn(now, moving)
    if (nearbyAnimation && !scheduled && !document.hidden) {
      npcTimer = setTimeout(() => {
        npcTimer = 0
        if (!scheduled) { animationOnly = true; invalidate() }
      }, software ? 48 : 28)
    }
  }
  function fly(target, offset, duration = 700) {
    explorer.leave()
    // Discard orbit inertia before interpolating to a new viewpoint.
    const from=camera.position.clone(),fromTarget=controls.target.clone()
    controls.enableDamping=false;controls.update();controls.enableDamping=true
    camera.position.copy(from);controls.target.copy(fromTarget)
    const to = target.clone().add(offset)
    if (duration) {
      flight = { from: camera.position.clone(), fromTarget: controls.target.clone(), target, to, duration, start: performance.now() }
    } else {
      flight = null
      camera.position.copy(to); controls.target.copy(target); controls.update()
    }
    invalidate()
  }
  function resize() {
    width = Math.max(1, canvas.clientWidth)
    height = Math.max(1, canvas.clientHeight)
    fullRatio = Math.min(devicePixelRatio, mobile ? 1.25 : 1.5)
    sceneRatio = Math.min(fullRatio, Math.sqrt((software ? 1_500_000 : 3_000_000) / (width * height)))
    setRatio(sceneRatio * motionScale)
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
    invalidate()
  }
  controls.addEventListener('change', cameraChanged)
  controls.addEventListener('start', () => { flight = null })
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) invalidate() })
  resize()
  return { clock,renderer, scene, camera, controls, explorer, fly, invalidate, displayMaterial, device, software,
    setCameraRig(rig){cameraRig=rig;explorer.setPhotoMode(!!rig);invalidate(true)},
    onAnimationFrame: fn => animationListeners.add(fn),
    onFrame(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    onSettledFrame: fn => detailListeners.add(fn),
    get viewport() { return { width, height } },
    renderCapture() {
      setRatio(fullRatio)
      camera.updateMatrixWorld()
      if (!software) updateShadow()
      renderer.render(scene, camera)
      invalidate()
    },
  }
}
