export interface Checkpoint {
  id: string;
  name: string;
  icon: string;
  height: number;
  /** SVG path in a 100x100 box with the base at y=100 */
  silhouette: string;
  /** Something up in the sky: shown as a marker at its altitude, not a ground-standing silhouette. */
  aloft?: true;
}

export const CHECKPOINTS: Checkpoint[] = [
  {
    id: 'coffee-table',
    name: 'Coffee table',
    icon: '☕',
    height: 0.45,
    silhouette: 'M4 40 H96 V52 H90 V100 H82 V52 H18 V100 H10 V52 H4 Z',
  },
  {
    id: 'kitchen-bench',
    name: 'Kitchen bench',
    icon: '🍳',
    height: 0.9,
    silhouette: 'M0 18 H100 V32 H96 V100 H4 V32 H0 Z',
  },
  {
    id: 'you',
    name: 'You',
    icon: '🧍',
    height: 1.75,
    silhouette:
      'M50 2 a9 9 0 1 0 0.1 0 Z M36 24 H64 L70 58 H62 L60 100 H52 L50 68 L48 100 H40 L38 58 H30 Z',
  },
  {
    id: 'front-door',
    name: 'Front door',
    icon: '🚪',
    height: 2.1,
    silhouette: 'M24 0 H76 V100 H24 Z M64 50 a4 4 0 1 0 0.1 0 Z',
  },
  {
    id: 'basketball-hoop',
    name: 'Basketball hoop',
    icon: '🏀',
    height: 3.05,
    silhouette: 'M46 100 V32 H20 V0 H72 V32 H58 V100 Z M72 18 H92 V23 H72 Z',
  },
  {
    id: 'double-decker-bus',
    name: 'Double-decker bus',
    icon: '🚌',
    height: 4.4,
    silhouette:
      'M3 100 V16 Q3 8 11 8 H89 Q97 8 97 16 V100 H82 A8 8 0 0 0 66 100 H34 A8 8 0 0 0 18 100 Z',
  },
  {
    id: 'giraffe',
    name: 'Giraffe',
    icon: '🦒',
    height: 5.5,
    silhouette:
      'M22 100 V62 Q20 50 30 48 L56 46 L60 20 L56 12 L66 4 L80 8 L82 14 L72 18 L70 50 L78 56 V100 H72 V66 H62 V100 H56 V64 H36 V100 H30 V66 H28 V100 Z',
  },
  {
    id: 'two-storey-house',
    name: 'Two-storey house',
    icon: '🏠',
    height: 9,
    silhouette: 'M6 100 V46 L50 10 L94 46 V100 Z M68 10 H80 V30 L68 20 Z',
  },
  {
    id: 'power-pole',
    name: 'Power pole',
    icon: '⚡',
    height: 12,
    silhouette: 'M47 100 V2 H53 V100 Z M16 12 H84 V18 H16 Z M26 28 H74 V33 H26 Z',
  },
  {
    id: 'christ-the-redeemer',
    name: 'Christ the Redeemer',
    icon: '✝️',
    height: 30,
    silhouette:
      'M30 100 V82 H38 V42 L18 36 L2 32 V25 L38 29 L42 22 A8 8 0 0 1 58 22 L62 29 L98 25 V32 L82 36 L62 42 V82 H70 V100 Z',
  },
  {
    id: 'leaning-tower-of-pisa',
    name: 'Leaning Tower of Pisa',
    icon: '🗼',
    height: 56,
    silhouette:
      'M24 100 L40 8 H46 L48 2 H62 L64 8 H70 L58 100 Z',
  },
  {
    id: 'statue-of-liberty',
    name: 'Statue of Liberty',
    icon: '🗽',
    height: 93,
    silhouette:
      'M26 100 V90 H30 V74 H40 L41 52 L42 38 L38 14 L36 12 V6 L38 0 L40 6 V12 L41 15 L45 33 L46 29 L43 26 L46 26 L47 21 L49 25 L51 20 L52 25 L55 22 L54 27 L57 26 L54 29 L55 33 L58 34 L60 44 L63 44 V56 L60 56 V74 H70 V90 H74 V100 Z',
  },
  {
    id: 'great-pyramid',
    name: 'Great Pyramid',
    icon: '🔺',
    height: 139,
    silhouette: 'M2 100 L50 6 L98 100 Z',
  },
  {
    id: 'eiffel-tower',
    name: 'Eiffel Tower',
    icon: '🇫🇷',
    height: 330,
    silhouette:
      'M50 0 L54 20 L58 38 H62 L66 62 Q72 82 84 100 H70 Q62 84 50 84 Q38 84 30 100 H16 Q28 82 34 62 L38 38 H42 L46 20 Z',
  },
  {
    id: 'empire-state-building',
    name: 'Empire State Building',
    icon: '🏙️',
    height: 443,
    silhouette:
      'M36 100 V58 H32 V46 H38 V34 H43 V22 H47 V8 H49.5 V0 H50.5 V8 H53 V22 H57 V34 H62 V46 H68 V58 H64 V100 Z',
  },
  {
    id: 'burj-khalifa',
    name: 'Burj Khalifa',
    icon: '🌆',
    height: 828,
    silhouette:
      'M30 100 V72 H38 V54 H44 V34 H48 V12 H49.5 V0 H50.5 V12 H52 V34 H56 V54 H62 V72 H70 V100 Z',
  },
  {
    id: 'mount-everest',
    name: 'Mount Everest',
    icon: '🏔️',
    height: 8849,
    silhouette: 'M0 100 L22 56 L30 62 L50 6 L58 24 L64 20 L100 100 Z',
  },
  {
    id: 'cruising-altitude',
    name: 'Cruising altitude',
    icon: '✈️',
    height: 11000,
    aloft: true,
    silhouette:
      'M2 80 L10 62 H18 L24 76 H58 L38 40 H50 L82 72 H96 Q100 80 96 88 H70 L50 100 H40 L50 88 H10 Z',
  },
  {
    id: 'weather-balloon',
    name: 'Weather balloon',
    icon: '🎈',
    height: 35000,
    aloft: true,
    silhouette:
      'M50 0 C80 0 88 30 70 62 L54 76 V84 H58 V100 H42 V84 H46 V76 L30 62 C12 30 20 0 50 0 Z',
  },
  {
    id: 'karman-line',
    name: 'Kármán line (space)',
    icon: '🚀',
    height: 100000,
    aloft: true,
    silhouette:
      'M36 100 L44 80 V30 Q50 0 56 30 V80 L64 100 Z',
  },
];
