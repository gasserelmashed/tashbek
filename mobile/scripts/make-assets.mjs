// Draws the source images that `npm run assets` turns into every icon and splash size.
// Run from mobile/: node scripts/make-assets.mjs
import sharp from "sharp";

const INK = "#0a0a0a", PAPER = "#ffffff", NIGHT = "#0a0a0a";
// The mark (ت as a solid dot and an open ring joined by a thread over a bowl), one colour, in a 48x48 box.
const mark = (bowl, thread, dot1) => `
  <path d="M11 23c0 8 5.8 13.5 13 13.5S37 31 37 23" fill="none" stroke="${bowl}" stroke-width="5" stroke-linecap="round"/>
  <path d="M18 14h8" stroke="${thread}" stroke-width="2.5" stroke-linecap="round"/>
  <circle cx="18" cy="14" r="4" fill="${dot1}"/><circle cx="30" cy="14" r="3" fill="none" stroke="${dot1}" stroke-width="2"/>`;

// Centre the 48-box mark (its ink spans roughly x 9..39, y 9..39) at `scale` of the canvas.
const svg = (size, bg, scale, colors) => {
  const s = (size * scale) / 30, off = size / 2 - 24 * s;
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${bg ? `<rect width="${size}" height="${size}" fill="${bg}"/>` : ""}
    <g transform="translate(${off} ${off + s}) scale(${s})">${mark(...colors)}</g></svg>`);
};
const out = (buf, file) => sharp(buf).png().toFile(`assets/${file}`).then(() => console.log("wrote", file));

await out(svg(1024, INK, 0.56, ["#fff", "#fff", "#fff"]), "icon-only.png");          // iOS + legacy Android
await out(svg(1024, null, 0.36, ["#fff", "#fff", "#fff"]), "icon-foreground.png");      // Android adaptive, inside the safe zone
await out(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024"><rect width="1024" height="1024" fill="${INK}"/></svg>`), "icon-background.png");
await out(svg(2732, PAPER, 0.16, [INK, INK, INK]), "splash.png");
await out(svg(2732, NIGHT, 0.16, ["#fff", "#fff", "#fff"]), "splash-dark.png");
