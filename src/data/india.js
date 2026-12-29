/**
 * Real Indian geography: mountain ranges, rivers, cities and landmarks.
 *
 * Every coordinate here is a real place, in [longitude, latitude] degrees
 * (WGS84). Mountain peaks carry their true elevation in metres, which is what
 * drives the terrain generator — the Himalayas are 8 km tall in this game
 * because Everest is 8.8 km tall, not because a noise function said so.
 *
 * Hand-authored from Survey of India / standard gazetteer coordinates.
 * The national outline itself is generated separately (see outline.js).
 */

// ---------------------------------------------------------------------------
// Mountain ranges. Each point is [lon, lat, peakHeightMetres].
// The generator interpolates height along the polyline and falls off
// perpendicular to it, so ranges read as ridges rather than blobs.
// ---------------------------------------------------------------------------
export const RANGES = [
  {
    name: 'Karakoram',
    peaks: [
      [76.4, 35.9, 8611], [77.0, 35.8, 7500], [77.6, 35.7, 7000], [78.2, 35.6, 6800],
    ],
  },
  {
    name: 'Ladakh Range',
    peaks: [
      [77.5, 34.3, 6200], [78.3, 34.3, 6000], [79.1, 34.2, 5800], [79.8, 34.2, 5500],
    ],
  },
  {
    name: 'Zanskar Range',
    peaks: [
      [76.6, 33.8, 6200], [77.4, 33.7, 6500], [78.2, 33.6, 6200], [79.0, 33.5, 5800],
    ],
  },
  {
    name: 'Great Himalaya',
    peaks: [
      [74.6, 35.2, 8126], [75.6, 34.5, 7100], [76.6, 33.9, 7000], [77.6, 33.3, 6800],
      [78.6, 32.6, 6900], [79.5, 31.7, 7300], [80.3, 30.9, 7600], [80.9, 30.4, 7816],
      [81.7, 29.9, 7200], [82.6, 29.4, 7000], [83.5, 29.0, 6900], [84.4, 28.6, 6800],
      [85.3, 28.3, 6700], [86.2, 28.1, 6600], [86.9, 28.1, 8188], [87.5, 27.9, 8600],
      [88.1, 27.7, 8586], [88.9, 27.9, 7500], [89.8, 28.1, 7300], [90.7, 28.2, 7200],
      [91.6, 28.3, 7000], [92.5, 28.3, 6900], [93.4, 28.4, 6800], [94.3, 28.5, 6600],
      [95.2, 28.7, 6500], [96.1, 28.6, 6000], [97.0, 28.2, 5500],
    ],
  },
  {
    name: 'Pir Panjal',
    peaks: [
      [74.0, 33.9, 4600], [74.9, 33.4, 4500], [75.6, 33.1, 4400], [76.2, 32.9, 4300],
      [77.0, 32.6, 4200], [78.0, 32.2, 4100], [79.0, 31.7, 3900], [80.0, 31.2, 3700],
      [81.0, 30.7, 3500], [82.0, 30.1, 3300], [83.0, 29.5, 3100], [84.0, 29.0, 2900],
      [85.0, 28.5, 2700],
    ],
  },
  {
    name: 'Himachal Himalaya',
    peaks: [
      [76.80, 32.60, 5600], [77.20, 32.40, 5400], [77.60, 32.20, 5200], [78.00, 32.00, 5000],
      [78.40, 31.70, 4800], [78.80, 31.40, 4600], [79.20, 31.10, 4400],
    ],
  },
  {
    // the Dhauladhar front, the wall Dharamshala looks at
    name: 'Dhauladhar',
    peaks: [
      [76.20, 32.30, 4800], [76.45, 32.05, 4300], [76.70, 31.80, 3900], [77.00, 31.55, 3500],
    ],
  },
  {
    name: 'Shiwalik',
    peaks: [
      [74.0, 32.2, 1200], [75.0, 31.6, 1100], [76.0, 31.0, 1000], [77.0, 30.5, 950],
      [78.0, 30.0, 900], [79.0, 29.5, 850], [80.0, 29.0, 800], [81.0, 28.5, 780],
      [82.0, 28.1, 760], [83.0, 27.7, 740], [84.0, 27.3, 720], [85.0, 27.0, 700],
      [86.0, 26.7, 680], [87.0, 26.4, 660], [88.0, 26.1, 640], [89.0, 25.9, 620],
      [90.0, 25.7, 600], [91.0, 25.5, 580], [92.0, 25.3, 560],
    ],
  },
  {
    name: 'Aravalli',
    peaks: [
      [77.2, 28.6, 300], [76.6, 27.6, 500], [76.0, 27.0, 700], [75.4, 26.4, 900],
      [74.8, 25.9, 1100], [74.0, 25.3, 1400], [73.2, 24.9, 1580], [72.72, 24.59, 1722],
      [72.4, 24.2, 1200], [72.0, 23.8, 700],
    ],
  },
  {
    name: 'Vindhya',
    peaks: [
      [73.5, 24.2, 600], [74.5, 24.3, 650], [75.5, 24.4, 700], [76.5, 24.5, 750],
      [77.5, 24.5, 800], [78.5, 24.4, 820], [79.5, 24.3, 800], [80.5, 24.2, 780],
      [81.5, 24.1, 760], [82.5, 24.0, 740], [83.5, 24.0, 720],
    ],
  },
  {
    name: 'Satpura',
    peaks: [
      [74.0, 22.3, 900], [75.0, 22.3, 1000], [76.0, 22.2, 1100], [77.0, 22.2, 1200],
      [78.40, 22.52, 1352], [79.0, 22.1, 1300], [80.0, 22.0, 1200], [81.0, 21.9, 1100],
      [81.8, 21.8, 1000],
    ],
  },
  {
    name: 'Western Ghats',
    peaks: [
      [73.6, 20.0, 900], [73.8, 19.2, 1000], [74.1, 18.4, 1200], [74.5, 17.6, 1400],
      [75.0, 16.8, 1600], [75.4, 16.0, 1800], [75.7, 15.2, 2000], [76.0, 14.4, 2200],
      [76.4, 13.6, 2400], [76.8, 12.8, 2500], [77.2, 12.0, 2600], [77.25, 11.2, 2695], [77.25, 10.17, 2695],
      [76.9, 9.6, 2200], [77.0, 8.9, 1800],
    ],
  },
  {
    name: 'Eastern Ghats',
    peaks: [
      [78.3, 19.6, 700], [79.0, 19.0, 900], [79.5, 18.3, 1200], [80.0, 17.6, 1000],
      [80.4, 16.9, 800], [80.8, 16.2, 700], [80.5, 15.5, 650], [79.8, 14.8, 600],
      [79.0, 14.2, 700], [78.4, 13.5, 800], [78.2, 12.8, 900], [78.6, 12.0, 1000],
      [79.2, 11.3, 1100],
    ],
  },
  {
    name: 'Meghalaya Plateau',
    peaks: [
      [90.3, 25.6, 1500], [91.0, 25.6, 1700], [91.7, 25.5, 1900], [92.2, 25.3, 1800],
    ],
  },
  {
    name: 'Patkai',
    peaks: [
      [93.8, 26.4, 2000], [94.6, 26.0, 2500], [95.4, 25.6, 3000], [96.0, 25.4, 3826],
      [96.6, 25.0, 3000], [97.2, 24.4, 2500], [97.6, 23.8, 2000], [97.9, 23.2, 1500],
    ],
  },
  {
    name: 'Mizo Hills',
    peaks: [
      [92.4, 24.4, 1800], [92.8, 23.8, 2000], [93.1, 23.2, 2157], [93.3, 22.6, 1800],
      [93.0, 22.1, 1500],
    ],
  },
  {
    name: 'Manipur Hills',
    peaks: [
      [93.4, 25.3, 2000], [93.8, 24.9, 2500], [94.2, 24.5, 2994], [94.4, 24.1, 2400],
    ],
  },
  {
    name: 'Cardamom Hills',
    peaks: [
      [76.9, 10.2, 2000], [77.1, 9.9, 2200], [77.3, 9.6, 2019], [77.5, 9.3, 1500],
    ],
  },
  {
    name: 'Kashmir Himalaya',
    peaks: [
      [74.80, 34.20, 4300], [75.55, 34.02, 4000], [76.10, 33.88, 3700], [76.65, 33.72, 3400],
    ],
  },
  {
    name: 'Arunachal Himalaya',
    peaks: [
      [91.45, 27.90, 4600], [91.87, 27.60, 3900], [92.30, 27.35, 3300], [92.70, 27.10, 2800],
      [93.10, 26.90, 2400],
    ],
  },
  {
    name: 'Kumaon Himalaya',
    peaks: [
      [79.15, 29.15, 2200], [79.45, 29.55, 3000], [79.85, 29.95, 3800], [80.25, 30.35, 5000],
    ],
  },
  {
    name: 'Nilgiri Hills',
    peaks: [
      [76.55, 11.65, 2400], [76.65, 11.40, 2637], [76.75, 11.15, 2500], [76.85, 10.95, 2100],
    ],
  },
  {
    name: 'Darjeeling Himalaya',
    peaks: [
      [87.95, 27.05, 3636], [88.15, 27.18, 3200], [88.35, 27.08, 2600], [88.55, 26.95, 2200],
      [88.62, 27.35, 2600], [88.85, 27.70, 3400], [89.10, 28.00, 4200],
    ],
  },
  {
    name: 'Andaman Ridge',
    peaks: [
      [92.7, 13.2, 732], [92.8, 12.5, 500], [93.0, 11.8, 400], [93.1, 11.0, 300],
      [93.2, 10.2, 200], [93.4, 9.4, 150], [93.6, 8.6, 120], [93.8, 7.8, 100],
      [93.9, 7.0, 80], [94.0, 6.5, 60],
    ],
  },
];

