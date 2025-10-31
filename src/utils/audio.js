export function setupAudioGraph() {
  const audioContext = new (window.AudioContext || window.webkitAudioContext)();
  const analyser = audioContext.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.6;
  const gainNode = audioContext.createGain();
  gainNode.gain.value = 1;
  analyser.connect(gainNode);
  gainNode.connect(audioContext.destination);
  return { audioContext, analyser, gainNode };
}

export async function loadFileAsAudioBuffer(audioContext, arrayBuffer) {
  if (audioContext.decodeAudioData.length === 1) {
    // Promise form supported
    return await audioContext.decodeAudioData(arrayBuffer);
  }
  // Callback fallback (Safari/iOS older versions)
  return await new Promise((resolve, reject) => {
    audioContext.decodeAudioData(
      arrayBuffer,
      (buf) => resolve(buf),
      (err) => reject(err || new Error('decodeAudioData failed'))
    );
  });
}

export function createSourceFromBuffer(audioContext, buffer) {
  const src = audioContext.createBufferSource();
  src.buffer = buffer;
  // Do not connect here; caller wires it to analyser/gain.
  return src;
}

export function updateAnalyserConfig(analyser, { fftSize, smoothingTimeConstant }) {
  if (fftSize && analyser.fftSize !== fftSize) analyser.fftSize = fftSize;
  if (typeof smoothingTimeConstant === 'number') analyser.smoothingTimeConstant = smoothingTimeConstant;
}


