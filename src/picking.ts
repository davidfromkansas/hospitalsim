import { Box3, Vector3, type Ray } from 'three'
import { FLOOR_DEPTH, FLOOR_WIDTH } from './layout.ts'

const slab = new Box3()
const contact = new Vector3()

export function nearestSlab(ray: Ray, heights: number[], visible: boolean[]) {
  let distance = Infinity
  for (let i = 0; i < heights.length; i++) {
    if (!visible[i]) continue
    const y = heights[i]
    slab.min.set(-FLOOR_WIDTH / 2, y - .475, -FLOOR_DEPTH / 2)
    slab.max.set(FLOOR_WIDTH / 2, y + .023, FLOOR_DEPTH / 2)
    if (ray.intersectBox(slab, contact)) distance = Math.min(distance, ray.origin.distanceTo(contact))
  }
  return distance
}
