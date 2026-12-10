// Premium duotone glyphs: a soft filled body (accent, low opacity) under a crisp round-cap line, drawn on one
// 24-unit grid so every icon has the same weight and optical size. `GlyphTile` is the matching icon tile: one deep
// navy squircle (red only for the danger zone) with a top gloss and a hairline edge — the same tile on every card,
// so the page reads as one colour, not a rainbow.
import { View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Grad } from '@/components/cp';

const SHIELD = 'M12 3l7 2.6v5.6c0 4.6-3 8.2-7 9.8-4-1.6-7-5.2-7-9.8V5.6z';
const HEAD = 'M15.6 7.8a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 0 1 7.2 0z';
const BELL = 'M6 16.5v-5a6 6 0 0 1 12 0v5l1.5 1.8a.4.4 0 0 1-.3.7H4.8a.4.4 0 0 1-.3-.7z';
const LOCKBODY = 'M6.5 10.5h11A1.5 1.5 0 0 1 19 12v7a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19v-7a1.5 1.5 0 0 1 1.5-1.5z';
const CARD = 'M5 5h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z';
const CUPS = 'M4.5 14.5h1.2A1.3 1.3 0 0 1 7 15.8v2.4a1.3 1.3 0 0 1-1.3 1.3H5.5a1 1 0 0 1-1-1z M19.5 14.5h-1.2a1.3 1.3 0 0 0-1.3 1.3v2.4a1.3 1.3 0 0 0 1.3 1.3h.2a1 1 0 0 0 1-1z';
const PANS = 'M2.5 13a2.5 2.5 0 0 0 5 0z M16.5 13a2.5 2.5 0 0 0 5 0z';
const TRI = 'M10.3 4.6a2 2 0 0 1 3.4 0l7.6 13.2a2 2 0 0 1-1.7 3H4.4a2 2 0 0 1-1.7-3z';
const CIRC = 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z';
const BOARD = 'M7.5 4.5h9A1.5 1.5 0 0 1 18 6v13.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 19.5V6a1.5 1.5 0 0 1 1.5-1.5z';
const PIN = 'M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z';
const LENS = 'M15.5 13a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0z';
const BUBBLE = 'M20.5 11.5a8.5 8.5 0 0 1-12.4 7.6L3.5 20.5l1.4-4.4A8.5 8.5 0 1 1 20.5 11.5z';
const ENV = 'M5 5.5h14A2 2 0 0 1 21 7.5v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z';
const DOC = 'M14 3H7.5A1.5 1.5 0 0 0 6 4.5v15A1.5 1.5 0 0 0 7.5 21h10a1.5 1.5 0 0 0 1.5-1.5V8z';
const PHONE = 'M5 4h3.2l1.6 4-2 1.3a11 11 0 0 0 4.9 4.9l1.3-2 4 1.6V17a2 2 0 0 1-2 2A15 15 0 0 1 3 6a2 2 0 0 1 2-2z';

