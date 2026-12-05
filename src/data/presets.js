// Ready-made dressed characters shown on first open.
export const PRESETS = [
  {
    id: 'street',
    name: 'Street Rider',
    avatar: { gender: 'male', height: 183, build: 'athletic', skin: 2, hairStyle: 'quiff', hairColor: 1, face: 4 },
    outfit: {
      inner: { type: 'tshirt-printed', color: '#eae3d2', fabric: 'cotton', size: 'M' },
      mid: { type: 'hoodie-oversize', color: '#7a62c9', fabric: 'cotton', size: 'M' },
      bottom: { type: 'baggy-jeans', color: '#4f6f9c', fabric: 'denim', size: 'M' },
      shoes: { type: 'chunky', color: '#a2a5ad', fabric: 'leather', size: 'M' },
    },
  },
  {
    id: 'minimal',
    name: 'Urban Minimal',
    avatar: { gender: 'female', height: 169, build: 'slim', skin: 1, hairStyle: 'bob', hairColor: 0, face: 1 },
    outfit: {
      inner: { type: 'tshirt-slim', color: '#f1f1f3', fabric: 'cotton', size: 'M' },
      bottom: { type: 'wide-pants', color: '#34363d', fabric: 'cotton', size: 'M' },
      shoes: { type: 'lowtop', color: '#f0f0f0', fabric: 'leather', size: 'M' },
      eyewear: { type: 'sunglasses', color: '#15161a' },
    },
  },
  {
    id: 'downtown',
    name: 'Downtown',
    avatar: { gender: 'male', height: 177, build: 'regular', skin: 3, hairStyle: 'curly', hairColor: 0, face: 2 },
    outfit: {
      inner: { type: 'tshirt-regular', color: '#f1f1f3', fabric: 'cotton', size: 'M' },
      outer: { type: 'leather-jacket', color: '#1b1b1d', fabric: 'leather', size: 'M' },
      bottom: { type: 'slim-jeans', color: '#222f4a', fabric: 'denim', size: 'M' },
      shoes: { type: 'boots', color: '#1d1c1b', fabric: 'leather', size: 'M' },
    },
  },
  {
    id: 'sport',
    name: 'Sport Mode',
    avatar: { gender: 'female', height: 173, build: 'athletic', skin: 4, hairStyle: 'ponytail', hairColor: 1, face: 3 },
    outfit: {
      inner: { type: 'tshirt-slim', color: '#c8e04a', fabric: 'polyester', size: 'M' },
      outer: { type: 'windbreaker', color: '#2f3138', fabric: 'nylon', size: 'M' },
      bottom: { type: 'joggers', color: '#1c1d20', fabric: 'polyester', size: 'M' },
      shoes: { type: 'running', color: '#c8e04a', fabric: 'mesh', size: 'M' },
      wrist: { type: 'watch', color: '#23252c' },
    },
  },
  {
    id: 'campus',
    name: 'Campus',
    avatar: { gender: 'male', height: 191, build: 'broad', skin: 0, hairStyle: 'short', hairColor: 3, face: 0 },
    outfit: {
      inner: { type: 'shirt', color: '#8fb0d9', fabric: 'cotton', size: 'M' },
      mid: { type: 'sweater', color: '#cdbfa6', fabric: 'wool', size: 'M' },
      bottom: { type: 'classic-pants', color: '#222c45', fabric: 'polyester', size: 'M' },
      shoes: { type: 'casual', color: '#d9d2c0', fabric: 'cotton', size: 'M' },
      headwear: { type: 'cap', color: '#b52f2f', fabric: 'cotton' },
    },
  },
  {
    id: 'winter',
    name: 'Winter Walk',
    avatar: { gender: 'female', height: 160, build: 'regular', skin: 5, hairStyle: 'bun', hairColor: 6, face: 1 },
    outfit: {
      inner: { type: 'sweatshirt', color: '#b5b0a4', fabric: 'cotton', size: 'M' },
      outer: { type: 'winter-jacket', color: '#1d2433', fabric: 'nylon', size: 'M' },
      bottom: { type: 'cargo', color: '#222326', fabric: 'cotton', size: 'M' },
      shoes: { type: 'trail', color: '#58704a', fabric: 'nylon', size: 'M' },
    },
  },
];
export const presetById = (id) => PRESETS.find((p) => p.id === id);
