export const FLOOR_HEIGHT = 3.7
export const FLOOR_WIDTH = 31
export const FLOOR_DEPTH = 16
export const LIFT_X = { service: -13.4, public: 13.4 }
export const DOOR_Z = 1.65

const bands = [
  { name: 'Central logistics', level: 'B1', color: '#448b79', rooms: [
    ['Laundry', 'laundry'], ['Central pharmacy', 'pharmacy'], ['Sterile processing', 'sterile'],
    ['Fleet charging', 'fleet'], ['Central stores', 'stores'], ['Service receiving', 'receiving'],
  ] },
  { name: 'Arrival & emergency', level: '01', color: '#bc784a', rooms: [
    ['Emergency bays', 'emergency'], ['Triage', 'triage'], ['Reception', 'reception'],
    ['Healing lounge', 'lounge'], ['Main entrance', 'entrance'], ['Public café', 'cafe'],
  ] },
  { name: 'Diagnostic imaging', level: '02', color: '#477ea9', rooms: [
    ['MRI suite', 'mri'], ['CT suite', 'ct'], ['Imaging control', 'control'],
    ['Ultrasound', 'ultrasound'], ['Diagnostics lab', 'lab'], ['Imaging prep', 'prep'],
  ] },
  { name: 'Surgery & recovery', level: '03', color: '#826ca8', rooms: [
    ['Operating room A', 'orA'], ['Operating room B', 'orB'], ['Sterile staging', 'staging'],
    ['PACU recovery', 'recovery'], ['Pre-op holding', 'preop'], ['Staff base', 'staff'],
  ] },
  { name: 'Inpatient care', level: '04', color: '#398a89', rooms: [
    ['Room 401', '401'], ['Room 402', '402'], ['Room 403', '403'],
    ['Room 404', '404'], ['Nursing station', 'nursing'], ['Room 405', '405'],
  ] },
]

export interface Place { floor: number; x: number; z: number }
export interface Room extends Place {
  id: string
  name: string
  side: number
  door: number
  column: number
}

export const FLOORS = bands.map((band, floor) => ({
  ...band,
  rooms: band.rooms.map(([name, id], i): Room => {
    const column = i % 3
    const x = (column - 1) * 7.8
    const side = i < 3 ? -1 : 1
    return { id, name, floor, column, side, x, z: side * 3.2, door: side * DOOR_Z }
  }),
}))
export const ROOMS = FLOORS.flatMap(floor => floor.rooms)
export const ROOM = Object.fromEntries(ROOMS.map(room => [room.id, room]))
export const WARDS = FLOORS[4].rooms.filter(room => room.id !== 'nursing')
export const ENTRY: Place = { floor: 1, x: 0, z: 11.0 }
