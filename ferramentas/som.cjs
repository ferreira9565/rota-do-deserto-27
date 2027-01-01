/**
 * Grava o som do jogo para WAV, sem placa de som, para se poder medir ou ouvir fora dele.
 * Uso: NODE_PATH=$(npm root -g) node ferramentas/som.cjs <pasta> nome:carro:etapa:metro:segundos:vista …
 * vista: 0 perseguição, 1 capô, 2 interior
 */
const { chromium } = require('playwright'), fs = require('fs'), path = require('path');
const [out, ...list] = process.argv.slice(2);

function wav(pcm) {
  const h = Buffer.alloc(44), R = 48000;
  h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22);
  h.writeUInt32LE(R, 24); h.writeUInt32LE(R * 4, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
(async () => {
  const { rolldown } = await import(require.resolve('rolldown', { paths: [process.cwd()] }));
  const { output } = await (await rolldown({ input: path.join(__dirname, 'som.ts'), logLevel: 'silent' })).generate({ format: 'iife', codeSplitting: false });
  fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch(), p = await b.newPage();
  p.on('pageerror', (e) => console.log('ERRO', e.message));
  await p.addScriptTag({ content: output[0].code });
  for (const a of list) {
    const [nome, carro, etapa, de, seg, vista] = a.split(':');
    const r = await p.evaluate((o) => gravar(o), { carro, etapa, de: +de, seg: +seg, vista: +vista });
    fs.writeFileSync(path.join(out, `${nome}.wav`), wav(Buffer.from(r.pcm, 'base64')));
    console.log(`${nome}: preparar ${r.ms} ms, amostras cortadas ${r.clip}, km/h ${r.kmh.join(' ')}`);
  }
  await b.close();
})();
