import * as T from 'three'
import { FLOOR_DEPTH, FLOOR_WIDTH, FLOORS, LIFT_X, ROOM, type Room } from './layout.ts'

const box = new T.BoxGeometry()
const ball = new T.SphereGeometry(.5, 10, 7)
const drum = new T.CylinderGeometry(.5, .5, 1, 16)
const ring = new T.TorusGeometry(.7, .18, 10, 25)
const materials = new Map<string, T.MeshStandardMaterial>()
const glass = new T.MeshStandardMaterial({ color: '#8ab9c3', transparent: true, opacity: .25, depthWrite: false, roughness: .35 })

const white = '#f5f5e9', frame = '#dbe6e3', oak = '#c39971', steel = '#8b9e9f', charcoal = '#304650'
const teal = '#4a8580', navy = '#457085', cream = '#eadfc9', black = '#193d49', light = '#b9f5eb'

export class Batch {
  private entries = new Map<T.BufferGeometry, Map<T.Material, T.Matrix4[]>>()
  private dummy = new T.Object3D()

  add(x: number, y: number, z: number, w: number, h: number, d: number,
    color: string | T.Material, geometry: T.BufferGeometry = box, turn = 0, pitch = 0, roll = 0) {
    if (typeof color === 'string') {
      if (!materials.has(color)) materials.set(color, new T.MeshStandardMaterial({ color, roughness: .8 }))
      color = materials.get(color)!
    }
    if (!this.entries.has(geometry)) this.entries.set(geometry, new Map())
    const byMaterial = this.entries.get(geometry)!
    if (!byMaterial.has(color)) byMaterial.set(color, [])
    const o = this.dummy
    o.position.set(x, y, z); o.scale.set(w, h, d); o.rotation.set(pitch, turn, roll); o.updateMatrix()
    byMaterial.get(color)!.push(o.matrix.clone())
  }

  flush(target: T.Group) {
    for (const [geometry, byMaterial] of this.entries) {
      for (const [material, matrices] of byMaterial) {
        const mesh = new T.InstancedMesh(geometry, material, matrices.length)
        matrices.forEach((matrix, index) => mesh.setMatrixAt(index, matrix))
        if (material === glass) mesh.renderOrder = 2
        mesh.computeBoundingSphere()
        target.add(mesh)
      }
    }
  }
}

export function placard(value: string, bg: string, fg: string, w: number, h: number, border = false) {
  const c = document.createElement('canvas')
  c.height = 128
  c.width = Math.round(c.height * w / h)
  const g = c.getContext('2d')!
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, c.width, c.height) }
  if (border) { g.fillStyle = fg; g.fillRect(0, 0, 4, c.height) }
  g.font = '600 52px system-ui'
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = fg
  g.fillText(value, c.width * .5, c.height * .52, c.width - 16)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, transparent: !bg, side: T.DoubleSide }))
  return m
}

function tree(b: Batch, x: number, z: number, height = 2.3, y = 0) {
  b.add(x, y + height * .3, z, .16, height * .65, .16, oak, drum)
  const shades = ['#729773', '#82a780', '#9ab285']
  for (let i = 0; i < 4; i++) {
    const angle = i * 2.4
    b.add(x + Math.cos(angle) * .4, y + height * (.64 + .09 * i), z + Math.sin(angle) * .4,
      height * .72, height * .86, height * .71, shades[i % 3], ball)
  }
}

function planter(b: Batch, x: number, z: number, size = 1) {
  b.add(x, .18, z, .85 * size, .36, .85 * size, '#b6bbab', drum)
  b.add(x, .37, z, .71 * size, .04, .71 * size, '#6b6d55', drum)
  tree(b, x, z, 1.12 * size, .36)
}

function chair(b: Batch, x: number, z: number, color: string, dir = 1) {
  b.add(x, .14, z, .50, .28, .48, steel)
  b.add(x, .34, z, .57, .13, .55, color)
  b.add(x, .57, z + dir * .23, .57, .48, .13, color)
  for (const side of [-1, 1]) b.add(x + side * .29, .49, z, .08, .16, .5, oak)
}

function table(b: Batch, x: number, z: number, w = .85, d = .85) {
  b.add(x, .30, z, .16, .6, .16, steel, drum)
  b.add(x, .64, z, w, .11, d, oak, drum)
}

