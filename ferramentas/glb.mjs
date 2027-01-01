// Texturas em KTX2 e malha com Meshopt. Uso: node ferramentas/glb.mjs entrada.glb saida.glb
// (numa pasta com: npm i ktx2-encoder @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer sharp)
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
// corre a partir dessa pasta: os módulos ESM são lidos do node_modules dela
const base = process.cwd() + '/node_modules/', need = createRequire(pathToFileURL(base));
const { readFileSync } = await import('node:fs');
const esm = (name, sub = '.') => {
  const j = JSON.parse(readFileSync(`${base}${name}/package.json`)), e = j.exports?.[sub] ?? j.exports, pick = (q) => (typeof q === 'string' ? q : pick(q.node ?? q.import ?? q.default));
  return import(pathToFileURL(`${base}${name}/${pick(e)}`).href);
};
const { NodeIO } = await esm('@gltf-transform/core');
const { ALL_EXTENSIONS } = await esm('@gltf-transform/extensions');
const { dedup, prune, meshopt } = await esm('@gltf-transform/functions');
const { MeshoptEncoder, MeshoptDecoder } = await esm('meshoptimizer');
const { ktx2 } = await esm('ktx2-encoder', './gltf-transform');
const sharp = need('sharp');
const [, , from, to] = process.argv;
await MeshoptEncoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(from);
const imageDecoder = async (b) => {
  const { data, info } = await sharp(b).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data: new Uint8Array(data), width: info.width, height: info.height };
};
const log = console.log;
console.log = () => {};
await doc.transform(dedup({ propertyTypes: ['Accessor', 'Mesh', 'Texture'] }), prune({ keepAttributes: true, keepLeaves: true }), ktx2({ isUASTC: true, uastcLDRQualityLevel: 0, needSupercompression: true, generateMipmap: true, imageDecoder }), meshopt({ encoder: MeshoptEncoder, level: 'medium', quantizePosition: 14 }));
console.log = log;
await io.write(to, doc);
for (const t of doc.getRoot().listTextures()) log(t.getName(), t.getMimeType(), (t.getImage().byteLength / 1024) | 0, 'KB', t.getSize());
