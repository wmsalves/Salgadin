// Gera os icones do app instalavel (PWA) a partir do logo.
// Uso: npm run generate:icons
import { mkdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "..");
const source = path.join(root, "src/assets/logo.svg");
const outDir = path.join(root, "public/icons");
const background = "#f7f6f3";

await mkdir(outDir, { recursive: true });

// O logo tem margem transparente; recorta para o desenho ocupar o icone.
const trimmed = await sharp(source, { density: 300 }).trim().png().toBuffer();

async function plain(size, file) {
  await sharp(trimmed)
    .resize(Math.round(size * 0.9), Math.round(size * 0.9), { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .extend({
      top: Math.floor(size * 0.05),
      bottom: Math.ceil(size * 0.05),
      left: Math.floor(size * 0.05),
      right: Math.ceil(size * 0.05),
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toFile(path.join(outDir, file));
}

// Icone "maskable": logo menor sobre fundo solido, para o sistema recortar
// em circulo/quadrado sem cortar o desenho (zona segura de 80%).
async function padded(size, file, ratio) {
  const inner = Math.round(size * ratio);
  const logo = await sharp(trimmed).resize(inner, inner).png().toBuffer();
  await sharp({
    create: { width: size, height: size, channels: 4, background },
  })
    .composite([{ input: logo, gravity: "center" }])
    .png()
    .toFile(path.join(outDir, file));
}

await plain(192, "icon-192.png");
await plain(512, "icon-512.png");
await padded(512, "maskable-512.png", 0.62);
await padded(180, "apple-touch-icon.png", 0.78);

console.log(`Icones gerados em ${path.relative(root, outDir)}`);
