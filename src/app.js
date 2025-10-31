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
  bgColor: document.getElementById('bgColor'),
  sensitivity: document.getElementById('sensitivity'),
  smoothing: document.getElementById('smoothing'),
  fftSize: document.getElementById('fftSize'),
  trail: document.getElementById('trail'),
  glow: document.getElementById('glow'),
  canvas2d: document.getElementById('canvas2d'),
  threeRoot: document.getElementById('threeRoot'),
  audioEl: document.getElementById('audioEl'),
  fullscreenBtn: document.getElementById('fullscreenBtn'),
  screenshotBtn: document.getElementById('screenshotBtn')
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
    // Ensure Three.js renderer sizes to the now-visible container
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
  if (state.barVisualizer) state.barVisualizer.setOptions({ color: primary, sensitivity, trail });
  if (state.wave3DVisualizer) state.wave3DVisualizer.setOptions({ color: primary, sensitivity, glow });
  setBgColor(els.bgColor.value);
}

function initialize() {
  // Prepare 2D visualizer
  fitCanvasToContainer(els.canvas2d);
  state.barVisualizer = createBarVisualizer(els.canvas2d, {
    color: els.colorPrimary.value,
    sensitivity: parseFloat(els.sensitivity.value),
    trail: parseFloat(els.trail.value)
  });

  // Prepare 3D visualizer
  state.wave3DVisualizer = createWave3DVisualizer(els.threeRoot, {
    color: els.colorPrimary.value,
    sensitivity: parseFloat(els.sensitivity.value),
    glow: parseFloat(els.glow.value)
  });

  setMode(els.modeSelect.value);
  setBgColor(els.bgColor.value);

  // Event listeners
  els.fileInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (file) handleFileSelected(file);
  });
  els.playBtn.addEventListener('click', play);
  els.pauseBtn.addEventListener('click', pause);
  els.stopBtn.addEventListener('click', stop);
  els.modeSelect.addEventListener('change', (e) => setMode(e.target.value));
  [els.colorPrimary, els.bgColor, els.sensitivity, els.smoothing, els.fftSize, els.trail, els.glow].forEach((input) => {
    input.addEventListener('input', updateConfigFromUI);
    input.addEventListener('change', updateConfigFromUI);
  });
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

  // 3D model loading removed
}

// Lazy-initialize AudioContext on user gesture
document.addEventListener('DOMContentLoaded', () => {
  initialize();
});


