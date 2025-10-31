export function createBarVisualizer(canvas, options = {}) {
  const ctx = canvas.getContext('2d');
  let width = canvas.width;
  let height = canvas.height;
  let color = options.color || '#6EE7F9';
  let sensitivity = typeof options.sensitivity === 'number' ? options.sensitivity : 1.4;
  let trail = typeof options.trail === 'number' ? options.trail : 0.2; // 0..0.95
  let gradient = null;
  let peaks = new Float32Array(0);

  function updateSize() {
    width = canvas.width;
    height = canvas.height;
    gradient = null; // rebuild gradient on next render
  }

  function getGradient() {
    if (gradient) return gradient;
    const g = ctx.createLinearGradient(0, height, 0, 0);
    g.addColorStop(0, 'rgba(255,255,255,0.02)');
    g.addColorStop(0.2, color + 'AA');
    g.addColorStop(0.6, color);
    g.addColorStop(1, '#FFFFFF');
    gradient = g;
    return gradient;
  }

  function setOptions(opts) {
    if (opts.color) { color = opts.color; gradient = null; }
    if (typeof opts.sensitivity === 'number') sensitivity = opts.sensitivity;
    if (typeof opts.trail === 'number') trail = Math.max(0, Math.min(0.95, opts.trail));
  }

  function render(freqData) {
    if (canvas.width !== width || canvas.height !== height) updateSize();
    // Motion trail
    if (trail > 0) {
      ctx.fillStyle = `rgba(0,0,0,${1 - (1 - trail)})`;
      ctx.fillRect(0, 0, width, height);
    } else {
      ctx.clearRect(0, 0, width, height);
    }
    const barCount = Math.min(160, Math.floor(freqData.length / 2));
    const barWidth = Math.max(1, Math.floor(width / barCount));
    const g = getGradient();
    ctx.fillStyle = g;
    if (peaks.length !== barCount) peaks = new Float32Array(barCount);

    for (let i = 0; i < barCount; i++) {
      const v = freqData[i] / 255;
      const amp = Math.pow(v, 1.5) * sensitivity;
      const barHeight = Math.max(1, Math.floor(amp * height));
      const x = i * barWidth + 1;
      const y = height - barHeight;
      roundRect(ctx, x, y, Math.max(1, barWidth - 2), barHeight, Math.min(8, barWidth * 0.4));
      ctx.fill();

      // Peak caps with decay
      const peakY = height - Math.max(peaks[i] || 0, barHeight);
      peaks[i] = Math.max(peaks[i] - 1.5, barHeight); // decay
      ctx.fillStyle = '#FFFFFFAA';
      roundRect(ctx, x, peakY - 3, Math.max(1, barWidth - 2), 3, 2);
      ctx.fillStyle = g;
      ctx.fill();
    }

    // Mirror bars for a pleasing symmetry
    ctx.save();
    ctx.scale(-1, 1);
    for (let i = 0; i < barCount; i++) {
      const v = freqData[i] / 255;
      const amp = Math.pow(v, 1.5) * sensitivity;
      const barHeight = Math.max(1, Math.floor(amp * height * 0.8));
      const x = -(width - i * barWidth) + 1;
      const y = height - barHeight;
      roundRect(ctx, x, y, Math.max(1, barWidth - 2), barHeight, Math.min(8, barWidth * 0.4));
      ctx.fill();
    }
    ctx.restore();
  }

  function roundRect(context, x, y, w, h, r) {
    const radius = Math.min(r, w * 0.5, h * 0.5);
    context.beginPath();
    context.moveTo(x + radius, y);
    context.arcTo(x + w, y, x + w, y + h, radius);
    context.arcTo(x + w, y + h, x, y + h, radius);
    context.arcTo(x, y + h, x, y, radius);
    context.arcTo(x, y, x + w, y, radius);
    context.closePath();
  }

  return { setOptions, render };
}