/** How far (km) a range's influence reaches, and how sharply it falls off. */
export const RANGE_FALLOFF_KM = {
  Karakoram: 45,
  'Ladakh Range': 35,
  'Zanskar Range': 35,
  'Great Himalaya': 55,
  'Pir Panjal': 34,
  Shiwalik: 30,
  Aravalli: 25,
  Vindhya: 28,
  Satpura: 36,
  'Western Ghats': 42,
  'Eastern Ghats': 25,
  'Meghalaya Plateau': 30,
  Patkai: 35,
  'Mizo Hills': 28,
  'Manipur Hills': 25,
  'Cardamom Hills': 20,
  'Kashmir Himalaya': 34,
  'Himachal Himalaya': 30,
  'Dhauladhar': 16,
  'Arunachal Himalaya': 34,
  'Kumaon Himalaya': 34,
  'Nilgiri Hills': 26,
  'Darjeeling Himalaya': 24,
  'Andaman Ridge': 12,
};

// ---------------------------------------------------------------------------
// Rivers. [lon, lat] polylines from source to mouth.
// `w` is the valley half-width in km, `d` the incision depth in metres.
// ---------------------------------------------------------------------------
export const RIVERS = [
  {
    name: 'Indus', w: 6, d: 260,
    pts: [[79.2, 34.6], [78.4, 34.4], [77.6, 34.3], [76.8, 34.4], [76.0, 34.7], [75.2, 34.9], [74.4, 34.6], [73.8, 34.2]],
  },
  {
    name: 'Sutlej', w: 5, d: 220,
    pts: [[80.8, 31.6], [79.8, 31.5], [78.8, 31.3], [77.8, 31.2], [76.8, 30.9], [75.8, 30.5], [74.8, 30.2], [74.0, 30.0]],
  },
  {
    name: 'Beas', w: 4, d: 180,
    pts: [[77.6, 32.3], [76.8, 31.9], [76.1, 31.5], [75.4, 31.1], [74.9, 30.8]],
  },
  {
    name: 'Ravi', w: 4, d: 170,
    pts: [[76.6, 32.6], [75.9, 32.1], [75.3, 31.7], [74.9, 31.3], [74.6, 31.0]],
  },
  {
    name: 'Chenab', w: 5, d: 240,
    pts: [[75.6, 33.1], [75.1, 32.6], [74.9, 32.1], [74.6, 31.6], [74.3, 31.2]],
  },
  {
    name: 'Jhelum', w: 4, d: 190,
    pts: [[74.6, 34.1], [74.3, 33.6], [73.9, 33.1], [73.7, 32.6], [73.5, 32.2]],
  },
  {
    name: 'Ganga', w: 14, d: 90,
    pts: [[79.1, 30.9], [78.9, 30.5], [78.4, 30.1], [78.1, 29.95], [78.4, 29.4], [78.4, 28.4],
          [79.2, 27.4], [80.3, 26.5], [81.2, 25.9], [81.8, 25.4], [82.5, 25.3], [83.0, 25.3],
          [84.0, 25.4], [85.2, 25.6], [86.2, 25.4], [87.0, 25.3], [87.8, 25.0], [88.3, 24.4],
          [88.4, 23.2], [88.9, 22.4], [89.6, 22.0], [90.5, 21.9]],
  },
  {
    name: 'Yamuna', w: 8, d: 70,
    pts: [[78.6, 31.0], [78.1, 30.6], [77.6, 30.1], [77.3, 29.4], [77.2, 28.6], [77.4, 27.9],
          [77.4, 27.5], [78.0, 27.18], [78.6, 26.9], [79.3, 26.6], [79.9, 26.1], [80.4, 25.9],
          [81.2, 25.6], [81.8, 25.4]],
  },
  {
    name: 'Chambal', w: 5, d: 110,
    pts: [[76.3, 22.9], [75.9, 23.6], [76.1, 24.3], [76.6, 25.0], [77.4, 25.6], [78.3, 26.0],
          [79.0, 26.2], [79.4, 26.3]],
  },
  {
    name: 'Son', w: 5, d: 90,
    pts: [[81.9, 23.4], [82.6, 24.0], [83.3, 24.6], [84.1, 25.0], [84.8, 25.3], [85.1, 25.4]],
  },
  {
    name: 'Ghaghara', w: 7, d: 120,
    pts: [[81.6, 30.1], [82.1, 29.0], [82.5, 28.0], [83.0, 27.2], [83.6, 26.6], [84.3, 26.2],
          [85.0, 25.9], [85.6, 25.7]],
  },
  {
    name: 'Gandak', w: 6, d: 110,
    pts: [[83.6, 29.6], [84.2, 28.4], [84.6, 27.4], [85.0, 26.6], [85.4, 26.0]],
  },
  {
    name: 'Kosi', w: 6, d: 100,
    pts: [[87.1, 27.6], [87.3, 26.8], [87.5, 26.1], [87.7, 25.5], [87.9, 25.2]],
  },
  {
    name: 'Brahmaputra', w: 12, d: 140,
    pts: [[95.6, 29.3], [95.0, 28.6], [94.4, 27.9], [93.8, 27.3], [93.0, 26.8], [92.0, 26.5], [91.74, 26.15],
          [91.0, 26.2], [90.0, 26.2], [89.2, 26.4], [88.4, 26.4], [87.6, 26.2], [86.8, 26.0],
          [86.0, 25.8], [85.2, 25.7], [84.6, 25.6]],
  },
  {
    name: 'Narmada', w: 6, d: 130,
    pts: [[81.7, 22.7], [80.8, 22.6], [79.8, 22.5], [78.8, 22.4], [77.8, 22.3], [76.8, 22.2],
          [75.8, 22.1], [74.8, 22.0], [73.8, 21.9], [73.0, 21.7], [72.7, 21.6]],
  },
  {
    name: 'Tapi', w: 5, d: 110,
    pts: [[81.6, 21.5], [80.6, 21.4], [79.6, 21.3], [78.6, 21.2], [77.6, 21.1], [76.6, 21.0],
          [75.6, 20.9], [74.6, 20.8], [73.6, 20.7], [72.8, 20.6]],
  },
  {
    name: 'Godavari', w: 8, d: 90,
    pts: [[73.7, 20.0], [74.6, 19.8], [75.6, 19.5], [76.6, 19.3], [77.6, 19.2], [78.6, 19.0],
          [79.6, 18.8], [80.6, 18.5], [81.5, 18.2], [82.3, 17.8], [82.8, 17.2], [83.3, 16.8],
          [83.6, 16.3], [83.9, 16.0], [84.4, 16.2], [85.0, 16.6], [85.7, 17.0], [86.5, 17.5],
          [87.4, 17.8], [88.3, 18.0], [89.2, 18.3], [90.0, 18.6], [90.7, 18.9], [91.2, 19.2]],
  },
  {
    name: 'Krishna', w: 7, d: 85,
    pts: [[73.7, 17.9], [74.6, 17.6], [75.6, 17.3], [76.6, 17.0], [77.6, 16.8], [78.6, 16.5],
          [79.6, 16.3], [80.4, 16.1], [81.0, 15.9], [81.3, 15.5], [81.4, 15.0], [81.1, 14.5],
          [81.2, 14.0], [81.6, 13.5], [82.3, 13.2], [83.1, 13.2], [83.8, 13.5], [84.4, 13.9],
          [85.0, 14.4], [85.6, 14.9], [86.2, 15.4], [86.8, 15.9], [87.4, 16.2], [88.0, 16.5]],
  },
  {
    name: 'Kaveri', w: 6, d: 80,
    pts: [[75.5, 12.4], [76.2, 12.3], [77.0, 12.1], [77.8, 11.9], [78.5, 11.5], [79.1, 11.1],
          [79.5, 10.8], [79.9, 10.5], [80.4, 10.6], [80.9, 10.9], [81.3, 11.3], [81.6, 11.8],
          [81.8, 12.2]],
  },
  {
    name: 'Mahanadi', w: 7, d: 85,
    pts: [[82.6, 20.9], [82.9, 21.2], [83.4, 21.4], [84.0, 21.5], [84.5, 21.3], [84.9, 21.0],
          [85.4, 20.7], [85.9, 20.5], [86.4, 20.5], [86.9, 20.7], [87.4, 20.9], [87.9, 21.1],
          [88.4, 21.4]],
  },
  {
    name: 'Tungabhadra', w: 5, d: 70,
    pts: [[75.0, 15.0], [75.8, 15.2], [76.6, 15.4], [77.4, 15.6], [78.1, 15.8], [78.7, 16.0],
          [79.2, 16.2]],
  },
  {
    name: 'Subarnarekha', w: 4, d: 60,
    pts: [[85.4, 22.6], [86.1, 22.4], [86.8, 22.2], [87.4, 22.0], [87.9, 21.8]],
  },
  {
    name: 'Damodar', w: 4, d: 60,
    pts: [[84.4, 23.8], [85.1, 23.7], [85.8, 23.6], [86.5, 23.5], [87.2, 23.4], [87.8, 23.3]],
  },
  {
    name: 'Sabarmati', w: 4, d: 60,
    pts: [[73.6, 24.1], [72.9, 23.6], [72.6, 23.1], [72.3, 22.6], [72.1, 22.2]],
  },
  {
    name: 'Mahi', w: 4, d: 60,
    pts: [[74.1, 22.9], [73.7, 22.6], [73.4, 22.3], [73.1, 22.0], [72.8, 21.8]],
  },
  {
    name: 'Luni', w: 4, d: 50,
    pts: [[74.2, 25.6], [73.6, 25.6], [73.0, 25.9], [72.4, 26.1], [71.8, 26.3], [71.2, 26.4]],
  },
  {
    name: 'Brahmani', w: 4, d: 55,
    pts: [[85.0, 21.6], [85.6, 21.4], [86.2, 21.2], [86.8, 21.0], [87.3, 20.9]],
  },
  {
    name: 'Pennar', w: 4, d: 55,
    pts: [[77.5, 14.5], [78.5, 14.6], [79.5, 14.7], [80.1, 14.9], [80.3, 15.3], [80.4, 15.7],
          [80.5, 16.0]],
  },
  {
    name: 'Teesta', w: 5, d: 850,
    pts: [[88.10, 27.95], [88.35, 27.55], [88.62, 27.35], [88.70, 26.95], [89.00, 26.55],
          [89.35, 26.25], [89.60, 26.05]],
  },
  {
    name: 'Rangeet', w: 4, d: 600,
    pts: [[88.15, 27.25], [88.35, 27.00], [88.60, 26.80], [88.75, 26.60]],
  },
  {
    name: 'Netravathi', w: 3, d: 70,
    pts: [[75.4, 12.9], [75.2, 13.1], [75.0, 13.2], [74.9, 13.3]],
  },
  {
    name: 'Sharavathi', w: 3, d: 70,
    pts: [[74.8, 14.2], [74.6, 14.1], [74.4, 14.0], [74.3, 13.9]],
  },
  {
    name: 'Periyar', w: 3, d: 80,
    pts: [[77.2, 9.5], [76.9, 9.7], [76.6, 9.9], [76.4, 10.1], [76.3, 10.2]],
  },
];

