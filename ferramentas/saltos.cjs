/** Junta `saltos.ts` e corre-o no Node. Ver o uso lá. */
const path = require('path'), fs = require('fs'), os = require('os');
(async () => {
  const { rolldown } = await import(require.resolve('rolldown', { paths: [process.cwd()] }));
  const { output } = await (await rolldown({ input: path.join(__dirname, 'saltos.ts'), platform: 'node', logLevel: 'silent' })).generate({ format: 'esm', codeSplitting: false });
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'saltos-')), 'saltos.mjs');
  fs.writeFileSync(f, output[0].code);
  await import(f);
  fs.rmSync(path.dirname(f), { recursive: true });
})();
