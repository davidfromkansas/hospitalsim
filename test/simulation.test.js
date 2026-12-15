import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Hospital } from '../src/simulation.ts'

test('pharmacy, robots, a service elevator and clinical staff serve occupied rooms', () => {
  const h = new Hospital()
  let rodeBetweenFloors = false
  let handoff = false
  for (let i = 0; i < 1800; i++) {
    h.step()
    rodeBetweenFloors ||= h.agents.some(a => a.kind === 'med' && a.lift === 'service' && a.floor % 1 !== 0)
    handoff ||= h.agents.some(a => a.activity === 'Handing off to clinical staff')
  }
  assert(rodeBetweenFloors)
  assert(handoff)
  assert(h.wards['401'].deliveries > 0)
  assert(h.agents.some(a => a.kind === 'nurse' && a.completed > 0))
})

test('discharge, turnover, clinical lift and admission form a recurring loop', () => {
  const h = new Hospital()
  const sequence = new Set()
  let clinicalRide = false
  for (let i = 0; i < 7200; i++) {
    h.step()
    sequence.add(h.wards['401'].state)
    clinicalRide ||= h.agents.some(a => a.kind === 'patient' && a.lift === 'public' && a.floor % 1 !== 0)
  }
  assert.deepEqual([...sequence], ['Occupied', 'Vacant · soiled', 'Cleaning', 'Awaiting fresh linen', 'Restocking', 'Ready'])
  assert(clinicalRide)
  assert(h.theatre.orA.cases > 1)
  assert(h.events.some(e => e.text.includes('admitted')))
  assert(h.tasks.length < 35)
  assert(h.events.length <= 40)
  assert(h.agents.every(a => Number.isFinite(a.floor + a.x + a.z)))
})