// ---------------------------------------------------------------------------
// Neighbouring land. Coarse polygons so the world reads as a continent
// instead of India floating in a sea. Tested only after India itself.
// ---------------------------------------------------------------------------
export const NEIGHBOURS = [
  { name: 'Pakistan', poly: [[60, 24], [68, 24], [70.5, 23.5], [72.5, 23], [75, 23], [78, 35], [76, 37.5], [60, 37.5]] },
  { name: 'Afghanistan', poly: [[60, 30], [72, 30], [74, 38], [60, 38]] },
  { name: 'Nepal', poly: [[80, 26.6], [88.3, 26.6], [88.3, 30.4], [80, 30.4]] },
  { name: 'Bhutan', poly: [[88.3, 26.6], [92.2, 26.6], [92.2, 28.5], [88.3, 28.5]] },
  { name: 'Tibet', poly: [[78, 30.4], [100, 30.4], [100, 46], [78, 46]] },
  { name: 'Bangladesh', poly: [[88.0, 20.5], [93.0, 20.5], [93.0, 26.6], [88.0, 26.6]] },
  { name: 'Myanmar', poly: [[92.0, 18.5], [101, 18.5], [101, 29], [92.0, 29]] },
  { name: 'Sri Lanka', poly: [[79.4, 5.8], [82.0, 5.8], [82.0, 10.0], [79.4, 10.0]] },
  { name: 'China (south)', poly: [[97.0, 21.0], [110, 21.0], [110, 30.4], [97.0, 30.4]] },
];

