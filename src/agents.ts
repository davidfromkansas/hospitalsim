import * as T from 'three'
import { ROOM } from './layout.ts'
import { KINDS, type Agent, type Kind } from './simulation.ts'

const box = new T.BoxGeometry(), sphere = new T.SphereGeometry(.5, 13, 9), cylinder = new T.CylinderGeometry(.5, .5, 1, 15)
const accent: Record<Kind, string> = {
  med: '#4b9a8d', linen: '#cc9a57', clean: '#749389', supply: '#657fa8', nurse: '#438778', patient: '#cc8c76',
}
const skin = ['#b78764', '#91644c', '#dcad83', '#d9a789', '#a87964']
interface Part { geo: T.BufferGeometry; color: string; at: number[]; size: number[]; roll?: number; swing?: number; skin?: boolean }
const part = (geo: T.BufferGeometry, color: string, at: number[], size: number[], roll?: number, swing?: number): Part =>
  ({ geo, color, at, size, roll, swing })

function components(kind: Kind) {
  const c = accent[kind]
  if (kind === 'nurse' || kind === 'patient') {
    const items: Part[] = [
      { ...part(sphere, '#d7aa90', [0, 1.48, 0], [.27, .33, .27]), skin: true },
      part(sphere, '#524840', [0, 1.57, -.037], [.276, .19, .263]),
      part(sphere, c, [0, 1.06, 0], [.46, .56, .27]),
      part(sphere, '#4b666c', [0, .80, 0], [.39, .27, .26]),
    ]
    for (const d of [-1, 1]) {
      items.push(
        part(sphere, c, [d * .221, 1.03, 0], [.14, .42, .14], d * .17, d),
        { ...part(sphere, '#d7aa90', [d * .265, .81, 0], [.11, .29, .11], d * .13, d), skin: true },
        part(sphere, '#4b666c', [d * .112, .45, 0], [.17, .73, .17], 0, -d),
        part(sphere, '#e8e8df', [d * .112, .10, .044], [.16, .14, .26], 0, -d),
      )
    }
    if (kind === 'nurse') items.push(part(box, '#e3eee5', [.118, 1.19, .122], [.11, .087, .023]))
    return items
  }
  const cleaning = kind === 'clean'
  const h = cleaning ? .48 : kind === 'linen' ? .85 : .71
  const w = cleaning ? .74 : .60
  const items = [
    part(box, '#344951', [0, .146, 0], [w + .035, .16, .79]),
    part(cleaning ? cylinder : box, '#eff4ec', [0, h * .55 + .10, 0], [w, h * .78, .77]),
    part(cleaning ? cylinder : box, c, [0, h + .012, 0], [w - .035, .13, .72]),
    part(box, '#34555b', [0, h * .75 + .14, .39], [.31, .15, .03]),
    part(box, '#a8eee2', [0, h * .78 + .15, .408], [.17, .043, .012]),
    part(sphere, '#3a4d54', [.16, h + .099, -.18], [.17, .12, .17]),
  ]
  if (!cleaning) {
    for (const dy of [.32, .51]) items.push(part(box, '#90a6a2', [0, dy, .385], [w * .83, .022, .028]))
  }
  for (const d of [-1, 1]) for (const z of [-.24, .24]) {
    items.push(part(cylinder, '#253942', [d * w * .49, .16, z], [.23, .09, .23], Math.PI / 2))
  }
  return items
}

export class Population {
  readonly group = new T.Group()
  readonly pickables: { agent: Agent; center: T.Vector3 }[] = []
  private models: { people: Agent[]; parts: { spec: Part; mesh: T.InstancedMesh }[] }[]
  private base = new T.Object3D()
  private local = new T.Object3D()
  private matrix = new T.Matrix4()
  private tint = new T.Color()

  constructor(agents: Agent[]) {
    this.models = KINDS.map(kind => {
      const people = agents.filter(a => a.kind === kind)
      const parts = components(kind).map(spec => {
        const mesh = new T.InstancedMesh(spec.geo, new T.MeshStandardMaterial({ color: spec.color, roughness: .76 }), people.length)
        mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
        mesh.frustumCulled = false
        if (spec.skin) {
          mesh.material.color.set('#ffffff')
          people.forEach((_, i) => mesh.setColorAt(i, this.tint.set(skin[i % skin.length])))
        }
        this.group.add(mesh)
        return { spec, mesh }
      })
      return { people, parts }
    })
    for (const agent of agents) this.pickables.push({ agent, center: new T.Vector3() })
  }

  update(heights: number[], visible: boolean[], alpha: number, time: number) {
    const base = this.base, local = this.local
    let cursor = 0
    for (const { people, parts } of this.models) {
      for (const [i, a] of people.entries()) {
        const pick = this.pickables.find(p => p.agent === a)!
        const y = T.MathUtils.lerp(a.previousFloor, a.floor, alpha)
        const f = Math.max(0, Math.min(heights.length - 1, Math.floor(y)))
        const worldY = T.MathUtils.lerp(heights[f], heights[Math.min(f + 1, heights.length - 1)], y - f)
        const on = a.journey !== 'away' && visible[Math.round(y)]
        const resting = a.journey === 'resting' && a.ward
        const walk = a.velocity > .15 && (a.kind === 'nurse' || a.kind === 'patient')
        base.position.set(T.MathUtils.lerp(a.previousX, a.x, alpha), worldY + .027, T.MathUtils.lerp(a.previousZ, a.z, alpha))
        base.rotation.set(0, a.heading, 0)
        base.scale.setScalar(on ? 1 : 0)
        if (resting) {
          const r = ROOM[resting]
          base.position.set(r.x - 1.65, worldY + 1.04, r.side * 4.50)
          base.rotation.set(Math.PI / 2, 0, 0, 'YXZ')
          base.rotation.y = r.side > 0 ? 0 : Math.PI
          base.scale.setScalar(on ? .94 : 0)
        }
        base.updateMatrix()
        pick.center.copy(base.position)
        pick.center.y += resting ? 0 : a.kind === 'nurse' || a.kind === 'patient' ? .90 : .42
        if (!on) pick.center.y = -999
        const stride = walk ? Math.sin(time * 11.8 + cursor * 1.7) * .14 : 0
        for (const { spec, mesh } of parts) {
          local.position.set(spec.at[0], spec.at[1], spec.at[2] + stride * (spec.swing ?? 0))
          local.rotation.set(stride * (spec.swing ?? 0) * -1.9, 0, spec.roll ?? 0)
          local.scale.set(spec.size[0], spec.size[1], spec.size[2])
          local.updateMatrix()
          this.matrix.multiplyMatrices(base.matrix, local.matrix)
          mesh.setMatrixAt(i, this.matrix)
        }
        cursor++
      }
      for (const { mesh } of parts) mesh.instanceMatrix.needsUpdate = true
    }
  }
}