function desk(b: Batch, x: number, z: number, w: number, color = oak) {
  b.add(x, .48, z, w, .96, .7, color)
  b.add(x, 1, z, w + .12, .11, .83, white)
  b.add(x, .12, z, w - .08, .14, .72, charcoal)
  for (let i = 0; i < Math.max(1, Math.round(w / 1.25)); i++) {
    const cx = x - w / 2 + .42 + i * 1.1
    b.add(cx, 1.23, z - .09, .42, .28, .08, black)
    b.add(cx, 1.23, z - .137, .32, .20, .012, '#8fcaca')
    b.add(cx, 1.09, z - .09, .25, .06, .17, steel)
  }
}

function cabinet(b: Batch, x: number, z: number, w: number, h: number, color = frame) {
  b.add(x, h / 2, z, w, h, .58, color)
  b.add(x, h + .025, z, w + .09, .08, .7, white)
  for (const i of [-1, 1]) b.add(x + i * w * .18, h * .62, z + .302, .14, .023, .035, steel)
}

function monitor(b: Batch, x: number, z: number) {
  b.add(x, .73, z, .09, 1.46, .09, steel, drum)
  b.add(x, .09, z, .50, .14, .35, charcoal)
  b.add(x, 1.57, z, .63, .42, .16, white)
  b.add(x, 1.57, z + .086, .53, .32, .012, black)
  for (let i = 0; i < 6; i++) b.add(x - .19 + i * .074, 1.55 + (i === 3 ? .052 : 0), z + .094, .067, .024, .008, light)
}

export function bed(b: Batch, x: number, z: number, head: number, surgical = false) {
  for (const dx of [-.37, .37]) for (const dz of [-.73, .73]) b.add(x + dx, .13, z + dz, .12, .24, .24, charcoal, drum, 0, 0, Math.PI / 2)
  b.add(x, .29, z, .69, .18, 1.39, steel)
  b.add(x, .48, z, .25, .33, .57, frame)
  b.add(x, .64, z, 1.02, .18, 2.16, white)
  b.add(x, .77, z, .94, .16, 2.04, surgical ? '#577c7d' : '#e9ebe6')
  if (!surgical) {
    b.add(x, .91, z + head * .68, .78, .19, .44, '#ffffff', ball)
    b.add(x, .89, z - head * .32, .95, .11, 1.32, '#8daeb0')
    b.add(x, .955, z + head * .30, .94, .04, .14, '#bdd6d4')
    for (const dir of [-1, 1]) {
      b.add(x + dir * .51, 1.00, z + head * .08, .05, .07, .99, frame)
      for (const dz of [-.38, .40]) b.add(x + dir * .51, .88, z + dz, .05, .26, .07, steel)
      b.add(x, .88, z + dir * 1.04, 1.00, .43, .075, dir === head ? oak : white)
    }
  }
}

function ward(b: Batch, room: Room) {
  const { x, side } = room
  const z = side * 5.33
  bed(b, x - 1.65, z, side)
  monitor(b, x - 2.58, side * 6.1)
  cabinet(b, x - .4, side * 6.7, .74, .72)
  b.add(x - 1.8, 1.35, side * 7.38, 2.8, .55, .15, oak)
  b.add(x - 1.8, 1.46, side * 7.28, 1.96, .09, .08, white)
  b.add(x - 1.8, 1.35, side * 7.28, .73, .06, .03, steel)
  chair(b, x + 2.13, side * 6.02, '#b88367', side)
  table(b, x + 2.33, side * 5.15, .61, .61)
  b.add(x + 2.25, .018, side * 5.68, 2.12, .018, 2.65, '#e2cfb6')
  planter(b, x + 2.8, side * 7, .73)
  cabinet(b, x + 2.72, side * 2.74, .99, .91, oak)
}

function scanner(b: Batch, room: Room, color: string) {
  const { x, side } = room
  const z = side * 5.94
  const mz = room.id === 'mri' ? 1.1 : .6
  b.add(x, .15, z, 2.85, .30, 1.05, frame)
  b.add(x, 1.44, z, 1.67, 1.67, mz * 2, color, ring)
  b.add(x, 1.44, z - side * .38, 1.64, 1.64, .65, white, ring)
  b.add(x, .47, z - side * 1.26, .59, .71, 1.31, steel)
  b.add(x, .89, z - side * 1.37, .76, .19, 2.1, white)
  b.add(x, 1, z - side * 1.46, .62, .11, 1.64, '#668aa0')
  b.add(x + 1.19, 1.41, z - side * .36, .29, .32, .11, black)
  cabinet(b, x + 2.7, side * 6.35, 1.1, 1.1)
  monitor(b, x - 2.7, side * 5.95)
}

