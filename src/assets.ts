import { Group, Mesh, type BufferGeometry, type Material, type Matrix4 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

const models = ['Bed', 'BedLinen', 'IVPole', 'Monitor', 'BedsideTable', 'Wheelchair', 'OperatingTable',
  'SurgicalLamp', 'SurgicalRobot', 'MRI', 'CT', 'NurseStation', 'MedCourier', 'MedHatch', 'MedTray',
  'LinenAMR', 'SupplyAMR', 'CleaningRobot', 'Elevator', 'SlidingDoor'] as const
export type Model = typeof models[number]
export interface AssetPart { geometry: BufferGeometry; material: Material; matrix: Matrix4 }
export type Assets = Record<Model, AssetPart[]>

export async function loadAssets(): Promise<Assets> {
  const embedded = document.querySelector<HTMLMetaElement>('meta[name="atrium-asset-kit"]')?.content
  const { scene } = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
    .loadAsync(embedded ?? new URL('assets/atrium.glb', document.baseURI).href)
  scene.updateMatrixWorld(true)
  return Object.fromEntries(models.map(model => {
    const root = scene.getObjectByName(model)
    if (!root) throw new Error(`Atrium equipment kit is missing ${model}`)
    const parts: AssetPart[] = []
    root.traverse(object => {
      if (object instanceof Mesh && !Array.isArray(object.material)) {
        parts.push({ geometry: object.geometry, material: object.material, matrix: object.matrixWorld.clone() })
      }
    })
    return [model, parts]
  })) as Assets
}

export function assetObject(parts: AssetPart[]) {
  const group = new Group()
  for (const part of parts) {
    const mesh = new Mesh(part.geometry, part.material)
    mesh.matrix.copy(part.matrix)
    mesh.matrixAutoUpdate = false
    group.add(mesh)
  }
  return group
}