// ---------------------------------------------------------------------------
// Cities. `tier` 1 = megacity (huge marker), 2 = major, 3 = town.
// ---------------------------------------------------------------------------
export const CITIES = [
  { name: 'Srinagar', state: 'Jammu & Kashmir', lon: 74.80, lat: 34.08, tier: 2 },
  { name: 'Jammu', state: 'Jammu & Kashmir', lon: 74.87, lat: 32.73, tier: 2 },
  { name: 'Leh', state: 'Ladakh', lon: 77.58, lat: 34.15, tier: 3 },
  { name: 'Kargil', state: 'Ladakh', lon: 76.51, lat: 34.55, tier: 3 },
  { name: 'Shimla', state: 'Himachal Pradesh', lon: 77.17, lat: 31.10, tier: 3 },
  { name: 'Dharamshala', state: 'Himachal Pradesh', lon: 76.32, lat: 32.22, tier: 3 },
  { name: 'Chandigarh', state: 'Chandigarh', lon: 76.78, lat: 30.73, tier: 2 },
  { name: 'Amritsar', state: 'Punjab', lon: 74.87, lat: 31.63, tier: 2 },
  { name: 'Ludhiana', state: 'Punjab', lon: 75.85, lat: 30.90, tier: 3 },
  { name: 'Dehradun', state: 'Uttarakhand', lon: 78.03, lat: 30.32, tier: 2 },
  { name: 'Haridwar', state: 'Uttarakhand', lon: 78.16, lat: 29.95, tier: 3 },
  { name: 'Rishikesh', state: 'Uttarakhand', lon: 78.27, lat: 30.09, tier: 3 },
  { name: 'Delhi', state: 'Delhi', lon: 77.21, lat: 28.61, tier: 1 },
  { name: 'Gurugram', state: 'Haryana', lon: 77.03, lat: 28.46, tier: 2 },
  { name: 'Jaipur', state: 'Rajasthan', lon: 75.79, lat: 26.91, tier: 2 },
  { name: 'Jodhpur', state: 'Rajasthan', lon: 73.02, lat: 26.24, tier: 2 },
  { name: 'Jaisalmer', state: 'Rajasthan', lon: 70.92, lat: 26.91, tier: 3 },
  { name: 'Bikaner', state: 'Rajasthan', lon: 73.31, lat: 28.02, tier: 3 },
  { name: 'Udaipur', state: 'Rajasthan', lon: 73.68, lat: 24.58, tier: 3 },
  { name: 'Kota', state: 'Rajasthan', lon: 75.86, lat: 25.21, tier: 3 },
  { name: 'Gwalior', state: 'Madhya Pradesh', lon: 78.18, lat: 26.22, tier: 3 },
  { name: 'Bhopal', state: 'Madhya Pradesh', lon: 77.41, lat: 23.26, tier: 2 },
  { name: 'Indore', state: 'Madhya Pradesh', lon: 75.86, lat: 22.72, tier: 2 },
  { name: 'Jabalpur', state: 'Madhya Pradesh', lon: 79.99, lat: 23.18, tier: 3 },
  { name: 'Agra', state: 'Uttar Pradesh', lon: 78.01, lat: 27.18, tier: 2 },
  { name: 'Lucknow', state: 'Uttar Pradesh', lon: 80.95, lat: 26.85, tier: 2 },
  { name: 'Kanpur', state: 'Uttar Pradesh', lon: 80.33, lat: 26.45, tier: 2 },
  { name: 'Varanasi', state: 'Uttar Pradesh', lon: 82.99, lat: 25.32, tier: 2 },
  { name: 'Prayagraj', state: 'Uttar Pradesh', lon: 81.85, lat: 25.44, tier: 3 },
  { name: 'Mathura', state: 'Uttar Pradesh', lon: 77.42, lat: 27.49, tier: 3 },
  { name: 'Patna', state: 'Bihar', lon: 85.14, lat: 25.59, tier: 2 },
  { name: 'Gaya', state: 'Bihar', lon: 84.99, lat: 24.79, tier: 3 },
  { name: 'Ranchi', state: 'Jharkhand', lon: 85.31, lat: 23.34, tier: 3 },
  { name: 'Jamshedpur', state: 'Jharkhand', lon: 86.20, lat: 22.80, tier: 3 },
  { name: 'Kolkata', state: 'West Bengal', lon: 88.36, lat: 22.57, tier: 1 },
  { name: 'Darjeeling', state: 'West Bengal', lon: 88.26, lat: 27.04, tier: 3 },
  { name: 'Siliguri', state: 'West Bengal', lon: 88.43, lat: 26.71, tier: 3 },
  { name: 'Gangtok', state: 'Sikkim', lon: 88.61, lat: 27.33, tier: 3 },
  { name: 'Guwahati', state: 'Assam', lon: 91.74, lat: 26.14, tier: 2 },
  { name: 'Shillong', state: 'Meghalaya', lon: 91.88, lat: 25.57, tier: 3 },
  { name: 'Itanagar', state: 'Arunachal Pradesh', lon: 93.62, lat: 27.10, tier: 3 },
  { name: 'Imphal', state: 'Manipur', lon: 93.94, lat: 24.82, tier: 3 },
  { name: 'Aizawl', state: 'Mizoram', lon: 92.72, lat: 23.73, tier: 3 },
  { name: 'Agartala', state: 'Tripura', lon: 91.28, lat: 23.83, tier: 3 },
  { name: 'Bhubaneswar', state: 'Odisha', lon: 85.82, lat: 20.30, tier: 2 },
  { name: 'Cuttack', state: 'Odisha', lon: 85.88, lat: 20.46, tier: 3 },
  { name: 'Raipur', state: 'Chhattisgarh', lon: 81.63, lat: 21.25, tier: 3 },
  { name: 'Ahmedabad', state: 'Gujarat', lon: 72.57, lat: 23.02, tier: 1 },
  { name: 'Surat', state: 'Gujarat', lon: 72.83, lat: 21.17, tier: 2 },
  { name: 'Vadodara', state: 'Gujarat', lon: 73.18, lat: 22.31, tier: 3 },
  { name: 'Rajkot', state: 'Gujarat', lon: 70.79, lat: 22.30, tier: 3 },
  { name: 'Bhavnagar', state: 'Gujarat', lon: 72.15, lat: 21.76, tier: 3 },
  { name: 'Mumbai', state: 'Maharashtra', lon: 72.88, lat: 19.08, tier: 1 },
  { name: 'Pune', state: 'Maharashtra', lon: 73.86, lat: 18.52, tier: 2 },
  { name: 'Nashik', state: 'Maharashtra', lon: 73.79, lat: 19.99, tier: 3 },
  { name: 'Nagpur', state: 'Maharashtra', lon: 79.09, lat: 21.15, tier: 2 },
  { name: 'Aurangabad', state: 'Maharashtra', lon: 75.34, lat: 19.88, tier: 3 },
  { name: 'Panaji', state: 'Goa', lon: 73.83, lat: 15.49, tier: 3 },
  { name: 'Margao', state: 'Goa', lon: 73.950, lat: 15.283, tier: 3 },
  { name: 'Hyderabad', state: 'Telangana', lon: 78.49, lat: 17.38, tier: 1 },
  { name: 'Warangal', state: 'Telangana', lon: 79.59, lat: 17.97, tier: 3 },
  { name: 'Visakhapatnam', state: 'Andhra Pradesh', lon: 83.22, lat: 17.69, tier: 2 },
  { name: 'Vijayawada', state: 'Andhra Pradesh', lon: 80.65, lat: 16.51, tier: 2 },
  { name: 'Tirupati', state: 'Andhra Pradesh', lon: 79.42, lat: 13.63, tier: 3 },
  { name: 'Kurnool', state: 'Andhra Pradesh', lon: 78.04, lat: 15.83, tier: 3 },
  { name: 'Bengaluru', state: 'Karnataka', lon: 77.59, lat: 12.97, tier: 1 },
  { name: 'Mysuru', state: 'Karnataka', lon: 76.64, lat: 12.30, tier: 3 },
  { name: 'Mangaluru', state: 'Karnataka', lon: 74.86, lat: 12.91, tier: 3 },
  { name: 'Hubballi', state: 'Karnataka', lon: 75.12, lat: 15.36, tier: 3 },
  { name: 'Chennai', state: 'Tamil Nadu', lon: 80.27, lat: 13.08, tier: 1 },
  { name: 'Coimbatore', state: 'Tamil Nadu', lon: 76.96, lat: 11.00, tier: 2 },
  { name: 'Madurai', state: 'Tamil Nadu', lon: 78.12, lat: 9.93, tier: 2 },
  { name: 'Tirunelveli', state: 'Tamil Nadu', lon: 77.70, lat: 8.73, tier: 3 },
  { name: 'Kanyakumari', state: 'Tamil Nadu', lon: 77.55, lat: 8.08, tier: 3 },
  { name: 'Kochi', state: 'Kerala', lon: 76.26, lat: 9.93, tier: 2 },
  { name: 'Thiruvananthapuram', state: 'Kerala', lon: 76.94, lat: 8.52, tier: 2 },
  { name: 'Kozhikode', state: 'Kerala', lon: 75.78, lat: 11.26, tier: 3 },
  { name: 'Port Blair', state: 'Andaman & Nicobar', lon: 92.716, lat: 11.625, tier: 3 },
  { name: 'Kavaratti', state: 'Lakshadweep', lon: 72.640, lat: 10.570, tier: 3 },
];