function theatre(b: Batch, room: Room) {
  const { x, side } = room
  const z = side * 5.2
  bed(b, x - .85, z, side, true)
  monitor(b, x - 2.75, z + side)
  b.add(x - .85, 2.78, z, .14, .6, .14, steel, drum)
  b.add(x - .48, 2.61, z, .83, .095, .13, frame)
  for (const dx of [-.53, .48]) {
    b.add(x - .47 + dx, 2.38, z, .64, .18, .58, frame, drum)
    for (let i = 0; i < 6; i++) {
      b.add(x - .47 + dx + Math.cos(i * Math.PI / 3) * .18, 2.27,
        z + Math.sin(i * Math.PI / 3) * .16, .10, .07, .10, light, drum)
    }
  }
  b.add(x + 1.69, .27, z, 1.01, .53, 1.05, white, drum)
  b.add(x + 1.7, .93, z, .28, 1.1, .26, steel, drum, 0, 0, -.44)
  b.add(x + 1.91, 1.36, z, .46, .45, .44, white, ball)
  b.add(x + 1.6, 1.65, z, .21, .91, .21, charcoal, drum, 0, 0, -.97)
  b.add(x + 1.24, 1.91, z, .29, .29, .30, white, ball)
  b.add(x + 1.0, 1.81, z, .16, .51, .17, frame, drum, 0, 0, 1.16)
  cabinet(b, x + 2.8, side * 6.78, 1.10, 1.48)
}

function supplies(b: Batch, room: Room, tall: boolean) {
  const { x, side, column } = room
  for (const row of [4.45, 6.57]) for (let i = 0; i < 3; i++) {
    const cx = x + (i - 1) * 1.86, cz = row * side
    const h = tall ? 1.92 : 1.22
    for (const edge of [-1, 1]) b.add(cx + edge * .73, h / 2, cz, .106, h, .71, steel)
    for (let tier = 0; tier < (tall ? 4 : 2); tier++) {
      const y = .22 + tier * .48
      b.add(cx, y, cz, 1.5, .075, .79, frame)
      for (let crate = 0; crate < 3; crate++) {
        const bin = ['#628e8a', '#ad9474', '#6a8b9a', '#a8b9a4'][(crate + tier + i + column) % 4]
        b.add(cx + (crate - 1) * .46, y + .17, cz, .37, .26, .57, bin)
        b.add(cx + (crate - 1) * .46, y + .21, cz + side * .293, .16, .055, .014, white)
      }
    }
  }
}

function lounge(b: Batch, room: Room, accent: string) {
  const { x, side } = room
  for (let i = 0; i < 3; i++) {
    chair(b, x + (i - 1) * .71 - 1.63, side * 5.43, accent, side)
    chair(b, x + (i - 1) * .71 + 1.63, side * 4.45, accent, -side)
  }
  table(b, x - 1.63, side * 4.46)
  table(b, x + 1.63, side * 5.49)
  planter(b, x + 2.8, side * 7.02)
  planter(b, x - 2.8, side * 6.61, .78)
}

