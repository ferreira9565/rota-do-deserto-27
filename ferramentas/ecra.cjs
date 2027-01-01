// ecrã WebGPU simulado: devolve uma textura comum em vez da do visor
function ecra() {
  if (!window.GPUCanvasContext) return;
  const P = GPUCanvasContext.prototype;
  P.configure = function (c) { this._c = c; window.__gpu = this; };
  P.unconfigure = () => {};
  P.getCurrentTexture = function () {
    const c = this._c, w = this.canvas.width, h = this.canvas.height;
    if (!this._t || this._t.width !== w || this._t.height !== h) this._t = c.device.createTexture({ size: [w, h], format: c.format, usage: 0x1f & ~0x8 | 0x10, label: 'ecra' });
    return this._t;
  };
  window.__ler = async () => {
    const t = __gpu._t, d = __gpu._c.device, r = Math.ceil(t.width * 4 / 256) * 256, b = d.createBuffer({ size: r * t.height, usage: 9 }), e = d.createCommandEncoder();
    e.copyTextureToBuffer({ texture: t }, { buffer: b, bytesPerRow: r }, [t.width, t.height]); d.queue.submit([e.finish()]); await b.mapAsync(1);
    const s = new Uint8Array(b.getMappedRange()), c = document.createElement('canvas'); c.width = t.width; c.height = t.height; const x = c.getContext('2d'), m = x.createImageData(t.width, t.height), bg = t.format.startsWith('bgra');
    for (let j = 0; j < t.height; j++) for (let i = 0; i < t.width; i++) { const o = (j * t.width + i) * 4, k = j * r + i * 4; m.data[o] = s[k + (bg ? 2 : 0)]; m.data[o + 1] = s[k + 1]; m.data[o + 2] = s[k + (bg ? 0 : 2)]; m.data[o + 3] = 255; }
    x.putImageData(m, 0, 0); return c.toDataURL();
  };
}
// argumentos do Chromium para ter WebGPU sem placa gráfica
const GPU = ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader', '--enable-features=Vulkan', '--disable-gpu-watchdog'];
module.exports = { ecra, GPU };