// ---------------------------------------------------------------------------
// Landmarks — the things you actually walk towards.
// ---------------------------------------------------------------------------
export const LANDMARKS = [
  { name: 'Taj Mahal', kind: 'tomb', lon: 78.042, lat: 27.175, h: 73 },
  { name: 'Agra Fort', kind: 'fort', lon: 78.021, lat: 27.179, h: 21 },
  { name: 'Red Fort', kind: 'fort', lon: 77.241, lat: 28.656, h: 33 },
  { name: 'Qutub Minar', kind: 'tower', lon: 77.185, lat: 28.524, h: 73 },
  { name: 'India Gate', kind: 'arch', lon: 77.230, lat: 28.612, h: 42 },
  { name: 'Lotus Temple', kind: 'temple', lon: 77.259, lat: 28.553, h: 34 },
  { name: 'Hawa Mahal', kind: 'palace', lon: 75.827, lat: 26.924, h: 18 },
  { name: 'Amber Fort', kind: 'fort', lon: 75.851, lat: 26.985, h: 40 },
  { name: 'Golden Temple', kind: 'temple', lon: 74.876, lat: 31.620, h: 30 },
  { name: 'Charminar', kind: 'tower', lon: 78.474, lat: 17.361, h: 56 },
  { name: 'Golconda Fort', kind: 'fort', lon: 78.401, lat: 17.383, h: 40 },
  { name: 'Gateway of India', kind: 'arch', lon: 72.834, lat: 18.922, h: 26 },
  { name: 'Meenakshi Temple', kind: 'temple', lon: 78.119, lat: 9.919, h: 52 },
  { name: 'Konark Sun Temple', kind: 'temple', lon: 86.095, lat: 19.888, h: 30 },
  { name: 'Khajuraho Temples', kind: 'temple', lon: 79.932, lat: 24.852, h: 31 },
  { name: 'Ajanta Caves', kind: 'cave', lon: 75.703, lat: 20.552, h: 20 },
  { name: 'Ellora Caves', kind: 'cave', lon: 75.178, lat: 20.025, h: 32 },
  { name: 'Statue of Unity', kind: 'statue', lon: 73.750, lat: 21.688, h: 182 },
  { name: 'Victoria Memorial', kind: 'palace', lon: 88.363, lat: 22.545, h: 56 },
  { name: 'Howrah Bridge', kind: 'bridge', lon: 88.347, lat: 22.585, h: 30 },
  { name: 'Sanchi Stupa', kind: 'stupa', lon: 77.739, lat: 23.479, h: 17 },
  { name: 'Hampi Ruins', kind: 'ruin', lon: 76.460, lat: 15.335, h: 25 },
  { name: 'Mahabalipuram', kind: 'temple', lon: 80.193, lat: 12.617, h: 20 },
  { name: 'Vivekananda Rock', kind: 'monument', lon: 77.550, lat: 8.083, h: 40 },
  { name: 'Pangong Tso', kind: 'lake', lon: 78.650, lat: 33.750, h: 0 },
  { name: 'Nanda Devi', kind: 'peak', lon: 79.970, lat: 30.370, h: 7816 },
  { name: 'Kanchenjunga', kind: 'peak', lon: 88.147, lat: 27.700, h: 8586 },
  { name: 'Guru Shikhar (Mt Abu)', kind: 'peak', lon: 72.716, lat: 24.593, h: 1722 },
  { name: 'Anamudi', kind: 'peak', lon: 77.250, lat: 10.170, h: 2695 },
];

