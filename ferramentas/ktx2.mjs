// Comprime PNG em KTX2 (UASTC com Zstd e mipmaps).
// Uso: npm i --no-save ktx2-encoder sharp && node ferramentas/ktx2.mjs <pasta PNG> <pasta de saída>
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
const need = createRequire(pathToFileURL(process.cwd() + '/'));
const { encodeToKTX2 } = await import(pathToFileURL(process.cwd() + '/node_modules/ktx2-encoder/dist/node/index.js').href);
const sharp = need('sharp');
const [, , from, to] = process.argv;
mkdirSync(to, { recursive: true });
const imageDecoder = async (b) => {
  const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
for (const f of readdirSync(from).filter((n) => n.endsWith('.png'))) {
  const linear = !f.startsWith('cor');
  const out = await encodeToKTX2(new Uint8Array(readFileSync(`${from}/${f}`)), {
    isUASTC: true, needSupercompression: true, uastcLDRQualityLevel: 1, enableRDO: true, rdoQualityLevel: 1.2, generateMipmap: true, isPerceptual: !linear, isSetKTX2SRGBTransferFunc: !linear, imageDecoder,
  });
  writeFileSync(`${to}/${f.replace('.png', '.ktx2')}`, out);
  console.log(f, (out.length / 1024) | 0, 'KB');
}
