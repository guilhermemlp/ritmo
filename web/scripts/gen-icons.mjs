// Gera os ícones PNG do PWA a partir de src/app/icon.svg. Uso: node scripts/gen-icons.mjs
import sharp from 'sharp';
import { readFileSync } from 'node:fs';

const svg = readFileSync('src/app/icon.svg');
// Versão "maskable": fundo sem cantos arredondados e anel dentro da zona segura (80%).
const maskable = Buffer.from(
  svg.toString().replace('rx="112"', 'rx="0"').replace('r="150"', 'r="115"').replace('stroke-width="64"', 'stroke-width="50"'),
);

await sharp(svg).resize(192, 192).png().toFile('public/icons/icon-192.png');
await sharp(svg).resize(512, 512).png().toFile('public/icons/icon-512.png');
await sharp(maskable).resize(512, 512).png().toFile('public/icons/icon-maskable-512.png');
await sharp(maskable).resize(180, 180).png().toFile('public/icons/apple-touch-icon.png');
console.log('ícones gerados');
