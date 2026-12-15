import { ENTRY, LIFT_X, ROOM, WARDS, type Place } from './layout.ts'

export const STEP = 0.1
export const START_MINUTE = 8 * 60 + 24
export const KINDS = ['med', 'linen', 'clean', 'supply', 'nurse', 'patient'] as const
export type Kind = typeof KINDS[number]
export const ROLE: Record<Kind, string> = {
  med: 'Medication courier', linen: 'Linen transport', clean: 'Environmental services',
  supply: 'Supply courier', nurse: 'Clinical staff', patient: 'Patient',
}

type RoomState = 'Occupied' | 'Vacant · soiled' | 'Cleaning' | 'Awaiting fresh linen' | 'Restocking' | 'Ready'
type ORState = 'Awaiting case cart' | 'Preparing theatre' | 'Procedure in progress' | 'Recovering patient' | 'Turnover'
type Job = 'medication' | 'soiled linen' | 'clean room' | 'fresh linen' | 'restock' | 'case cart' | 'reset theatre' | 'bedside check'
type Stock = 'medication' | 'fresh linen' | 'restock' | 'case cart'
type Point = Place & { room?: string; lift?: true }
interface Task {
  id: number
  job: Job
  role: Kind
  target: string
  from: string
  to: string
  priority: number
  ready: number
  stage: 'pickup' | 'delivery' | 'handoff' | 'complete'
  stock?: Stock
  subject?: string
}
interface Ward {
  state: RoomState
  patient?: string
  reservation?: string
  medAt: number
  dischargeAt: number
  deliveries: number
}
interface Theatre { state: ORState; due: number; cases: number }
export interface Agent {
  id: string
  kind: Kind
  name: string
  x: number
  z: number
  floor: number
  previousX: number
  previousZ: number
  previousFloor: number
  heading: number
  velocity: number
  activity: string
  battery: number
  completed: number
  route: Point[]
  at: Point
  goal: Point
  delay: number
  job?: Task
  lift?: keyof typeof LIFT_X
  journey?: 'arrival' | 'triage' | 'imaging' | 'admission' | 'resting' | 'leaving' | 'away'
  ward?: string
}
interface Lift {
  floor: number
  destination: number
  doors: number
  riders: Agent[]
  queue: { agent: Agent; priority: number }[]
}
const taskRole: Record<Job, Kind> = {
  medication: 'med', 'soiled linen': 'linen', 'clean room': 'clean', 'fresh linen': 'linen',
  restock: 'supply', 'case cart': 'supply', 'reset theatre': 'clean', 'bedside check': 'nurse',
}
const loadTime: Record<Job, number> = {
  medication: 2, 'soiled linen': 3, 'clean room': 0, 'fresh linen': 3,
  restock: 2, 'case cart': 3, 'reset theatre': 0, 'bedside check': 0,
}
const serviceTime: Record<Job, number> = {
  medication: 3, 'soiled linen': 2, 'clean room': 9, 'fresh linen': 4,
  restock: 3, 'case cart': 5, 'reset theatre': 7, 'bedside check': 7,
}
const roomPoint = (id: string): Point => ({ ...ROOM[id], room: id })
const entry = () => ({ ...ENTRY, room: 'entrance' })
const isHuman = (a: Agent) => a.kind === 'nurse' || a.kind === 'patient'
const clamp = (x: number, min: number, max: number) => Math.min(max, Math.max(x, min))

export class Hospital {
  time = 0
  agents: Agent[] = []
  tasks: Task[] = []
  wards: Record<string, Ward> = {}
  theatre: Record<string, Theatre> = {}
  doors: Record<string, number> = {}
  lifts: Record<keyof typeof LIFT_X, Lift>
  events: { time: number; text: string }[] = []
  inventory: Record<Stock, number> = { medication: 18, 'fresh linen': 14, restock: 16, 'case cart': 12 }
  private next = 0
  private replenishment = 65
  private seed = 1907