function furnish(b: Batch, room: Room, accent: string) {
  const { id, x, side } = room
  if (id.startsWith('40')) { ward(b, room); return }
  if (id === 'orA' || id === 'orB') { theatre(b, room); return }
  if (id === 'ct' || id === 'mri') { scanner(b, room, accent); return }
  if (['emergency', 'triage', 'prep', 'preop', 'recovery', 'ultrasound'].includes(id)) {
    for (const dx of [-1.86, 1.62]) {
      bed(b, x + dx, side * 5.49, side, id === 'ultrasound')
      monitor(b, x + dx - .88, side * 6.34)
      if (dx < 0) {
        b.add(x + .02, 2.54, side * 5.6, .07, .07, 2.1, steel)
        for (let i = 0; i < 10; i++) b.add(x + (i % 2) * .07, 1.64, side * (5.8 + i * .13), .07, 1.7, .15, cream)
      }
    }
    cabinet(b, x + 2.6, side * 7.05, 1.26, .82)
    return
  }
  if (id === 'fleet') {
    for (const dx of [-2.6, -1.3, 0, 1.3, 2.6]) {
      b.add(x + dx, .1, side * 5.74, .93, .20, 1.2, charcoal)
      b.add(x + dx, .44, side * 6.15, .83, .88, .24, steel)
      b.add(x + dx, .63, side * 5.99, .22, .045, .043, light)
    }
    return
  }
  if (id === 'laundry') {
    for (let i = -2; i <= 2; i++) {
      const cx = x + i * 1.19
      b.add(cx, .73, side * 6.42, 1.02, 1.46, .96, frame)
      b.add(cx, .70, side * 5.9, .65, .09, .65, charcoal, drum, 0, Math.PI / 2)
      b.add(cx, .70, side * 5.85, .49, .04, .49, navy, drum, 0, Math.PI / 2)
    }
    desk(b, x, side * 4.34, 2.96, steel)
    return
  }
  if (['stores', 'receiving', 'sterile', 'staging'].includes(id)) { supplies(b, room, true); return }
  if (id === 'pharmacy' || id === 'lab') {
    desk(b, x, side * 4.57, 4.9, cream)
    for (const dx of [-2.3, 0, 2.3]) cabinet(b, x + dx, side * 6.87, 1.81, 1.9, frame)
    b.add(x + 1.69, 1.39, side * 4.57, .42, .56, .44, white)
    return
  }
  if (id === 'entrance') {
    planter(b, x + 2.35, side * 6.6, 1.26)
    planter(b, x - 2.35, side * 6.6, 1.26)
    b.add(x, .023, 6.9, 2.4, .030, 2.1, teal)
    return
  }
  if (id === 'cafe' || id === 'lounge') {
    lounge(b, room, id === 'cafe' ? '#b97e55' : '#8b9b74')
    return
  }
  desk(b, x, side * 4.4, id === 'reception' ? 5.35 : 4.55, id === 'nursing' ? '#89ac9e' : oak)
  for (const dx of [-1.15, 1.15]) chair(b, x + dx, side * 5.39, accent, side)
  cabinet(b, x - 2.2, side * 6.3, 1.7, .84)
  planter(b, x + 2.65, side * 6.2)
}

export interface FloorVisual {
  group: T.Group
  frontage: T.Group
  doors: Map<string, [T.Object3D, T.Object3D]>
}

