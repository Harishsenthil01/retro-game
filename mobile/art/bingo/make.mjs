// Draws Paper Bingo's crayon and marker (the desk: desk.mjs). node make.mjs <sharp's folder> <out>
import { createRequire } from 'node:module';
const [, , from, out] = process.argv;
const sharp = createRequire(from + '/package.json')('sharp');
/* ---------- strokes: white shapes with a rough edge and grain, coloured in the app with tintColor */
const stroke = async (file, w, h, body, { rough, grain, freq, cut }) => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><filter id="r" x="-10%" y="-40%" width="120%" height="180%">
    <feTurbulence type="fractalNoise" baseFrequency="${rough[0]}" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="${rough[1]}" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="9" result="g"/><feColorMatrix in="g" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 ${grain} ${cut}" result="m"/><feComposite in="d" in2="m" operator="in"/></filter></defs>
    <g filter="url(#r)" stroke="#fff" fill="none" stroke-linecap="round">${body}</g></svg>`;
  await sharp(Buffer.from(svg)).png({ compressionLevel: 9, palette: false }).toFile(`${out}/${file}`);
};
// One crayon line, pressed harder at the start.
await stroke('crayon.png', 420, 72, '<path d="M24 40C110 27 200 47 292 34S376 36 397 33" stroke-width="33"/><path d="M24 37C130 31 250 42 330 34" stroke-width="22"/>', { rough: [0.045, 11], grain: 7, freq: '0.30 0.40', cut: -1.85 });
// One pull of a highlighter: flat, with streaks along it.
await stroke('marker.png', 700, 120, '<path d="M50 62C230 54 420 66 650 58" stroke-width="88" stroke-linecap="butt"/><path d="M34 44C240 38 440 50 664 40" stroke-width="34" stroke-linecap="butt"/><path d="M38 82C240 76 430 86 660 78" stroke-width="34" stroke-linecap="butt"/>', { rough: [0.02, 9], grain: 3.4, freq: '0.004 0.16', cut: -0.62 });
console.log('done');
