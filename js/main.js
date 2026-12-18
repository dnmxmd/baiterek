/* Wiring: sizing, the animation loop, keyboard controls and WebM capture. */
(function (L) {
  'use strict';
  const C = L.config;

  const stage = document.getElementById('stage');
  const loader = document.getElementById('loader');
  const loaderText = document.getElementById('loader-text');
  const toast = document.getElementById('toast');
  const help = document.getElementById('help');

  const STEPS = [0.35, 0.5, 0.65, 0.8, 1.0, 1.2, 1.45];
  let step = 4;

  let painter = null;
  let seconds = 0.0;
  let paused = false;
  let last = 0;
  let recorder = null;
  let chunks = [];
  let rebuildTimer = 0;
  let toastTimer = 0;

  function say(text, hold) {
    toast.textContent = text;
    toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove('show'), hold || 2600);
  }

  function targetSize() {
    const vw = Math.max(window.innerWidth, 240);
    const vh = Math.max(window.innerHeight, 320);
    const fit = Math.min(vw * 0.98 / C.WIDTH, vh * 0.98 / C.HEIGHT) * STEPS[step];
    return [
      Math.max(160, Math.round(C.WIDTH * fit / 2) * 2),
      Math.max(284, Math.round(C.HEIGHT * fit / 2) * 2)
    ];
  }

  function build() {
    const [w, h] = targetSize();
    loader.classList.remove('hidden');
    loaderText.textContent = 'building geometry';
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const started = performance.now();
      const next = new L.Painter(w, h, part => { loaderText.textContent = 'building ' + part; });
      if (painter && painter.canvas.parentNode) painter.canvas.remove();
      painter = next;
      stage.appendChild(painter.canvas);
      loader.classList.add('hidden');
      say(painter.scene.n.toLocaleString('en-US') + ' points \u00b7 '
        + painter.scene.cols + '\u00d7' + painter.scene.rows + ' cells \u00b7 '
        + Math.round(performance.now() - started) + ' ms \u00b7 press h for keys', 5200);
      last = 0;
    }));
  }

  function loop(now) {
    requestAnimationFrame(loop);
    if (!painter) return;
    if (!last) last = now;
    const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
    last = now;
    if (!paused) seconds += dt;
    const started = performance.now();
    painter.draw(seconds);
    painter.scene.adapt((performance.now() - started) / 1000);
  }

  function toggleRecording() {
    if (recorder) { recorder.stop(); return; }
    if (!painter || typeof painter.canvas.captureStream !== 'function' || typeof MediaRecorder === 'undefined') {
      say('recording is not supported in this browser');
      return;
    }
    const stream = painter.canvas.captureStream(C.FPS);
    const types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
    const mime = types.find(t => MediaRecorder.isTypeSupported(t));
    recorder = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 24000000 } : undefined);
    chunks = [];
    recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    recorder.onstop = () => {
      save(new Blob(chunks, { type: 'video/webm' }), 'baiterek.webm');
      recorder = null;
      document.body.classList.remove('recording');
      say('saved baiterek.webm');
    };
    recorder.start();
    document.body.classList.add('recording');
    seconds = 0;
    say('recording \u2014 press s again to stop and download', 8000);
  }

  function save(blob, name) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }

  function resolution(delta) {
    const next = Math.max(0, Math.min(STEPS.length - 1, step + delta));
    if (next === step) return;
    step = next;
    say('resolution ' + STEPS[step].toFixed(2) + '\u00d7');
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(build, 200);
  }

  window.addEventListener('keydown', e => {
    const key = e.key.toLowerCase();
    if (key === ' ') { paused = !paused; e.preventDefault(); say(paused ? 'paused' : 'playing'); }
    else if (key === 'r') { seconds = 0; say('restarted'); }
    else if (key === 's') toggleRecording();
    else if (key === 'p') { painter && painter.canvas.toBlob(b => save(b, 'baiterek.png'), 'image/png'); say('saved baiterek.png'); }
    else if (key === 'h') help.classList.toggle('hidden');
    else if (key === '[') resolution(-1);
    else if (key === ']') resolution(1);
    else if (key === 'f') {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    }
  });

  window.addEventListener('resize', () => {
    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(() => {
      if (!painter) return;
      const [w, h] = targetSize();
      if (Math.abs(w - painter.width) > 8 || Math.abs(h - painter.height) > 8) build();
    }, 300);
  });

  build();
  requestAnimationFrame(loop);
})(window.LB);