export function buildFloor(index: number): FloorVisual {
  const f = FLOORS[index]
  const group = new T.Group(), frontage = new T.Group()
  const doors = new Map<string, [T.Object3D, T.Object3D]>()
  const b = new Batch(), fa = new Batch()
  b.add(0, -.21, 0, FLOOR_WIDTH, .40, FLOOR_DEPTH, '#c5d2d0')
  b.add(0, -.43, 0, FLOOR_WIDTH + .14, .09, FLOOR_DEPTH + .14, charcoal)
  b.add(0, -.19, 8.025, FLOOR_WIDTH + .025, .07, .07, f.color)
  b.add(15.53, -.19, 0, .07, .07, FLOOR_DEPTH, f.color)
  b.add(0, .006, 0, FLOOR_WIDTH - .08, .034, FLOOR_DEPTH - .15, '#e4e1d7')
  b.add(0, .03, 0, 30.58, .019, 3.08, ['#d6ded6', '#e9ddcd', '#d2dce1', '#dbd9e2', '#ccddda'][index])
  for (const side of [-1, 1]) {
    b.add(0, .043, side * 1.44, 24.05, .011, .055, f.color)
    b.add(0, .044, side * 7.49, 30, .02, .07, oak)
  }
  for (let x = -11; x < 12; x += 1.2) b.add(x, .048, 0, .54, .009, .021, '#b3c3bc')
  for (const room of f.rooms) {
    const { id, x, side, door } = room
    const wardRoom = id.startsWith('40')
    const dark = index === 0 ? '#d8ded5' : wardRoom ? '#ece2d4' : '#e7eae1'
    b.add(x, .024, side * 4.56, 7.76, .022, 5.75, dark)
    for (const dx of [-1, 1]) {
      b.add(x + dx * 2.43, .48, door, 2.87, .92, .15, white)
      b.add(x + dx * 2.43, .97, door, 2.87, .072, .21, oak)
      b.add(x + dx * .98, 1.03, door, .11, 2.04, .18, charcoal)
    }
    b.add(x, 2.07, door, 2.09, .155, .19, charcoal)
    b.add(x, 2.16, door, 2.05, .033, .225, f.color)
    b.add(x - 3.9, .62, side * 4.59, .145, 1.21, 6.02, white)
    b.add(x - 3.9, 1.25, side * 4.59, .192, .072, 6.03, oak)
    if (room.column === 2) b.add(x + 3.9, .63, side * 4.60, .16, 1.22, 6.04, white)
    const label = placard(` ${room.name.toUpperCase()} `, '#f2f2e9', '#244951', 2.55, .26, true)
    label.position.set(x - 2.2, 1.22, door - side * .11)
    if (side > 0) label.rotation.y = Math.PI
    group.add(label)
    if (id !== 'entrance' && id !== 'nursing') {
      const panels = [-1, 1].map(dir => {
        const piece = new T.Group(), batch = new Batch()
        batch.add(0, .99, 0, .93, 1.95, .028, glass)
        batch.add(dir * .43, .99, 0, .069, 1.96, .061, steel)
        batch.add(0, .64, 0, .91, .10, .065, frame)
        batch.flush(piece)
        piece.position.set(x + dir * .46, 0, door)
        group.add(piece)
        return piece
      }) as [T.Group, T.Group]
      doors.set(id, panels)
    }
    furnish(b, room, f.color)
  }
  for (const x of Object.values(LIFT_X)) {
    b.add(x, .051, 0, 2.45, .05, 2.89, '#829c9a')
    for (const side of [-1, 1]) {
      b.add(x, 1.37, side * 1.53, 2.62, 2.74, .16, charcoal)
      b.add(x, 1.37, side * 1.42, 1.83, 2.40, .057, '#afc3be')
      b.add(x + .02, 1.36, side * 1.38, .024, 2.40, .028, steel)
      b.add(x, 2.47, side * 1.37, .40, .14, .04, f.color)
    }
  }
  for (const x of [-15.1, -11.7, 11.7, 15.1]) {
    for (const z of [-7.67, 7.67]) {
      const target = z > 0 || x > 0 ? fa : b
      target.add(x, 1.60, z, .29, 3.20, .31, white)
    }
  }
  for (const z of [-7.81, 7.81]) {
    const target = z > 0 ? fa : b
    target.add(0, .22, z, 30.45, .45, .22, white)
    target.add(0, 2.92, z, 30.45, .23, .22, frame)
    for (let i = -10; i <= 10; i++) {
      if (index === 1 && z > 0 && Math.abs(i) <= 1) continue
      target.add(i * 1.48, 1.58, z, .065, 2.61, .125, white)
      target.add(i * 1.48 + .70, 1.53, z, 1.39, 2.42, .027, glass)
    }
  }
  for (const x of [-15.43, 15.43]) {
    const target = x > 0 ? fa : b
    target.add(x, .27, 0, .19, .53, 15.58, white)
    target.add(x, 2.92, 0, .20, .23, 15.58, frame)
    for (let i = -4; i <= 4; i++) {
      target.add(x, 1.58, i * 1.8, .11, 2.60, .076, frame)
      target.add(x, 1.58, i * 1.69, .025, 2.44, 1.60, glass)
    }
  }
  const number = placard(`${f.level}    /    ${f.name.toUpperCase()}`, '#25464d', '#eef7ed', 6.95, .43)
  number.position.set(11.71, -.31, 8.04)
  group.add(number)
  b.flush(group); fa.flush(frontage); group.add(frontage)
  return { group, frontage, doors }
}

export function setDoors(floor: FloorVisual, values: Record<string, number>) {
  for (const [id, [a, b]] of floor.doors) {
    const x = ROOM[id].x
    a.position.x = x - .46 - values[id] * .83
    b.position.x = x + .46 + values[id] * .83
  }
}

