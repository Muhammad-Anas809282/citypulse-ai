import type { BusLine } from '@/domain/transit'

/**
 * Demo bus lines. The stops are real places and the buses follow real roads, but the lines, the stop
 * lists and the times are invented for the demo. Screens that show them carry a DemoTag. A GTFS feed
 * from the operator would replace this file.
 */
export const busLines: BusLine[] = [
  {
    id: 'green', name: 'Green Line', every: 6, ownLane: true,
    stops: [
      { name: 'Surjani Town', position: [25.0079, 67.0635] },
      { name: 'Power House', position: [24.9857, 67.0657] },
      { name: 'Nagan Chowrangi', position: [24.965, 67.0669] },
      { name: 'Sakhi Hassan', position: [24.9548, 67.056] },
      { name: 'Five Star', position: [24.9434, 67.0482] },
      { name: 'Board Office', position: [24.9225, 67.0316] },
      { name: 'Nazimabad No. 3', position: [24.9079, 67.0312] },
      { name: 'Lasbela', position: [24.8885, 67.0348] },
      { name: 'Numaish', position: [24.8722, 67.0355] },
    ],
  },
  {
    id: 'university', name: 'University Road bus', every: 10, ownLane: false,
    stops: [
      { name: 'Safoora', position: [24.9387, 67.1557] },
      { name: 'Karachi University', position: [24.9335, 67.1277] },
      { name: 'NED University', position: [24.9298, 67.1161] },
      { name: 'NIPA', position: [24.9176, 67.0969] },
      { name: 'Hassan Square', position: [24.9015, 67.0739] },
      { name: 'Jail Chowrangi', position: [24.8823, 67.0538] },
      { name: 'Numaish', position: [24.8727, 67.0352] },
      { name: 'Empress Market', position: [24.8621, 67.0295] },
      { name: 'Shaheen Complex', position: [24.8508, 67.0195] },
      { name: 'Tower', position: [24.8489, 66.9974] },
    ],
  },
  {
    id: 'faisal', name: 'Shahrah-e-Faisal bus', every: 8, ownLane: false,
    stops: [
      { name: 'Quaidabad', position: [24.8551, 67.2117] },
      { name: 'Malir Halt', position: [24.8844, 67.1746] },
      { name: 'Airport Road', position: [24.8868, 67.1458] },
      { name: 'Drigh Road', position: [24.8856, 67.1215] },
      { name: 'Karsaz', position: [24.8747, 67.0962] },
      { name: 'Nursery', position: [24.8612, 67.0628] },
      { name: 'Metropole', position: [24.8513, 67.0322] },
      { name: 'Shaheen Complex', position: [24.8508, 67.0195] },
      { name: 'Tower', position: [24.8489, 66.9974] },
    ],
  },
  {
    id: 'minhas', name: 'Rashid Minhas bus', every: 14, ownLane: false,
    stops: [
      { name: 'Power House', position: [24.9857, 67.0657] },
      { name: 'Nagan Chowrangi', position: [24.965, 67.0669] },
      { name: 'Sohrab Goth', position: [24.9451, 67.0857] },
      { name: 'Lucky One Mall', position: [24.9318, 67.0872] },
      { name: 'NIPA', position: [24.9176, 67.0969] },
      { name: 'Johar Mor', position: [24.9046, 67.114] },
      { name: 'Drigh Road', position: [24.8856, 67.1215] },
      { name: 'Karsaz', position: [24.8747, 67.0962] },
    ],
  },
  {
    id: 'korangi', name: 'Korangi bus', every: 12, ownLane: false,
    stops: [
      { name: 'Landhi, Babar Market', position: [24.8467, 67.1898] },
      { name: 'Korangi No. 5', position: [24.8291, 67.133] },
      { name: 'Korangi Crossing', position: [24.817, 67.108] },
      { name: 'Qayyumabad', position: [24.8312, 67.0835] },
      { name: 'Defence Mor', position: [24.8425, 67.0574] },
      { name: 'Metropole', position: [24.8513, 67.0322] },
      { name: 'Empress Market', position: [24.8621, 67.0295] },
    ],
  },
  {
    id: 'orangi', name: 'Orangi bus', every: 12, ownLane: false,
    stops: [
      { name: 'Orangi Town', position: [24.9461, 67.0029] },
      { name: 'Banaras Chowk', position: [24.9325, 67.0154] },
      { name: 'Board Office', position: [24.9225, 67.0316] },
      { name: 'Karimabad', position: [24.9192, 67.0597] },
      { name: 'Hassan Square', position: [24.9015, 67.0739] },
      { name: 'Karsaz', position: [24.8747, 67.0962] },
    ],
  },
  {
    id: 'clifton', name: 'Clifton bus', every: 12, ownLane: false,
    stops: [
      { name: 'Sea View', position: [24.8024, 67.0322] },
      { name: 'Do Talwar', position: [24.821, 67.0341] },
      { name: 'Teen Talwar', position: [24.8338, 67.0337] },
      { name: 'Metropole', position: [24.8513, 67.0322] },
      { name: 'Empress Market', position: [24.8621, 67.0295] },
      { name: 'Numaish', position: [24.8727, 67.0352] },
    ],
  },
]
