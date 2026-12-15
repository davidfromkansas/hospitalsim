import * as T from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { buildCampus, buildFloor, buildRoof, setDoors } from './architecture.ts'
import { Population } from './agents.ts'
import { loadAssets } from './assets.ts'
import { FLOOR_HEIGHT, FLOORS, LIFT_X, ROOM, type Room } from './layout.ts'
import { nearestSlab } from './picking.ts'
import { Hospital, ROLE, START_MINUTE, STEP, type Agent } from './simulation.ts'
import './style.css'

const byId = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E
type Mode = 'cutaway' | 'exploded' | 'exterior'
type Selection = { agent: Agent } | { room: Room }

async function start() {
  const assets = await loadAssets()
  const viewport = byId('viewport')
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.55))
  renderer.outputColorSpace = T.SRGBColorSpace
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.2
  viewport.append(renderer.domElement)

  const scene = new T.Scene()
  const sky = '#dce9e4'
  scene.background = new T.Color(sky)
  scene.fog = new T.Fog(sky, 77, 154)
  scene.add(new T.HemisphereLight('#eef9ff', '#a2a685', 2.15))
  const sun = new T.DirectionalLight('#fff1d4', 2.05)
  sun.position.set(-17, 31, 20)
  scene.add(sun)
  const fill = new T.DirectionalLight('#d4e9f9', .62)
  fill.position.set(14, 10, -19)
  scene.add(fill)

  const plane = new T.Mesh(new T.PlaneGeometry(400, 400), new T.MeshBasicMaterial({ color: sky }))
  plane.rotation.x = -Math.PI / 2; plane.position.y = -5.75
  scene.add(plane)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 128
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 63)
  gradient.addColorStop(0, '#28484a4f')
  gradient.addColorStop(.46, '#28484a46')
  gradient.addColorStop(1, '#28484a00')
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, 128, 128)
  const shadowMap = new T.CanvasTexture(canvas)
  shadowMap.colorSpace = T.SRGBColorSpace
  const shadow = new T.Mesh(new T.PlaneGeometry(70, 47),
    new T.MeshBasicMaterial({ map: shadowMap, transparent: true, depthWrite: false }))
  shadow.rotation.x = -Math.PI / 2; shadow.position.set(0, -5.73, 2); scene.add(shadow)
  const grid = new T.GridHelper(143, 78, '#a9c1b8', '#a9c1b8')
  const gridMaterial = grid.material as T.Material
  gridMaterial.transparent = true; gridMaterial.opacity = .17; gridMaterial.depthWrite = false
  grid.position.y = -5.71; scene.add(grid)

  const floorVisuals = FLOORS.map((_, f) => buildFloor(f, assets))
  floorVisuals.forEach(f => scene.add(f.group))
  const campus = buildCampus()
  scene.add(campus.group)
  const roof = buildRoof()
  scene.add(roof)
  const sim = new Hospital()
  const population = new Population(sim.agents)
  scene.add(population.group)

  const liftGeom = new T.BoxGeometry(2.4, .15, 1.45)
  const liftMat = new T.MeshStandardMaterial({ color: '#79aca6', roughness: .65 })
  const lifts = { service: new T.Mesh(liftGeom, liftMat), public: new T.Mesh(liftGeom, liftMat) }
  for (const lift of Object.values(lifts)) scene.add(lift)

  const camera = new T.PerspectiveCamera(38, 1, .15, 175)
  const controls = new OrbitControls(camera, renderer.domElement)
  controls.enableDamping = true; controls.dampingFactor = .10
  controls.maxPolarAngle = Math.PI * .486
  controls.minDistance = 3.5; controls.maxDistance = 110
  controls.panSpeed = .78
  controls.touches.ONE = T.TOUCH.ROTATE
  controls.touches.TWO = T.TOUCH.DOLLY_PAN
  const nextTarget = new T.Vector3(), nextCamera = new T.Vector3()
  const floorY = FLOORS.map((_, i) => (i - 1) * FLOOR_HEIGHT)
  const visible = FLOORS.map(() => true)
  const speeds = [1, 2, 4, 8]
  const viewButtons = [...document.querySelectorAll<HTMLButtonElement>('button[data-view]')]
  const floorButtons: HTMLButtonElement[] = []
  const playButton = byId<HTMLButtonElement>('pause')
  const followButton = byId<HTMLButtonElement>('follow')
  const picker = new T.Raycaster(), mouse = new T.Vector2()
  const hit = new T.Vector3(), selectionMarker = new T.Mesh(new T.RingGeometry(.43, .51, 28),
    new T.MeshBasicMaterial({ color: '#45a79a', side: T.DoubleSide, transparent: true, opacity: .85, depthWrite: false }))
  selectionMarker.rotation.x = -Math.PI / 2
  selectionMarker.visible = false
  scene.add(selectionMarker)
  let mode: Mode = 'cutaway', floor = -1, panning = false, paused = false, speed = 0
  let selection: Selection | undefined, follow: Agent | undefined
  const lastFollow = new T.Vector3()

  function floorHeight(f: number) {
    return mode === 'exploded' ? (f - 1) * 6.45 : (f - 1) * FLOOR_HEIGHT
  }

  function frame(immediate = false) {
    const narrow = viewport.clientWidth / viewport.clientHeight < .86
    const targetY = floor >= 0 ? floorHeight(floor) + .2 : mode === 'exploded' ? 5.9 : 3.9
    const distance = (floor >= 0 ? .82 : mode === 'exploded' ? 1.15 : 1.05) * (narrow ? 1.37 : 1)
    nextTarget.set(narrow ? 0 : -1.75, targetY, 1.2)
    nextCamera.set(34 * distance, targetY + 29 * distance, 42 * distance)
    panning = true
    if (immediate) {
      camera.position.copy(nextCamera); controls.target.copy(nextTarget); controls.update(); panning = false
    }
  }

  function resize() {
    const w = viewport.clientWidth, h = viewport.clientHeight
    camera.aspect = w / Math.max(1, h)
    camera.fov = camera.aspect < .86 ? 49 : 38
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  }
  window.addEventListener('resize', resize)
  resize()
  frame(true)

  function stopFollow() {
    follow = undefined
    followButton.textContent = 'Follow agent'
    followButton.setAttribute('aria-pressed', 'false')
  }

  function inspect(target?: Selection) {
    selection = target
    stopFollow()
    byId('inspector').hidden = !target
    updateInspector()
  }

  function setView(value: Mode) {
    mode = value
    floor = -1
    updateView()
  }

  function updateView() {
    viewButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.view === mode)))
    floorButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === floor + 1)))
    byId('legend-title').textContent = floor < 0 ? 'Building overview' : FLOORS[floor].name
    inspect()
    frame()
  }

  const options = [{ name: 'Whole building', level: 'ALL', color: '#4c7e73', index: -1 },
    ...FLOORS.map((f, index) => ({ ...f, index })).reverse()]
  for (const option of options) {
    const b = document.createElement('button')
    b.type = 'button'; b.className = 'floor-button'; b.title = option.name
    b.setAttribute('aria-label', option.name)
    b.setAttribute('aria-pressed', String(option.index < 0))
    const id = document.createElement('span')
    id.className = 'floor-id'; id.textContent = option.level
    const label = document.createElement('span')
    label.className = 'floor-name'; label.textContent = option.name
    b.append(id, label)
    b.addEventListener('click', () => {
      floor = option.index
      if (floor >= 0 && mode === 'exterior') mode = 'cutaway'
      updateView()
    })
    byId('floor-items').append(b)
    floorButtons[option.index + 1] = b
  }
  viewButtons.forEach(b => b.addEventListener('click', () => setView(b.dataset.view as Mode)))
  playButton.addEventListener('click', () => {
    paused = !paused
    const label = paused ? 'Resume simulation' : 'Pause simulation'
    playButton.setAttribute('aria-label', label); playButton.title = label
    playButton.querySelector('path')!.setAttribute('d', paused ? 'm6 4 7 5-7 5z' : 'M6 4v10M12 4v10')
    byId('clock').parentElement?.classList.toggle('paused', paused)
  })
  byId('speed').addEventListener('click', () => {
    speed = (speed + 1) % speeds.length
    byId('speed').textContent = `${speeds[speed]}×`
  })
  byId('reset').addEventListener('click', () => { stopFollow(); frame() })
  byId('dismiss').addEventListener('click', () => inspect())
  followButton.addEventListener('click', () => {
    if (!selection || !('agent' in selection)) return
    if (follow) { stopFollow(); panning = false; return }
    follow = selection.agent
    followButton.textContent = 'Stop following'
    followButton.setAttribute('aria-pressed', 'true')
    const center = population.pickables.find(p => p.agent === follow)!.center
    nextTarget.copy(center)
    nextCamera.copy(center).add(new T.Vector3(7.9, 7.3, 9.1))
    lastFollow.copy(center)
    panning = true
  })
  controls.addEventListener('start', () => { panning = false })

  const pointers = new Set<number>()
  const pointerAt = new T.Vector2()
  let dragged = false
  renderer.domElement.addEventListener('pointerdown', e => {
    pointers.add(e.pointerId)
    if (pointers.size === 1) { pointerAt.set(e.clientX, e.clientY); dragged = e.button !== 0 }
    else dragged = true
  })
  renderer.domElement.addEventListener('pointercancel', e => { pointers.delete(e.pointerId); dragged = true })
  renderer.domElement.addEventListener('pointerup', e => {
    pointers.delete(e.pointerId)
    if (dragged || pointers.size || pointerAt.distanceTo(mouse.set(e.clientX, e.clientY)) > 6) return
    const { width, height, left, top } = renderer.domElement.getBoundingClientRect()
    mouse.set((e.clientX - left) / width * 2 - 1, 1 - (e.clientY - top) / height * 2)
    picker.setFromCamera(mouse, camera)
    let room: Room | undefined, agent: Agent | undefined
    let distance = nearestSlab(picker.ray, floorY, visible)
    for (let i = 0; i < floorY.length; i++) {
      if (!visible[i]) continue
      for (const r of FLOORS[i].rooms) {
        const bounds = new T.Box3(new T.Vector3(r.x - 3.88, floorY[i] - .08, Math.min(r.door, r.side * 7.6)),
          new T.Vector3(r.x + 3.88, floorY[i] + .06, Math.max(r.door, r.side * 7.6)))
        if (!picker.ray.intersectBox(bounds, hit)) continue
        const d = camera.position.distanceTo(hit)
        if (d < distance) { distance = d; room = r }
      }
    }
    for (const p of population.pickables) {
      const human = p.agent.kind === 'nurse' || p.agent.kind === 'patient'
      if (p.center.y < -50 || !picker.ray.intersectSphere(new T.Sphere(p.center, human ? .55 : .48), hit)) continue
      const d = camera.position.distanceTo(hit)
      if (d < distance) { distance = d; agent = p.agent }
    }
    if (mode !== 'exterior' && agent) inspect({ agent })
    else if (mode !== 'exterior' && room) inspect({ room })
    else inspect()
  })

  function updateInspector() {
    if (!selection) return
    if ('agent' in selection) {
      const a = selection.agent
      byId('inspect-category').textContent = a.kind === 'nurse' || a.kind === 'patient' ? 'PERSONNEL & PATIENTS' : 'AUTONOMOUS FLEET'
      byId('inspect-title').textContent = a.name
      byId('inspect-detail').textContent = ROLE[a.kind]
      byId('inspect-status').textContent = a.activity
      byId('inspect-extra').textContent = a.kind === 'nurse' || a.kind === 'patient'
        ? FLOORS[Math.round(a.floor)].name
        : `${Math.round(a.battery)}% battery · ${a.completed} tasks completed`
      followButton.hidden = false
    } else {
      const r = selection.room, ward = sim.wards[r.id], theatre = sim.theatre[r.id]
      byId('inspect-category').textContent = `LEVEL ${FLOORS[r.floor].level} / DEPARTMENT`
      byId('inspect-title').textContent = r.name
      byId('inspect-detail').textContent = FLOORS[r.floor].name
      byId('inspect-status').textContent = sim.roomStatus(r.id)
      byId('inspect-extra').textContent = ward
        ? ward.patient ? `Patient ${ward.patient} · ${ward.deliveries} medication deliveries` : ward.reservation ? 'Reserved for an arriving patient' : 'Room sensors online'
        : theatre ? `${theatre.cases} procedures completed` : 'Connected to hospital operations'
      followButton.hidden = true
    }
  }

  function heightAt(y: number) {
    const i = Math.max(0, Math.min(floorY.length - 1, Math.floor(y)))
    return T.MathUtils.lerp(floorY[i], floorY[Math.min(i + 1, floorY.length - 1)], y - i)
  }

  let elapsed = 0, lastTime = performance.now(), nextReadout = 0, nextQuality = lastTime + 3000
  let frames = 0, frameTime = 0
  const followShift = new T.Vector3()
  renderer.setAnimationLoop(now => {
    const dt = Math.min((now - lastTime) / 1000, .1)
    lastTime = now
    frames++; frameTime += dt
    if (now > nextQuality) {
      const pixelRatio = renderer.getPixelRatio()
      if (frameTime / frames > .027 && pixelRatio > .85) renderer.setPixelRatio(Math.max(.85, pixelRatio - .15))
      nextQuality = now + 3500; frames = 0; frameTime = 0
    }
    if (!paused) {
      elapsed += dt * speeds[speed]
      while (elapsed >= STEP) { sim.step(); elapsed -= STEP }
    }
    const blend = 1 - Math.exp(-dt * 7)
    const alpha = paused ? 1 : elapsed / STEP
    const focusedFloor = follow ? Math.round(T.MathUtils.lerp(follow.previousFloor, follow.floor, alpha)) : floor
    plane.position.y = T.MathUtils.lerp(plane.position.y, mode === 'exploded' ? -8 : -5.75, blend)
    shadow.position.y = plane.position.y + .02
    grid.position.y = plane.position.y + .04
    floorVisuals.forEach((v, f) => {
      floorY[f] = T.MathUtils.lerp(floorY[f], floorHeight(f), blend)
      v.group.position.y = floorY[f]
      visible[f] = focusedFloor < 0 ? mode !== 'exterior' || f !== 0 : focusedFloor === f
      v.group.visible = visible[f]
      v.frontage.visible = mode === 'exterior'
      if (v.group.visible) setDoors(v, sim.doors)
    })
    roof.visible = mode === 'exterior'
    roof.position.y = floorY.at(-1)! + FLOOR_HEIGHT
    campus.group.visible = focusedFloor === 1 && !follow || (focusedFloor < 0 && mode !== 'exploded')
    campus.group.position.y = floorY[1]
    const shuttle = (sim.time + 32) % 150
    campus.ambulance.position.x = -7.45 + Math.max(0, 1 - shuttle / 16) * -17 + Math.max(0, Math.min(1, (shuttle - 90) / 20)) * 27
    for (const key of ['service', 'public'] as const) {
      const f = sim.lifts[key].floor, lift = lifts[key]
      lift.visible = mode !== 'exterior' && (focusedFloor < 0 || Math.round(f) === focusedFloor)
      lift.position.set(LIFT_X[key], heightAt(f) + .078, 0)
    }
    population.group.visible = mode !== 'exterior'
    if (population.group.visible) population.update(floorY, visible, alpha, sim.time)
    if (follow) {
      const anchor = population.pickables.find(p => p.agent === follow)!.center
      if (anchor.y > -50) {
        followShift.copy(anchor).sub(lastFollow)
        if (panning) { nextCamera.add(followShift); nextTarget.add(followShift) }
        else { camera.position.add(followShift); controls.target.add(followShift) }
        lastFollow.copy(anchor)
      } else stopFollow()
    }
    selectionMarker.visible = false
    if (selection && 'agent' in selection) {
      const a = selection.agent
      selectionMarker.visible = visible[Math.round(a.floor)] && a.journey !== 'away' && a.journey !== 'resting'
      selectionMarker.position.set(a.x, heightAt(a.floor) + .057, a.z)
    }
    if (panning) {
      controls.target.lerp(nextTarget, blend)
      camera.position.lerp(nextCamera, blend)
      if (camera.position.distanceToSquared(nextCamera) < .003) panning = false
    }
    controls.update()
    if (now >= nextReadout) {
      const minutes = (START_MINUTE + Math.floor(sim.time / 3)) % 1440
      byId('clock').textContent = `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
      updateInspector()
      nextReadout = now + 180
    }
    renderer.render(scene, camera)
  })
}

start().catch(error => {
  console.error(error)
  const node = byId('error')
  node.hidden = false
  node.textContent = 'This browser could not start the 3D hospital. Try a browser with WebGL 2 and hardware acceleration enabled.'
})