/** f = the soft filled body, l = the line on top */
export const GLYPHS: Record<string, { f?: string; l: string }> = {
  expand: { l: 'M4 9.5V4h5.5 M20 9.5V4h-5.5 M4 14.5V20h5.5 M20 14.5V20h-5.5 M4 4l5.5 5.5 M20 4l-5.5 5.5 M4 20l5.5-5.5 M20 20l-5.5-5.5' },
  user: { f: HEAD + ' M4.5 20c.7-3.6 3.7-5.8 7.5-5.8s6.8 2.2 7.5 5.8z', l: HEAD + ' M4.5 20c.7-3.6 3.7-5.8 7.5-5.8s6.8 2.2 7.5 5.8' },
  shield: { f: SHIELD, l: SHIELD + ' M8.8 12.2l2.2 2.2 4.3-4.5' },
  building: {
    f: 'M5 20.5V5.5a1 1 0 0 1 .7-1l6-2a1 1 0 0 1 1.3 1v17z',
    l: 'M3 20.5h18 M5 20.5V5.5a1 1 0 0 1 .7-1l6-2a1 1 0 0 1 1.3 1v17 M13 9h5a1 1 0 0 1 1 1v10.5 M8 8h1.5 M8 11.5h1.5 M8 15h1.5 M15.5 13h1 M15.5 16.5h1',
  },
  truck: {
    f: 'M3.5 5.5h9a1 1 0 0 1 1 1v10h-11v-10a1 1 0 0 1 1-1z',
    l: 'M13.5 16.5V6.5a1 1 0 0 0-1-1h-9a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h1 M13.5 9h3.8l3.2 3.6v3a1 1 0 0 1-1 1h-.8 M8.5 16.5h6.5 M8.5 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z M19 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  },
  lock: { f: LOCKBODY, l: LOCKBODY + ' M8 10.5V7.5a4 4 0 0 1 8 0v3 M12 14.5v2.2' },
  bell: { f: BELL, l: BELL + ' M10 21h4' },
  card: { f: CARD, l: CARD + ' M3 9.5h18 M7 15h3' },
  support: { f: CUPS, l: 'M4.5 15v-3a7.5 7.5 0 0 1 15 0v3 M19.5 18.5c0 1.2-1.4 2-3 2h-3 ' + CUPS },
  scale: { f: PANS, l: 'M12 3.5v17 M8 20.5h8 M5 6.5h14 M5 6.5L2.5 13 M5 6.5L7.5 13 M19 6.5L16.5 13 M19 6.5L21.5 13 ' + PANS },
  alert: { f: TRI, l: TRI + ' M12 9.5v4.2 M12 17v.1' },
  'alert-circle': { f: CIRC, l: CIRC + ' M12 7.8v5 M12 16.2v.1' },
  clock: { f: CIRC, l: CIRC + ' M12 7.5V12l3 2' },
  clipboard: {
    f: BOARD,
    l: BOARD + ' M9.5 3h5a.5.5 0 0 1 .5.5V5a.5.5 0 0 1-.5.5h-5A.5.5 0 0 1 9 5V3.5a.5.5 0 0 1 .5-.5z M9 11h6 M9 14.5h6 M9 18h3.5',
  },
  pin: { f: PIN, l: PIN + ' M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z' },
  wallet: { f: 'M4 8h16v12H6.5A2.5 2.5 0 0 1 4 17.5z', l: 'M18 5H6.5A2.5 2.5 0 0 0 4 7.5v10A2.5 2.5 0 0 0 6.5 20H20V8H6.5 M15.5 14h1.5' },
  sliders: {
    f: 'M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0z M11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
    l: 'M4 7h9 M17 7h3 M4 17h3 M11 17h9 M17 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0z M11 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  },
  camera: { f: LENS, l: 'M4.5 8h2.6l1.6-2.5h6.6L16.9 8h2.6A1.5 1.5 0 0 1 21 9.5v8a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5v-8A1.5 1.5 0 0 1 4.5 8z ' + LENS },
  chat: { f: BUBBLE, l: BUBBLE + ' M8.5 11.5h.01 M12 11.5h.01 M15.5 11.5h.01' },
  mail: { f: ENV, l: ENV + ' M3.5 7l8.5 6 8.5-6' },
  phone: { f: PHONE, l: PHONE },
  doc: { f: DOC, l: DOC + ' M14 3v5h5 M9 13h7 M9 16.5h5' },
  download: { l: 'M12 4v11 M7.5 10.5L12 15l4.5-4.5 M5 19.5h14' },
  check: { l: 'M5 12.5l4.5 4.5L19 7.5' },
  volume: { f: 'M4 9.5h3l4.5-3.5v12L7 14.5H4z', l: 'M4 9.5h3l4.5-3.5v12L7 14.5H4z M15 9.5a3.5 3.5 0 0 1 0 5 M17.6 7a7 7 0 0 1 0 10' },
  mute: { f: 'M4 9.5h3l4.5-3.5v12L7 14.5H4z', l: 'M4 9.5h3l4.5-3.5v12L7 14.5H4z M16 9.5l5 5 M21 9.5l-5 5' },
  chevron: { l: 'M9 6l6 6-6 6' },
  nav: { f: 'M3 11.5 21 3l-8.5 18-1.7-7.8z', l: 'M3 11.5 21 3l-8.5 18-1.7-7.8z' },
  flask: { f: 'M7.2 15h9.6l2.2 4a2 2 0 0 1-1.8 3H6.8A2 2 0 0 1 5 19z', l: 'M9 3h6 M10 3v6l-5 9.5A2 2 0 0 0 6.8 21.5h10.4a2 2 0 0 0 1.8-3L14 9V3 M7.5 15h9' },
  stop: { f: 'M8 6.5h8A1.5 1.5 0 0 1 17.5 8v8a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 16V8A1.5 1.5 0 0 1 8 6.5z', l: 'M8 6.5h8A1.5 1.5 0 0 1 17.5 8v8a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 16V8A1.5 1.5 0 0 1 8 6.5z' },
  x: { l: 'M6 6l12 12 M18 6L6 18' },
  route: { l: 'M8.6 19a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0z M20.6 5a2.6 2.6 0 1 1-5.2 0 2.6 2.6 0 0 1 5.2 0z M8 17c6-2 2-8 8-10' },
  sun: { f: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z', l: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z M12 2.8v1.9 M12 19.3v1.9 M2.8 12h1.9 M19.3 12h1.9 M5.5 5.5l1.35 1.35 M17.15 17.15l1.35 1.35 M5.5 18.5l1.35-1.35 M17.15 6.85l1.35-1.35' },
  moon: { f: 'M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6z', l: 'M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6z' },
  gift: {
    f: 'M4.5 11h15v8.5a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z',
    l: 'M3.5 7.5h17v3.5h-17z M4.5 11v8.5a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1V11 M12 7.5v13 M12 7.5C10.6 4.2 7 3.9 7 5.9c0 1.4 2.4 1.6 5 1.6z M12 7.5c1.4-3.3 5-3.6 5-1.6 0 1.4-2.4 1.6-5 1.6z',
  },
  grid: {
    f: 'M4 4h6.5v6.5H4z M13.5 13.5H20V20h-6.5z',
    l: 'M5 4h4.5a1 1 0 0 1 1 1v4.5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M14.5 4H19a1 1 0 0 1 1 1v4.5a1 1 0 0 1-1 1h-4.5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z M5 13.5h4.5a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1v-4.5a1 1 0 0 1 1-1z M14.5 13.5H19a1 1 0 0 1 1 1V19a1 1 0 0 1-1 1h-4.5a1 1 0 0 1-1-1v-4.5a1 1 0 0 1 1-1z',
  },
  trash: {
    f: 'M6.5 7.5h11l-.8 11.6a1.5 1.5 0 0 1-1.5 1.4H8.8a1.5 1.5 0 0 1-1.5-1.4z',
    l: 'M6.5 7.5h11l-.8 11.6a1.5 1.5 0 0 1-1.5 1.4H8.8a1.5 1.5 0 0 1-1.5-1.4z M4.5 7.5h15 M9.5 7.5V5a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v2.5 M10.5 11v6 M13.5 11v6',
  },
  share: { f: 'M6 10.5h12v9a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z', l: 'M9 10.5H7a1 1 0 0 0-1 1v8a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-8a1 1 0 0 0-1-1h-2 M12 3.5v11 M8.5 7L12 3.5 15.5 7' },
  star: { f: 'M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z', l: 'M12 3.5l2.6 5.3 5.8.8-4.2 4.1 1 5.8L12 16.8l-5.2 2.7 1-5.8-4.2-4.1 5.8-.8z' },
  medal: { f: 'M17 15a5 5 0 1 1-10 0 5 5 0 0 1 10 0z', l: 'M17 15a5 5 0 1 1-10 0 5 5 0 0 1 10 0z M8.6 11.2L6 3.5h4l2 4.6 M15.4 11.2L18 3.5h-4l-2 4.6 M12 12.8v4.4' },
  chart: { f: 'M10.3 8.5h3.4V20h-3.4z M16.6 4.5H20V20h-3.4z', l: 'M4 20.5h16 M5.2 13h2.6a.7.7 0 0 1 .7.7V20H4.5v-6.3a.7.7 0 0 1 .7-.7z M11 8.5h2a.7.7 0 0 1 .7.7V20h-3.4V9.2a.7.7 0 0 1 .7-.7z M17.3 4.5h2a.7.7 0 0 1 .7.7V20h-3.4V5.2a.7.7 0 0 1 .7-.7z' },
  fuel: { f: 'M5.5 3.5h7a1 1 0 0 1 1 1v16h-9v-16a1 1 0 0 1 1-1z', l: 'M5.5 3.5h7a1 1 0 0 1 1 1v16h-9v-16a1 1 0 0 1 1-1z M3.5 20.5h11 M7 7h4v3.5H7z M13.5 10h1.6a1.4 1.4 0 0 1 1.4 1.4v4.4a1.3 1.3 0 0 0 2.6 0V8.6L16.6 6.1' },
  bolt: { f: 'M13.5 2.5L5 13.5h6.2l-1.2 8 8.5-11.2h-6.3z', l: 'M13.5 2.5L5 13.5h6.2l-1.2 8 8.5-11.2h-6.3z' },
  wrench: { f: 'M14.5 3.6a5 5 0 0 0-5.3 6.6l-5.6 5.6a2 2 0 0 0 2.8 2.8l5.6-5.6a5 5 0 0 0 6.6-5.3l-2.9 2.9-2.6-.6-.6-2.6z', l: 'M14.5 3.6a5 5 0 0 0-5.3 6.6l-5.6 5.6a2 2 0 0 0 2.8 2.8l5.6-5.6a5 5 0 0 0 6.6-5.3l-2.9 2.9-2.6-.6-.6-2.6z' },
  users: { f: 'M12.6 8a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0z M2.8 19.5c.6-3.2 3.3-5.2 6.5-5.2s5.9 2 6.5 5.2z', l: 'M12.6 8a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 0 1 6.6 0z M2.8 19.5c.6-3.2 3.3-5.2 6.5-5.2s5.9 2 6.5 5.2 M15 4.9a3.3 3.3 0 0 1 0 6.3 M17.4 14.6c2 .6 3.4 2.4 3.8 4.9' },
  info: { f: CIRC, l: CIRC + ' M12 11v5.5 M12 7.8v.2' },
  // Dispatcher (2.13): the web's globe / play / pause / call-direction / calendar / handshake icons, same grid
  eye: { f: 'M2.5 12C4.8 7.8 8.1 5.5 12 5.5s7.2 2.3 9.5 6.5c-2.3 4.2-5.6 6.5-9.5 6.5S4.8 16.2 2.5 12z', l: 'M2.5 12C4.8 7.8 8.1 5.5 12 5.5s7.2 2.3 9.5 6.5c-2.3 4.2-5.6 6.5-9.5 6.5S4.8 16.2 2.5 12z M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6z' },
  folder: { f: 'M3.5 7.5A1.5 1.5 0 0 1 5 6h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5v8.3a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z', l: 'M3.5 7.5A1.5 1.5 0 0 1 5 6h4.2l2 2.2H19a1.5 1.5 0 0 1 1.5 1.5v8.3a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5z M3.5 11h17' },
  globe: { f: CIRC, l: CIRC + ' M3 12h18 M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z' },
  play: { f: 'M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5A.8.8 0 0 0 8 5.2z', l: 'M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5A.8.8 0 0 0 8 5.2z' },
  pause: { f: 'M7 4.5h3v15H7z M14 4.5h3v15h-3z', l: 'M7.5 4.5h2a.5.5 0 0 1 .5.5v14a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5z M14.5 4.5h2a.5.5 0 0 1 .5.5v14a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1-.5-.5V5a.5.5 0 0 1 .5-.5z' },
  callin: { l: 'M17 7L7 17 M7 9.5V17h7.5' },
  callout: { l: 'M7 17L17 7 M9.5 7H17v7.5' },
  cal: { f: 'M4 9h16v10a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 19z', l: 'M5.5 5h13A1.5 1.5 0 0 1 20 6.5v12a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 18.5v-12A1.5 1.5 0 0 1 5.5 5z M4 9.5h16 M8.5 3v4 M15.5 3v4' },
  handshake: { f: 'M3 7.5l4-2 3 1.2L7 10l-4 3z', l: 'M11 17l2 2a2 2 0 0 0 3-3l-4-4 M14 14l2.5 2.5a2 2 0 0 0 3-3L15 9l-2-2-3 1-3-1-5 5 3 3 2-2 3 3' },
  send: { f: 'M20.5 3.5L3.5 10.6l6.6 3.3 3.3 6.6z', l: 'M20.5 3.5L3.5 10.6l6.6 3.3 3.3 6.6z M20.5 3.5l-10.4 10.4' },
  logout: { f:'M4 5.5A1.5 1.5 0 0 1 5.5 4H13v16H5.5A1.5 1.5 0 0 1 4 18.5z', l: 'M13 4H5.5A1.5 1.5 0 0 0 4 5.5v13A1.5 1.5 0 0 0 5.5 20H13 M16 8l4 4-4 4 M9.5 12H20' },
};

export function Glyph({ name, size = 20, color, accent, sw = 1.7, fill = 0.26 }: { name: string; size?: number; color: string; accent?: string; sw?: number; fill?: number }) {
  const g = GLYPHS[name];
  if (!g) return null;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {g.f ? <Path d={g.f} fill={accent || color} fillOpacity={fill} /> : null}
      <Path d={g.l} fill="none" stroke={color} strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

/** the one icon tile: deep navy (or red for danger), top gloss, hairline edge, soft lift; white line + blue body */
export function GlyphTile({ name, dark, danger, size = 40 }: { name: string; dark: boolean; danger?: boolean; size?: number }) {
  const r = Math.round(size * 0.32);
  const bg = danger ? (dark ? ['#5A1626', '#330C16'] : ['#F0445E', '#B4193A']) : dark ? ['#21406F', '#102140'] : ['#18355C', '#0A1830'];
  const edge = danger ? (dark ? 'rgba(248,113,113,0.32)' : 'rgba(255,255,255,0.16)') : dark ? 'rgba(130,185,255,0.26)' : 'rgba(255,255,255,0.12)';
  const glow = danger ? 'rgba(224,48,74,0.55)' : dark ? 'rgba(8,131,247,0.5)' : 'rgba(10,24,48,0.55)';
  const ink = danger && dark ? '#FCA5A5' : '#FFFFFF';
  const acc = danger ? (dark ? '#F87171' : '#FFFFFF') : '#4DA8FF';
  return (
    <View style={{ width: size, height: size, borderRadius: r, boxShadow: `0px 8px 18px -9px ${glow}` }}>
      <View style={{ flex: 1, borderRadius: r, borderWidth: 1, borderColor: edge, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        <Grad colors={bg} angle={155} />
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, height: size * 0.5 }}>
          <Grad colors={['rgba(255,255,255,0.16)', 'rgba(255,255,255,0)']} />
        </View>
        <Glyph name={name} size={Math.round(size * 0.5)} color={ink} accent={acc} sw={1.8} fill={danger ? 0.3 : 0.55} />
      </View>
    </View>
  );
}