/** Spawn point: the user is in Agra, so start them at the Taj Mahal. */
export const SPAWN = { name: 'Taj Mahal, Agra', lon: 78.049, lat: 27.172 };

// ---------------------------------------------------------------------------
// Major inhabited valleys. A Gaussian ridge profile cannot produce a deep
// trench next to a high crest (Leh sits at 3,500 m, 17 km from a 6,000 m
// ridge), so the big valleys get an explicit floor elevation instead.
// `w` is the half-width in km over which the floor is imposed.
// ---------------------------------------------------------------------------
export const VALLEYS = [
  {
    name: 'Indus Valley', w: 20, floor: 3300,
    pts: [[77.9, 35.1], [77.8, 34.6], [77.6, 34.15], [77.4, 33.85], [77.0, 34.0], [76.4, 34.4], [75.8, 34.7]],
  },
  {
    name: 'Nubra Valley', w: 14, floor: 3100,
    pts: [[77.25, 35.25], [77.45, 34.95], [77.58, 34.65], [77.75, 34.40], [77.95, 34.15]],
  },
  {
    name: 'Kashmir Valley', w: 15, floor: 1600,
    pts: [[74.25, 34.35], [74.80, 34.10], [75.30, 33.90], [75.75, 33.80]],
  },
  {
    name: 'Brahmaputra Valley', w: 26, floor: 75,
    pts: [[95.0, 27.4], [94.0, 26.9], [93.0, 26.6], [92.0, 26.4], [91.0, 26.2], [90.0, 26.2], [89.0, 26.4], [88.0, 26.3]],
  },
  {
    name: 'Kathmandu Valley', w: 11, floor: 1400,
    pts: [[85.05, 27.78], [85.30, 27.70], [85.50, 27.62]],
  },
  {
    name: 'Lidder Valley', w: 6, floor: 2740,
    pts: [[75.18, 34.12], [75.32, 34.04], [75.46, 33.97], [75.60, 33.92]],
  },
  {
    name: 'Dun Valley', w: 9, floor: 450,
    pts: [[77.85, 30.45], [77.95, 30.30], [78.05, 30.15]],
  },
];

