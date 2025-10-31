import { setupAudioGraph, loadFileAsAudioBuffer, createSourceFromBuffer, updateAnalyserConfig } from './utils/audio.js';
import { createBarVisualizer } from './visualizers/barVisualizer.js';
import { createWave3DVisualizer } from './visualizers/wave3DVisualizer.js';

const els = {
  fileInput: document.getElementById('fileInput'),
  playBtn: document.getElementById('playBtn'),
  pauseBtn: document.getElementById('pauseBtn'),
  stopBtn: document.getElementById('stopBtn'),
  modeSelect: document.getElementById('modeSelect'),
  colorPrimary: document.getElementById('colorPrimary'),
  colorPalette: document.getElementById('colorPalette'),
  sensitivity: document.getElementById('sensitivity'),
  smoothing: document.getElementById('smoothing'),
  fftSize: document.getElementById('fftSize'),
  trail: document.getElementById('trail'),
  glow: document.getElementById('glow'),
  canvas2d: document.getElementById('canvas2d'),
  threeRoot: document.getElementById('threeRoot'),
  audioEl: document.getElementById('audioEl'),
  fullscreenBtn: document.getElementById('fullscreenBtn'),
  screenshotBtn: document.getElementById('screenshotBtn'),
  modelInput: document.getElementById('modelInput'),
  removeModelBtn: document.getElementById('removeModelBtn')
};

const state = {
  audioContext: null,
  analyser: null,
  gainNode: null,
  sourceNode: null,
  buffer: null,
  isPlaying: false,
  rafId: null,
  mode: 'bars',
  dataArray: null,
  barVisualizer: null,
  wave3DVisualizer: null,
  renderFn: null
};

function setStatus(text, kind = 'info') {
  const el = document.getElementById('statusText');
  if (!el) return;
  el.textContent = text || '';
}

function hexToHsl(hex) {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return null;
  const r = parseInt(m[1], 16) / 255, g = parseInt(m[2], 16) / 255, b = parseInt(m[3], 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h, s, l = (max + min) / 2;
  if (max === min) { h = s = 0; }
  else {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      default: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return { h, s, l };
}

function hslToHex(h, s, l) {
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1; if (t > 1) t -= 1;
    if (t < 1/6) return p + (q - p) * 6 * t;
    if (t < 1/2) return q;
    if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
    return p;
  };
  let r, g, b;
  if (s === 0) { r = g = b = l; }
  else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1/3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1/3);
  }
  const toHex = (x) => Math.round(x * 255).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function ensureVibrantColor(hex) {
  const hsl = hexToHsl(hex);
  if (!hsl) return hex;
  const s = Math.max(0.65, hsl.s);
  const l = Math.max(0.45, Math.min(0.7, hsl.l));
  return hslToHex(hsl.h, s, l);
}

function fitCanvasToContainer(canvas) {
  const rect = canvas.getBoundingClientRect();
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const width = Math.max(1, Math.floor(rect.width * dpr));
  const height = Math.max(1, Math.floor(rect.height * dpr));
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
}

function setBgColor(color) {
  els.canvas2d.style.background = color;
  els.threeRoot.style.background = color;
}

function ensureAudioContext() {
  if (state.audioContext) return;
  const { audioContext, analyser, gainNode } = setupAudioGraph();
  state.audioContext = audioContext;
  state.analyser = analyser;
  state.gainNode = gainNode;
  updateAnalyserArray();
}

function stopPlayback() {
  if (state.sourceNode) {
    try { state.sourceNode.stop(0); } catch (_) {}
    try { state.sourceNode.disconnect(); } catch (_) {}
    state.sourceNode = null;
  }
  state.isPlaying = false;
  updateButtons();
}

function updateButtons() {
  els.playBtn.disabled = !state.buffer || state.isPlaying;
  els.pauseBtn.disabled = !state.isPlaying;
  els.stopBtn.disabled = !state.buffer;
}

function setMode(newMode) {
  state.mode = newMode;
  const isBars = newMode === 'bars';
  els.canvas2d.style.display = isBars ? 'block' : 'none';
  els.threeRoot.style.display = isBars ? 'none' : 'block';
  if (!isBars && state.wave3DVisualizer) {
    state.wave3DVisualizer.resize();
  }
}

function updateAnalyserArray() {
  state.dataArray = new Uint8Array(state.analyser.frequencyBinCount);
}

function renderLoop() {
  if (!state.isPlaying) return;
  if (!state.dataArray || state.dataArray.length === 0) {
    updateAnalyserArray();
  }
  if (state.mode === 'bars' && state.barVisualizer) {
    state.analyser.getByteFrequencyData(state.dataArray);
    state.barVisualizer.render(state.dataArray);
  } else if (state.mode === 'wave3d' && state.wave3DVisualizer) {
    state.analyser.getByteFrequencyData(state.dataArray);
    state.wave3DVisualizer.render(state.dataArray);
  }
  state.rafId = requestAnimationFrame(renderLoop);
}

async function handleFileSelected(file) {
  ensureAudioContext();
  stopPlayback();
  try {
    const arrayBuffer = await file.arrayBuffer();
    const buffer = await loadFileAsAudioBuffer(state.audioContext, arrayBuffer);
    state.buffer = buffer;
    updateButtons();
    setStatus('Loaded: ' + (file.name || 'audio') + ' — press Play');
  } catch (err) {
    console.error(err);
    setStatus('Failed to load audio. See console for details.', 'error');
    alert('Failed to load audio: ' + (err && err.message ? err.message : err));
  }
}