  constructor() {
    const lift = (): Lift => ({ floor: 1, destination: 1, doors: 0, riders: [], queue: [] })
    this.lifts = { service: lift(), public: lift() }
    Object.keys(ROOM).forEach(id => { this.doors[id] = 0 })
    WARDS.forEach((room, i) => {
      const a = i < 4 ? this.spawn('patient', room.id) : undefined
      if (a) { a.journey = 'resting'; a.ward = room.id }
      this.wards[room.id] = {
        state: a ? 'Occupied' : 'Ready', patient: a?.id, medAt: 4 + 11 * i,
        dischargeAt: 19 + 20 * i, deliveries: 0,
      }
    })
    this.theatre = {
      orA: { state: 'Awaiting case cart', due: 3, cases: 0 },
      orB: { state: 'Awaiting case cart', due: 26, cases: 0 },
    }
    const fleet: Partial<Record<Kind, string[]>> = {
      med: ['pharmacy', 'triage', 'nursing', 'fleet', 'pharmacy', 'nursing'],
      linen: ['laundry', 'fleet', 'nursing', 'laundry', 'stores', 'staff'],
      clean: ['reception', 'fleet', 'staff', 'nursing', 'control', 'receiving'],
      supply: ['sterile', 'stores', 'staging', 'lab', 'fleet', 'nursing'],
      nurse: ['triage', 'reception', 'prep', 'control', 'preop', 'recovery', 'staff', 'nursing', 'nursing', 'nursing'],
    }
    for (const kind of KINDS) {
      fleet[kind]?.forEach((home, i) => {
        const a = this.spawn(kind, home)
        a.x += (i % 3 - 1) * .7
        a.previousX = a.x
        a.delay = this.random() * 5
      })
    }
    for (let i = 0; i < 6; i++) {
      const a = this.spawn('patient', 'entrance')
      a.journey = 'away'
      a.delay = i * 15 + 2
    }
    this.log('Day shift · hospital operating')
  }

