/** Yardline palette: white, black and orange only. Flat colours, no gradients. */
export const palette = {
  white: '#FFFFFF',
  paper: '#F6F6F4', // outside ground / background
  apron: '#ECECE9', // paved campus
  zoneFloor: '#E3E3DF', // storage zone pads
  line: '#FFFFFF', // painted lines
  mist: '#D8D8D4', // kerbs, light structure
  grey: '#9A9A96',
  charcoal: '#2B2B2B',
  graphite: '#3A3A38',
  ink: '#141414',
  orange: '#FF6A00',
  orangeLight: '#FF8A3D',
  orangePale: '#FFB27A',
  orangeDeep: '#D94F00',
} as const;

/** Tints used for ISO containers so stacks don't read as one flat block. */
export const containerTints = [palette.orange, palette.orangeLight, palette.orangeDeep, palette.orangePale] as const;