export function buildCampus() {
  const g = new T.Group(), b = new Batch()
  b.add(0, -.75, 1.6, 44, .64, 29, '#b6c3b1')
  b.add(0, -.26, 10.46, 39.6, .31, 6.7, '#ddd9c7')
  b.add(0, -.16, 15.0, 44, .25, 2.6, '#728784')
  b.add(0, -.02, 8.71, 4.8, .05, 2.12, '#e6ddcc')
  for (const x of [-13.0, -10.6, -8.2, 8.2, 10.6, 13.0, 17.2, -17.2]) {
    b.add(x, -.07, 10.6, 2.04, .24, 2.54, '#aabb9c')
    tree(b, x, 10.6, 2.81, .02)
  }
  for (const x of [-19, 19]) {
    b.add(x, -.22, .1, 4.17, .33, 15.85, '#acbd9f')
    for (let z = -6.4; z < 7.5; z += 3.2) tree(b, x + .7, z, 2.95, -.02)
  }
  for (let i = -8; i <= 8; i++) b.add(i * 2.62, -.026, 15.26, 1.17, .018, .05, '#d8dbcf')
  for (let i = -4; i <= 4; i++) b.add(i * .43, -.013, 15.26, .22, .019, 2.01, '#e4e6db')
  for (const x of [-3.21, 3.21]) b.add(x, 1.37, 9.87, .14, 2.76, .17, charcoal)
  b.add(0, 2.77, 9.1, 7.8, .16, 3.38, charcoal)
  b.add(0, 2.88, 9.1, 7.8, .14, 3.38, frame)
  b.add(0, 2.68, 10.73, 7.65, .035, .07, light)
  const welcome = placard('A T R I U M   /   E N T R A N C E', '#24474d', '#f8f5e7', 5.15, .32)
  welcome.position.set(0, 2.85, 10.81)
  g.add(welcome)
  const amb = new T.Group(), a = new Batch()
  a.add(0, .6, 0, 1.45, .81, 3.25, white)
  a.add(0, 1.28, -.40, 1.39, .67, 2.17, white)
  a.add(0, 1.35, .88, 1.34, .43, .63, '#54828c')
  a.add(0, 1.62, .4, 1.12, .12, .23, '#5dabba')
  for (const side of [-1, 1]) {
    a.add(side * .729, .68, -.12, .039, .17, 2.88, '#be704d')
    for (const z of [-.96, 1.03]) a.add(side * .67, .32, z, .55, .21, .55, charcoal, drum, 0, 0, Math.PI / 2)
    a.add(side * .70, 1.34, -.67, .05, .36, .42, '#b65f53')
    a.add(side * .73, 1.34, -.67, .05, .16, .62, '#b65f53')
  }
  a.flush(amb)
  amb.position.set(-7.45, -.10, 12.73)
  amb.rotation.y = Math.PI / 2
  g.add(amb)
  b.flush(g)
  return { group: g, ambulance: amb }
}

export function buildRoof() {
  const group = new T.Group(), b = new Batch()
  b.add(0, -.11, 0, 31.15, .28, 16.2, white)
  b.add(0, .02, 0, 30.45, .08, 15.45, '#aebcaa')
  for (const side of [-1, 1]) {
    b.add(side * 15.34, .25, 0, .36, .53, 15.9, frame)
    b.add(0, .25, side * 7.86, 30.74, .53, .37, frame)
  }
  for (const x of [-13, -9.5, -6, -2.5]) {
    b.add(x, .14, -3.05, 2.49, .31, 2.03, '#839671')
    b.add(x, .13, 3.05, 2.49, .31, 2.03, '#839671')
    tree(b, x, -3.05, 2.05, .27); tree(b, x, 3.05, 1.84, .27)
    b.add(x, .42, 5.74, 1.62, .17, .48, oak)
    b.add(x, .24, 5.74, .97, .37, .23, steel)
  }
  for (let i = 0; i < 3; i++) {
    b.add(3.1, .51, -4.94 + i * 1.11, 3.80, .15, .83, navy, box, 0, -.25)
    for (let j = -3; j <= 3; j++) b.add(3.1 + j * .51, .60, -4.94 + i * 1.11, .017, .015, .77, frame, box, 0, -.25)
  }
  const circle = new T.Mesh(new T.RingGeometry(3.01, 3.10, 48), new T.MeshBasicMaterial({ color: '#f4efe0', side: T.DoubleSide }))
  circle.position.set(9.52, .106, 1.75); circle.rotation.x = -Math.PI / 2; group.add(circle)
  b.add(9.52, .097, 1.75, 7.01, .08, 7.01, '#526d6b')
  for (const dx of [-.53, .53]) b.add(9.52 + dx, .145, 1.75, .15, .022, 1.85, white)
  b.add(9.52, .145, 1.75, 1.18, .022, .16, white)
  b.flush(group)
  return group
}