  private random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }

  private spawn(kind: Kind, id: string): Agent {
    const p = roomPoint(id)
    const n = this.agents.filter(x => x.kind === kind).length + 1
    const code: Record<Kind, string> = { med: 'M', linen: 'L', clean: 'E', supply: 'S', nurse: 'RN', patient: 'P' }
    const uid = `${code[kind]}-${String(n).padStart(2, '0')}`
    const a: Agent = {
      x: p.x, z: p.z, floor: p.floor, id: uid, name: uid, kind, previousX: p.x, previousZ: p.z, previousFloor: p.floor,
      heading: p.z < 0 ? 0 : Math.PI, velocity: 0, battery: 84 + this.random() * 16,
      activity: kind === 'nurse' ? 'At clinical station' : 'Standby', completed: 0,
      route: [], at: p, goal: p, delay: 0,
    }
    this.agents.push(a)
    return a
  }

  private log(text: string) {
    this.events.unshift({ time: this.time, text })
    if (this.events.length > 40) this.events.pop()
  }

  private request(job: Job, target: string, from: string, to: string, priority: number, wait = 0, stock?: Stock, subject?: string) {
    if (this.tasks.some(t => t.job === job && t.target === target && t.subject === subject)) return
    this.tasks.push({ id: ++this.next, job, role: taskRole[job], target, from, to, priority,
      ready: this.time + wait, stage: 'pickup', stock, subject })
  }

  private travel(a: Agent, target: Point) {
    const floor = Math.round(a.floor)
    const lift = isHuman(a) ? 'public' : 'service'
    const points: Point[] = []
    a.goal = target
    if (a.at.room !== target.room || a.at.z !== target.z) {
      if (a.at.room) points.push({ floor, x: a.at.x, z: 0, room: a.at.room })
      if (target.floor !== floor) points.push({ floor, x: LIFT_X[lift], z: 0, lift: true })
      points.push({ floor: target.floor, x: target.x, z: 0 }, target)
    }
    a.route = points
  }

  private go(a: Agent, p: Point, activity: string) {
    this.travel(a, p)
    a.activity = activity
    a.delay = 0
  }

  private dispatch() {
    const assigned = new Set(this.agents.flatMap(a => a.job ? [a.job.id] : []))
    const pending = this.tasks.filter(t => t.ready <= this.time && !assigned.has(t.id))
      .sort((a, b) => b.priority - a.priority || a.id - b.id)
    for (const t of pending) {
      if (t.stock && this.inventory[t.stock] <= 0) continue
      const src = ROOM[t.from]
      const available = this.agents.filter(a => a.kind === t.role && !a.job && !a.route.length && !a.lift && a.battery > 15)
      const distance = (a: Agent) => 20 * Math.abs(a.floor - src.floor) + Math.hypot(a.x - src.x, a.z - src.z)
      available.sort((a, b) => distance(a) - distance(b))
      const a = available[0]
      if (!a) continue
      if (t.stock) this.inventory[t.stock]--
      a.job = t
      this.go(a, roomPoint(t.from), t.from === t.to ? `Responding · ${t.job}` : `Collecting · ${t.job}`)
    }
  }

  private sense() {
    if (this.time >= this.replenishment) {
      this.replenishment += 65
      for (const item of Object.keys(this.inventory) as Stock[]) this.inventory[item] = Math.min(20, this.inventory[item] + 8)
    }
    for (const [id, w] of Object.entries(this.wards)) {
      if (w.state !== 'Occupied') continue
      const medPending = this.tasks.some(t => t.target === id && t.job === 'medication')
      const bedsidePending = this.tasks.some(t => t.target === id && t.job === 'bedside check')
      if (this.time >= w.dischargeAt && !medPending && !bedsidePending) {
        const a = this.agents.find(a => a.id === w.patient)
        if (!a) continue
        w.state = 'Vacant · soiled'
        delete w.patient
        a.journey = 'leaving'
        this.go(a, entry(), 'Discharged · heading to exit')
        this.request('soiled linen', id, id, 'laundry', 4, 3)
        this.log(`Room ${id} · discharge triggered turnover`)
      } else if (this.time >= w.medAt && !medPending && this.time < w.dischargeAt) {
        w.medAt = this.time + 48
        this.request('medication', id, 'pharmacy', id, 9, 2, 'medication')
        this.log(`Pharmacy preparing the dose for ${id}`)
      }
    }
    for (const [id, or] of Object.entries(this.theatre)) {
      if (or.due > this.time) continue
      if (or.state === 'Awaiting case cart') {
        this.request('case cart', id, 'sterile', id, 8, 2, 'case cart')
        or.due = Infinity
      } else if (or.state === 'Preparing theatre') {
        or.state = 'Procedure in progress'
        or.due = this.time + 32
        this.log(`${ROOM[id].name} · team cleared to begin`)
      } else if (or.state === 'Procedure in progress') {
        or.state = 'Recovering patient'
        or.due = this.time + 10
        or.cases++
        this.request('bedside check', 'recovery', 'recovery', 'recovery', 7, 0, undefined, `${id}-case-${or.cases}`)
        this.log(`${ROOM[id].name} · recovery team alerted`)
      } else if (or.state === 'Recovering patient') {
        or.state = 'Turnover'
        or.due = Infinity
        this.request('reset theatre', id, id, id, 6)
      }
    }
  }

  private arriveTask(a: Agent, t: Task) {
    if (t.stage === 'pickup') {
      t.stage = 'delivery'
      a.delay = loadTime[t.job]
      a.activity = a.delay ? `Loading · ${t.job}` : `At ${ROOM[t.from].name}`
      if (t.job === 'clean room') this.wards[t.target].state = 'Cleaning'
    } else if (t.stage === 'delivery') {
      t.stage = 'handoff'
      this.travel(a, roomPoint(t.to))
      a.activity = `En route · ${t.job}`
    } else if (t.stage === 'handoff') {
      t.stage = 'complete'
      a.delay = serviceTime[t.job]
      a.activity = t.job === 'medication' ? 'Handing off to clinical staff'
        : t.job === 'bedside check' ? 'Attending at bedside' : `Working · ${t.job}`
    } else {
      if (t.job === 'medication' && this.wards[t.target]) this.wards[t.target].deliveries++
      if (t.job === 'medication') this.request('bedside check', t.target, t.target, t.target, 6, 0, undefined, this.wards[t.target]?.patient)
      if (t.job === 'soiled linen') this.request('clean room', t.target, t.target, t.target, 7)
      if (t.job === 'clean room') {
        this.wards[t.target].state = 'Awaiting fresh linen'
        this.request('fresh linen', t.target, 'laundry', t.target, 7, 0, 'fresh linen')
      }
      if (t.job === 'fresh linen') {
        this.wards[t.target].state = 'Restocking'
        this.request('restock', t.target, 'stores', t.target, 7, 0, 'restock')
      }
      if (t.job === 'restock') this.wards[t.target].state = 'Ready'
      if (t.job === 'case cart') {
        this.theatre[t.target].state = 'Preparing theatre'
        this.theatre[t.target].due = this.time + 10
      }
      if (t.job === 'reset theatre') {
        this.theatre[t.target].state = 'Awaiting case cart'
        this.theatre[t.target].due = this.time + 14
      }
      this.log(`${a.id} · ${t.job} complete · ${ROOM[t.target].name}`)
      this.tasks = this.tasks.filter(task => task !== t)
      delete a.job
      a.completed++
      a.delay = 2
      a.activity = 'Available'
    }
  }

  private arrivePatient(a: Agent) {
    switch (a.journey) {
      case 'away':
        Object.assign(a, ENTRY, { previousX: ENTRY.x, previousZ: ENTRY.z, previousFloor: ENTRY.floor, at: entry() })
        a.journey = 'arrival'
        this.go(a, roomPoint('reception'), 'Arriving · reception')
        break
      case 'arrival':
        a.journey = 'triage'
        this.go(a, roomPoint('triage'), 'Checking in · triage')
        break
      case 'triage':
        this.request('bedside check', 'triage', 'triage', 'triage', 5, 0, undefined, a.id)
        a.journey = 'imaging'
        this.go(a, roomPoint('prep'), 'Going to diagnostic imaging')
        a.delay = 7
        break
      case 'imaging': {
        const ward = WARDS.find(({ id }) => this.wards[id].state === 'Ready' && !this.wards[id].reservation)
        if (!ward) { a.activity = 'Waiting for a prepared bed'; a.delay = 7; break }
        this.wards[ward.id].reservation = a.id
        a.ward = ward.id
        a.journey = 'admission'
        this.go(a, roomPoint(ward.id), `Admitting · Room ${ward.id}`)
        a.delay = 5
        break
      }
      case 'admission': {
        const w = this.wards[a.ward!]
        Object.assign(w, { patient: a.id, state: 'Occupied', medAt: this.time + 8, dischargeAt: this.time + 68 })
        delete w.reservation
        a.journey = 'resting'
        a.activity = 'Resting · admitted'
        this.log(`${a.id} admitted to Room ${a.ward}`)
        break
      }
      case 'leaving':
        a.journey = 'away'
        a.activity = 'Off campus'
        a.delay = 45 + this.random() * 50
        break
    }
  }

  private move(a: Agent) {
    if (a.lift) return
    if (a.delay > 0) { a.delay -= STEP; a.velocity = 0; return }
    const p = a.route[0]
    if (!p) {
      a.velocity = 0
      if (a.job) { this.arriveTask(a, a.job); return }
      if (a.kind === 'patient') { this.arrivePatient(a); return }
      if (a.battery <= 15 && a.at.room !== 'fleet') this.go(a, roomPoint('fleet'), 'Returning to charge')
      else if (a.at.room === 'fleet' && a.battery < 99) {
        a.activity = 'Charging at dock'
        a.battery = Math.min(100, a.battery + STEP * 5)
      } else if (a.kind === 'nurse') {
        const rounds = [['fleet', 'stores'], ['reception', 'triage', 'emergency'], ['prep', 'control', 'lab'],
          ['preop', 'staff', 'recovery'], ['nursing', '401', '402', '403', '404', '405']]
        const options = rounds[a.floor]
        const id = options[Math.floor(this.random() * options.length)]
        this.go(a, roomPoint(id), 'Making clinical rounds')
        a.delay = 3 + this.random() * 8
      }
      return
    }
    const dx = p.x - a.x
    const dz = p.z - a.z
    const dist = Math.hypot(dx, dz)
    if (p.room && Math.abs(Math.abs(a.z) - Math.abs(ROOM[p.room].door)) < 1.3) {
      this.doors[p.room] = 1
    }
    if (dist < .035) {
      a.x = p.x; a.z = p.z; a.route.shift(); a.at = p
      if (p.lift) {
        const key = isHuman(a) ? 'public' : 'service'
        a.lift = key
        a.velocity = 0
        this.lifts[key].queue.push({ agent: a, priority: a.job?.priority ?? 5 })
        a.activity = key === 'public' ? 'Waiting for clinical elevator' : 'Waiting for service elevator'
      }
      return
    }
    const bearing = Math.atan2(dx, dz)
    const turn = Math.atan2(Math.sin(bearing - a.heading), Math.cos(bearing - a.heading))
    a.heading += clamp(turn, -STEP * 7, STEP * 7)
    const target = Math.min(isHuman(a) ? 1.85 : 2.5, Math.sqrt(dist * 7))
    a.velocity += clamp(target - a.velocity, -STEP * 4, STEP * 4)
    const s = Math.min(dist, STEP * a.velocity * (Math.abs(turn) > .7 ? .42 : 1))
    a.x += dx / dist * s; a.z += dz / dist * s
    if (!isHuman(a)) a.battery = Math.max(0, a.battery - STEP * .11)
  }

  private updateLift(key: keyof typeof LIFT_X) {
    const l = this.lifts[key]
    const delta = l.destination - l.floor
    if (Math.abs(delta) > .001) {
      l.floor += Math.sign(delta) * Math.min(Math.abs(delta), STEP * .68)
      for (const a of l.riders) a.floor = l.floor
      return
    }
    l.floor = l.destination
    if (l.doors > 0) { l.doors -= STEP; return }
    if (l.riders.length) {
      l.doors = 1.5
      for (const a of l.riders) {
        a.floor = l.destination
        a.delay = 1
        delete a.lift
        a.activity = a.job ? `En route · ${a.job.job}` : `Walking · ${ROOM[a.goal.room!].name}`
      }
      l.riders = []
      return
    }
    if (!l.queue.length) return
    l.queue.sort((a, b) => b.priority - a.priority)
    const first = l.queue[0].agent
    if (l.floor !== first.floor) { l.destination = first.floor; return }
    const going = first.goal.floor
    l.riders = l.queue.filter(({ agent }) => agent.floor === l.floor && agent.goal.floor === going)
      .slice(0, 4).map(({ agent }) => agent)
    l.queue = l.queue.filter(({ agent }) => !l.riders.includes(agent))
    for (const a of l.riders) a.activity = key === 'public' ? 'Riding clinical elevator' : 'Riding service elevator'
    l.destination = going
  }

  step() {
    this.time += STEP
    for (const a of this.agents) {
      a.previousFloor = a.floor
      a.previousX = a.x
      a.previousZ = a.z
    }
    for (const id of Object.keys(this.doors)) this.doors[id] = Math.max(0, this.doors[id] - STEP * .75)
    this.sense()
    this.dispatch()
    this.updateLift('public')
    this.updateLift('service')
    for (const a of this.agents) this.move(a)
  }

  roomStatus(id: string) {
    return this.wards[id]?.state ?? this.theatre[id]?.state ?? (this.doors[id] > .3 ? 'Door open' : 'Operational')
  }
}