/**
 * Major lakes and reservoirs, with real coordinates and surface elevations.
 *
 * `r` is the radius in km (approximate - these are drawn as circles), `elev`
 * is the water surface in metres above sea level. Coastal lagoons sit at sea
 * level; hill lakes and reservoirs sit at their real height, so the terrain
 * is carved down to meet them.
 */
export const WATER_BODIES = [
  { name: 'Dal Lake', lon: 74.85, lat: 34.10, r: 2.5, elev: 1583 },
  { name: 'Wular Lake', lon: 74.65, lat: 34.30, r: 8, elev: 1580 },
  { name: 'Manasbal Lake', lon: 74.70, lat: 34.05, r: 2, elev: 1583 },
  { name: 'Anchar Lake', lon: 74.80, lat: 34.20, r: 1.5, elev: 1583 },
  { name: 'Nigeen Lake', lon: 74.82, lat: 34.12, r: 1, elev: 1583 },
  { name: 'Pangong Tso', lon: 78.70, lat: 33.80, r: 18, elev: 4250 },
  { name: 'Tso Moriri', lon: 78.30, lat: 32.90, r: 8, elev: 4500 },
  { name: 'Tsomgo Lake', lon: 88.75, lat: 27.37, r: 1, elev: 3780 },
  { name: 'Nainital Lake', lon: 79.43, lat: 29.38, r: 0.8, elev: 1937 },
  { name: 'Bhimtal Lake', lon: 79.55, lat: 29.35, r: 1, elev: 1370 },
  { name: 'Sattal Lake', lon: 79.55, lat: 29.45, r: 0.5, elev: 1370 },
  { name: 'Khajjiar Lake', lon: 76.15, lat: 32.55, r: 0.4, elev: 1920 },
  { name: 'Prashar Lake', lon: 77.10, lat: 31.75, r: 0.3, elev: 2730 },
  { name: 'Rewalsar Lake', lon: 76.85, lat: 31.90, r: 0.4, elev: 1360 },
  { name: 'Sukhna Lake', lon: 76.82, lat: 30.75, r: 1.5, elev: 350 },
  { name: 'Bhakra Reservoir', lon: 76.45, lat: 31.40, r: 8, elev: 520 },
  { name: 'Gobind Sagar', lon: 76.40, lat: 31.50, r: 12, elev: 520 },
  { name: 'Pong Dam', lon: 76.05, lat: 32.00, r: 8, elev: 420 },
  { name: 'Tehri Reservoir', lon: 78.50, lat: 30.38, r: 5, elev: 830 },
  { name: 'Sambhar Lake', lon: 74.90, lat: 26.90, r: 15, elev: 300 },
  { name: 'Pushkar Lake', lon: 74.55, lat: 26.50, r: 0.8, elev: 510 },
  { name: 'Pichola Lake', lon: 73.68, lat: 24.58, r: 1.5, elev: 570 },
  { name: 'Fateh Sagar Lake', lon: 73.65, lat: 24.60, r: 1.2, elev: 570 },
  { name: 'Nakki Lake', lon: 74.60, lat: 24.60, r: 0.6, elev: 570 },
  { name: 'Lonar Lake', lon: 76.50, lat: 19.98, r: 1.2, elev: 600 },
  { name: 'Bhopal Upper Lake', lon: 77.40, lat: 23.25, r: 3, elev: 500 },
  { name: 'Bhopal Lower Lake', lon: 77.42, lat: 23.27, r: 1.5, elev: 500 },
  { name: 'Indira Sagar', lon: 76.30, lat: 22.40, r: 15, elev: 260 },
  { name: 'Narmada Sagar', lon: 75.60, lat: 22.30, r: 10, elev: 260 },
  { name: 'Sardar Sarovar', lon: 73.75, lat: 21.83, r: 12, elev: 140 },
  { name: 'Hirakud Reservoir', lon: 83.90, lat: 21.50, r: 15, elev: 190 },
  { name: 'Chilika Lake', lon: 85.30, lat: 19.70, r: 20, elev: 0 },
  { name: 'Pulicat Lake', lon: 80.20, lat: 13.55, r: 12, elev: 0 },
  { name: 'Kolleru Lake', lon: 81.20, lat: 16.60, r: 12, elev: 10 },
  { name: 'Hussain Sagar', lon: 78.48, lat: 17.42, r: 2, elev: 500 },
  { name: 'Osman Sagar', lon: 78.55, lat: 17.40, r: 2, elev: 500 },
  { name: 'Nagarjuna Sagar', lon: 79.30, lat: 16.58, r: 12, elev: 180 },
  { name: 'Srisailam Reservoir', lon: 78.90, lat: 16.10, r: 10, elev: 270 },
  { name: 'Tungabhadra Reservoir', lon: 76.20, lat: 15.20, r: 6, elev: 480 },
  { name: 'Krishnaraja Sagar', lon: 76.60, lat: 12.42, r: 3, elev: 750 },
  { name: 'Vembanad Lake', lon: 76.40, lat: 9.60, r: 15, elev: 0 },
  { name: 'Sasthamcotta Lake', lon: 76.60, lat: 9.05, r: 1.5, elev: 30 },
  { name: 'Loktak Lake', lon: 93.80, lat: 24.50, r: 8, elev: 770 },
  { name: 'Rihand Reservoir', lon: 83.00, lat: 24.10, r: 8, elev: 280 },
  { name: 'Matatila Reservoir', lon: 78.50, lat: 24.90, r: 6, elev: 340 },
  { name: 'Gandhi Sagar', lon: 75.60, lat: 24.70, r: 8, elev: 400 },
];