function play() {
  if (!state.buffer) return;
  ensureAudioContext();
  if (state.audioContext.state === 'suspended') state.audioContext.resume();
  stopPlayback();
  state.sourceNode = createSourceFromBuffer(state.audioContext, state.buffer);
  state.sourceNode.connect(state.analyser);
  state.sourceNode.start(0);
  state.isPlaying = true;
  updateButtons();
  setStatus('Playing');
  if (!state.dataArray) updateAnalyserArray();
  renderLoop();
}

function pause() {
  if (!state.isPlaying) return;
  state.audioContext.suspend();
  state.isPlaying = false;
  updateButtons();
  setStatus('Paused');
}

function stop() {
  if (!state.buffer) return;
  stopPlayback();
  setStatus('Stopped');
}

function updateConfigFromUI() {
  const fftSize = parseInt(els.fftSize.value, 10);
  const smoothing = parseFloat(els.smoothing.value);
  updateAnalyserConfig(state.analyser, { fftSize, smoothingTimeConstant: smoothing });
  updateAnalyserArray();
  const primary = els.colorPrimary.value;
  const sensitivity = parseFloat(els.sensitivity.value);
  const trail = parseFloat(els.trail.value);
  const glow = parseFloat(els.glow.value);
  const safe = ensureVibrantColor(primary);
  if (safe !== primary) els.colorPrimary.value = safe;
  if (state.barVisualizer) state.barVisualizer.setOptions({ color: safe, sensitivity, trail });
  if (state.wave3DVisualizer) state.wave3DVisualizer.setOptions({ color: safe, sensitivity, glow });
  setBgColor('#09090B');
}

function initialize() {
  fitCanvasToContainer(els.canvas2d);
  state.barVisualizer = createBarVisualizer(els.canvas2d, {
    color: ensureVibrantColor(els.colorPrimary.value),
    sensitivity: parseFloat(els.sensitivity.value),
    trail: parseFloat(els.trail.value)
  });

  state.wave3DVisualizer = createWave3DVisualizer(els.threeRoot, {
    color: ensureVibrantColor(els.colorPrimary.value),
    sensitivity: parseFloat(els.sensitivity.value),
    glow: parseFloat(els.glow.value)
  });

  setMode(els.modeSelect.value);
  setBgColor('#09090B');

  els.fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handleFileSelected(file);
  });
  els.playBtn.addEventListener('click', play);
  els.pauseBtn.addEventListener('click', pause);
  els.stopBtn.addEventListener('click', stop);
  els.modeSelect.addEventListener('change', (e) => setMode(e.target.value));
  [els.colorPrimary, els.sensitivity, els.smoothing, els.fftSize, els.trail, els.glow].forEach((input) => {
    input.addEventListener('input', updateConfigFromUI);
    input.addEventListener('change', updateConfigFromUI);
  });
  els.colorPrimary.addEventListener('blur', updateConfigFromUI);

  if (els.colorPalette) {
    const presets = ['#FF4D6D','#FF8A00','#FFC300','#00D084','#06B6D4','#3B82F6','#8B5CF6','#EC4899'];
    els.colorPalette.innerHTML = '';
    presets.forEach((hex) => {
      const b = document.createElement('button');
      b.className = 'swatch';
      b.style.background = hex;
      b.type = 'button';
      b.addEventListener('click', () => { els.colorPrimary.value = hex; updateConfigFromUI(); });
      els.colorPalette.appendChild(b);
    });
  }
  window.addEventListener('resize', () => {
    fitCanvasToContainer(els.canvas2d);
    if (state.wave3DVisualizer) state.wave3DVisualizer.resize();
  });

  els.fullscreenBtn.addEventListener('click', () => {
    const target = document.querySelector('.stage');
    if (!document.fullscreenElement) target.requestFullscreen().catch(() => {});
    else document.exitFullscreen();
  });

  els.screenshotBtn.addEventListener('click', () => {
    if (state.mode === 'bars') {
      const url = els.canvas2d.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url; a.download = 'visualizer.png'; a.click();
    } else if (state.mode === 'wave3d') {
      state.wave3DVisualizer.saveScreenshot();
    }
  });

  if (els.modelInput) els.modelInput.addEventListener('change', (e) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !state.wave3DVisualizer) return;
    const hasGltf = Array.from(files).some(f => f.name.toLowerCase().endsWith('.gltf'));
    if (files.length > 1 && hasGltf) {
      setStatus('Loading GLTF (multi-file)…');
      state.wave3DVisualizer.loadModelFromFiles(files).then((ok) => {
        setStatus(ok ? 'Model loaded' : 'Failed to load model (see console)');
      });
      return;
    }
    const file = files[0];
    const name = (file.name || '').toLowerCase();
    const isGlb = name.endsWith('.glb');
    const isGltf = name.endsWith('.gltf');
    if (!isGlb && !isGltf) { setStatus('Unsupported model format. Use .glb or .gltf'); return; }
    if (isGltf) setStatus('This .gltf may require external files. Prefer .glb'); else setStatus('Loading model…');
    const url = URL.createObjectURL(file);
    state.wave3DVisualizer.loadModel(url).then((ok) => {
      setStatus(ok ? 'Model loaded' : 'Failed to load model (see console)');
    }).finally(() => URL.revokeObjectURL(url));
  });
  if (els.removeModelBtn) els.removeModelBtn.addEventListener('click', () => {
    if (state.wave3DVisualizer) state.wave3DVisualizer.clearModel();
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initialize();
});


