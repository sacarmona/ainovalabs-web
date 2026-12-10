/*
  Genera los logos, favicons e imagen para compartir a partir de los SVG oficiales.
  Uso: node scripts/build-brand.cjs <carpeta con AINOVA_horizontal_color.svg>
  La imagen og-image.jpg se retoca sobre sí misma: solo se reemplaza el logo.
*/
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const src = process.argv[2];
const pub = path.join(__dirname, '..', 'public');
const official = fs.readFileSync(path.join(src, 'AINOVA_horizontal_color.svg'), 'utf8');

// Lienzo oficial sin el margen de 96 unidades
const full = official
  .replace(/viewBox="[^"]*"/, 'viewBox="0 0 5530 1688"')
  .replace(/width="5722" height="1880"/, 'width="5530" height="1688"');
// Variante para fondos oscuros: solo cambia el color del texto
const onDark = full.replace('fill="#0C3C64"', 'fill="#FFFFFF"');
const iconOnly = full.replace(/<g id="logotipo"[\s\S]*<\/g><\/g><\/svg>/, '</svg>');

(async () => {
  fs.writeFileSync(path.join(pub, 'images', 'logo-ainova.svg'), onDark);

  // Recorte exacto del isotipo (1 px = 1 unidad del viewBox)
  const { info } = await sharp(Buffer.from(iconOnly)).trim().png().toBuffer({ resolveWithObject: true });
  const x = -info.trimOffsetLeft;
  const y = -info.trimOffsetTop;
  const side = Math.max(info.width, info.height);
  const box = Math.round(side / 0.76);
  const vx = Math.round(x - (box - info.width) / 2);
  const vy = Math.round(y - (box - info.height) / 2);
  const inner = iconOnly.replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/<title>[^<]*<\/title>/, '');
  const icon = (radius) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vx} ${vy} ${box} ${box}" width="512" height="512">` +
    `<rect x="${vx}" y="${vy}" width="${box}" height="${box}" rx="${radius}" fill="#061024"/>${inner}</svg>`;

  const rounded = icon(Math.round(box * 0.2));
  fs.writeFileSync(path.join(pub, 'favicon.svg'), rounded);
  const png = (svg, size, name) => sharp(Buffer.from(svg)).resize(size, size).png().toFile(path.join(pub, name));
  await png(rounded, 16, 'favicon-16x16.png');
  await png(rounded, 32, 'favicon-32x32.png');
  await png(rounded, 48, 'favicon-48x48.png');
  await png(rounded, 192, 'icon-192.png');
  await png(icon(0), 180, 'apple-touch-icon.png'); // iOS redondea por su cuenta

  // favicon.ico: contenedor ICO con los PNG de 16, 32 y 48 px
  const sizes = [16, 32, 48];
  const imgs = sizes.map((s) => fs.readFileSync(path.join(pub, `favicon-${s}x${s}.png`)));
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  imgs.forEach((img, i) => {
    const e = 6 + 16 * i;
    head.writeUInt8(sizes[i], e);
    head.writeUInt8(sizes[i], e + 1);
    head.writeUInt16LE(1, e + 4);
    head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(img.length, e + 8);
    head.writeUInt32LE(offset, e + 12);
    offset += img.length;
  });
  fs.writeFileSync(path.join(pub, 'favicon.ico'), Buffer.concat([head, ...imgs]));

  // og-image: borrar el logo anterior reconstruyendo el fondo y poner el oficial
  const ogPath = path.join(pub, 'og-image.jpg');
  const { data, info: og } = await sharp(fs.readFileSync(ogPath)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const at = (px, py, c) => (py * og.width + px) * 3 + c;
  const top = 52, bottom = 132, ref = 720;
  const mix = (px, py, c) => {
    const t = (py - top) / (bottom - top);
    return data[at(px, top, c)] * (1 - t) + data[at(px, bottom, c)] * t;
  };
  for (let py = top + 1; py < bottom; py++) {
    for (let px = 72; px <= 312; px++) {
      for (let c = 0; c < 3; c++) {
        const v = mix(px, py, c) + (data[at(ref, py, c)] - mix(ref, py, c)); // conserva la grilla
        data[at(px, py, c)] = Math.max(0, Math.min(255, Math.round(v)));
      }
    }
  }
  const logo = await sharp(Buffer.from(onDark), { density: 72 }).resize({ height: 58 }).png().toBuffer();
  await sharp(data, { raw: { width: og.width, height: og.height, channels: 3 } })
    .composite([{ input: logo, left: 80, top: 61 }])
    .jpeg({ quality: 90 })
    .toFile(ogPath);
  console.log('listo', { isotipo: info.width + 'x' + info.height });
})();
