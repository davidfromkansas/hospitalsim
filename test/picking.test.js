import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Ray, Vector3 } from 'three'
import { nearestSlab } from '../src/picking.ts'

test('opaque visible slabs intercept selections beneath them, but hidden slabs do not', () => {
  const ray = new Ray(new Vector3(0, 10, 5), new Vector3(0, -1, 0))
  const candidate = ray.origin.distanceTo(new Vector3(0, 1, 5))
  assert(nearestSlab(ray, [0, 3.7], [true, true]) < candidate)
  assert(nearestSlab(ray, [0, 3.7], [true, false]) > candidate)
  const outside = new Ray(new Vector3(20, 10, 5), ray.direction)
  assert.equal(nearestSlab(outside, [0, 3.7], [true, true]), Infinity)
})
