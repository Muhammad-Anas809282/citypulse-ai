import type { Officer, Official } from '@/domain/operations'
import type { CategoryId, DepartmentId, FirstDepartmentId } from '@/domain/types'
import type { LatLng } from '@/domain/geo'

/** Demo staff. Every name and staff number is invented, and nobody here works for a real department. */

export const DEMO_OFFICIAL_ID = 'demo-official'

export const officials: Official[] = [
  { id: DEMO_OFFICIAL_ID, staffNo: 'KWSC-1042', name: 'Imran Qureshi', title: 'Drainage operations', departmentId: 'kwsc', zoneId: 'kwsc-east' },
  { id: 'official-kmc', staffNo: 'KMC-2210', name: 'Nasreen Akhtar', title: 'Roads and streetlights', departmentId: 'kmc', zoneId: 'kmc-east' },
  { id: 'official-sswmb', staffNo: 'SSWMB-0817', name: 'Tariq Mehmood', title: 'Collections control', departmentId: 'sswmb', zoneId: 'sswmb-3' },
  { id: 'official-ke', staffNo: 'KE-5531', name: 'Adeel Hashmi', title: 'Network operations', departmentId: 'ke', zoneId: 'ke-2' },
  { id: 'official-traffic', staffNo: 'TP-1290', name: 'Rubina Shah', title: 'Signals control room', departmentId: 'traffic', zoneId: 'traffic-south' },
  { id: 'official-commissioner', staffNo: 'CK-0304', name: 'Yasir Baig', title: 'Public safety desk', departmentId: 'commissioner', zoneId: 'dc-east' },
]

export const officialFor = (departmentId: DepartmentId) => officials.find((o) => o.departmentId === departmentId)!

type Crew = [id: string, name: string, post: string, zoneId: string, skills: CategoryId[], at: LatLng, extra?: { capacity?: number; off?: boolean }]

const crews: Record<FirstDepartmentId, Crew[]> = {
  kwsc: [
    ['kwsc-sajid', 'Sajid Mengal', 'Pump crew lead', 'kwsc-central', ['flooding'], [24.9581, 67.0634], { capacity: 2 }],
    ['kwsc-shabana', 'Shabana Kausar', 'Leak repair engineer', 'kwsc-east', ['water'], [24.9159, 67.0982]],
    ['kwsc-noor', 'Noor Jokhio', 'Drain crew lead', 'kwsc-west', ['flooding'], [24.9437, 67.0012]],
    ['kwsc-waqar', 'Waqar Solangi', 'Pump crew lead', 'kwsc-bulk', ['flooding', 'water'], [24.8349, 67.1127]],
    ['kwsc-faisal', 'Faisal Rind', 'Drain and line inspector', 'kwsc-south', ['flooding', 'water'], [24.8262, 67.0308]],
    ['kwsc-rehana', 'Rehana Siyal', 'Water quality officer', 'kwsc-bulk', ['water'], [24.8871, 67.1883]],
    ['kwsc-asghar', 'Asghar Panhwar', 'Drain crew lead', 'kwsc-east', ['flooding'], [24.9012, 67.0851], { off: true }],
  ],
  kmc: [
    ['kmc-ghulam', 'Ghulam Junejo', 'Road repair lead', 'kmc-east', ['road'], [24.9312, 67.1402]],
    ['kmc-samina', 'Samina Yousuf', 'Streetlight engineer', 'kmc-east', ['streetlight'], [24.9103, 67.0916]],
    ['kmc-zubair', 'Zubair Lodhi', 'Road repair lead', 'kmc-north', ['road'], [24.9176, 67.0205]],
    ['kmc-haris', 'Haris Chandio', 'Bucket truck crew', 'kmc-east', ['streetlight'], [24.8741, 67.1604], { capacity: 2 }],
    ['kmc-lubna', 'Lubna Farhat', 'Road inspector', 'kmc-south', ['road', 'streetlight'], [24.8583, 67.0261]],
    ['kmc-aslam', 'Aslam Brohi', 'Night crew lead', 'kmc-north', ['road', 'streetlight'], [24.9522, 67.0467], { off: true }],
  ],
  sswmb: [
    ['sswmb-bashir', 'Bashir Magsi', 'Truck crew lead', 'sswmb-3', ['waste'], [24.9147, 67.0266]],
    ['sswmb-parveen', 'Parveen Akram', 'Ward supervisor', 'sswmb-1', ['waste'], [24.8634, 67.0312]],
    ['sswmb-naveed', 'Naveed Korejo', 'Heavy loader crew', 'sswmb-1', ['waste'], [24.9068, 67.1181], { capacity: 2 }],
    ['sswmb-iqbal', 'Iqbal Mirani', 'Truck crew lead', 'sswmb-2', ['waste'], [24.8416, 67.1539]],
    ['sswmb-saima', 'Saima Lashari', 'Ward supervisor', 'sswmb-3', ['waste'], [24.9466, 67.0059], { off: true }],
  ],
  ke: [
    ['ke-kashif', 'Kashif Leghari', 'Line crew lead', 'ke-2', ['electricity'], [24.8317, 67.1296]],
    ['ke-munir', 'Munir Baloch', 'Transformer engineer', 'ke-2', ['electricity'], [24.8482, 67.1871], { capacity: 2 }],
    ['ke-hammad', 'Hammad Zaidi', 'Line crew lead', 'ke-4', ['electricity'], [24.9611, 67.0598]],
    ['ke-sadia', 'Sadia Khoso', 'Safety inspector', 'ke-1', ['electricity'], [24.8391, 67.0276]],
    ['ke-ameen', 'Ameen Dars', 'Line crew lead', 'ke-3', ['electricity'], [24.9124, 67.0933], { off: true }],
  ],
  traffic: [
    ['traffic-aftab', 'Aftab Memon', 'Signal technician', 'traffic-south', ['signal'], [24.8527, 67.0219]],
    ['traffic-shazia', 'Shazia Bhutto', 'Section officer', 'traffic-central', ['signal'], [24.9168, 67.0459]],
    ['traffic-raheel', 'Raheel Awan', 'Signal technician', 'traffic-east', ['signal'], [24.8796, 67.0691]],
    ['traffic-jamil', 'Jamil Unar', 'Section officer', 'traffic-malir', ['signal'], [24.8503, 67.1702], { off: true }],
  ],
  commissioner: [
    ['commissioner-hira', 'Hira Talpur', 'Building safety inspector', 'dc-east', ['safety'], [24.8655, 67.0709]],
    ['commissioner-owais', 'Owais Gabol', 'Field coordinator', 'dc-south', ['safety'], [24.8689, 66.9991]],
    ['commissioner-nida', 'Nida Marri', 'Field coordinator', 'dc-west', ['safety'], [24.9415, 66.9969]],
    ['commissioner-salman', 'Salman Kalhoro', 'Building safety inspector', 'dc-central', ['safety'], [24.9279, 67.0518], { off: true }],
  ],
}

export const seedOfficers = (): Officer[] =>
  (Object.entries(crews) as [FirstDepartmentId, Crew[]][]).flatMap(([departmentId, list]) =>
    list.map(([id, name, post, zoneId, skills, at, { capacity = 3, off = false } = {}]) => ({ id, name, post, departmentId, zoneId, skills, capacity, onShift: !off, at })),
  )
