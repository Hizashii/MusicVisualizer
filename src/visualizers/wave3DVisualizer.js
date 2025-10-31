// Three.js via module CDN
import * as THREE from 'https://unpkg.com/three@0.160.0/build/three.module.js';
import { OrbitControls } from 'https://unpkg.com/three@0.160.0/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'https://unpkg.com/three@0.160.0/examples/jsm/postprocessing/UnrealBloomPass.js';

export function createWave3DVisualizer(rootEl, options = {}) {
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.set(0, 10, 22);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  rootEl.innerHTML = '';
  rootEl.appendChild(renderer.domElement);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.maxPolarAngle = Math.PI * 0.85;
  controls.enablePan = false;

  const ambient = new THREE.AmbientLight(0xffffff, 0.6);
  scene.add(ambient);
  const hemi = new THREE.HemisphereLight(0x88ccff, 0x080808, 0.6);
  scene.add(hemi);
  const dir = new THREE.DirectionalLight(0xffffff, 0.7);
  dir.position.set(5, 10, 7);
  scene.add(dir);

  let color = options.color || '#6EE7F9';
  let sensitivity = typeof options.sensitivity === 'number' ? options.sensitivity : 1.4;
  let glow = typeof options.glow === 'number' ? options.glow : 0.4;

  // Circular spectrum bars
  const barCount = 96;
  const radius = 10;
  const barGroup = new THREE.Group();
  scene.add(barGroup);
  const barGeo = new THREE.BoxGeometry(0.4, 1, 0.4);
  const bars = [];
  for (let i = 0; i < barCount; i++) {
    const mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(color), emissive: new THREE.Color(color), emissiveIntensity: 0.35, metalness: 0.2, roughness: 0.5 });
    const m = new THREE.Mesh(barGeo, mat);
    const a = (i / barCount) * Math.PI * 2;
    m.position.set(Math.cos(a) * radius, 0, Math.sin(a) * radius);
    m.lookAt(0, 0, 0);
    barGroup.add(m);
    bars.push(m);
  }

  const grid = new THREE.GridHelper(60, 60, 0x335577, 0x335577);
  grid.material.opacity = 0.25;
  grid.material.transparent = true;
  scene.add(grid);

  // Custom model container
  const modelGroup = new THREE.Group();
  scene.add(modelGroup);

  scene.fog = new THREE.FogExp2(0x05060a, 0.03);
  renderer.setClearColor(0x07090d, 1);

  const clock = new THREE.Clock();

  // Postprocessing
  let composer;
  let renderPass;
  let bloomPass;

  function resize() {
    const rect = rootEl.getBoundingClientRect();
    const w = Math.max(1, Math.floor(rect.width));
    const h = Math.max(1, Math.floor(rect.height));
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    if (!composer) {
      composer = new EffectComposer(renderer);
      renderPass = new RenderPass(scene, camera);
      bloomPass = new UnrealBloomPass(new THREE.Vector2(w, h), glow, 0.4, 0.85);
      composer.addPass(renderPass);
      composer.addPass(bloomPass);
    } else {
      composer.setSize(w, h);
      bloomPass.setSize(w, h);
      bloomPass.strength = glow;
    }
  }

  function setOptions(opts) {
    if (opts.color) {
      color = opts.color;
      bars.forEach((b) => { b.material.color.set(color); b.material.emissive.set(color); });
    }
    if (typeof opts.sensitivity === 'number') sensitivity = opts.sensitivity;
    if (typeof opts.glow === 'number') { glow = opts.glow; if (bloomPass) bloomPass.strength = glow; }
  }

  let t = 0;
  function render(freqData) {
    const dt = clock.getDelta();
    t += dt;
    const len = freqData.length;
    for (let i = 0; i < bars.length; i++) {
      const sampleIndex = Math.floor((i / (bars.length - 1)) * (len - 1));
      const v = (freqData[sampleIndex] || 0) / 255;
      const h = Math.max(0.2, (v ** 1.5) * 14 * sensitivity);
      const m = bars[i];
      m.scale.y = h;
      m.position.y = h * 0.5;
      m.material.emissiveIntensity = 0.2 + v * 0.8;
    }
    barGroup.rotation.y = t * 0.2;
    camera.position.y = 10 + Math.sin(t * 0.5) * 0.5;
    controls.update();
    if (composer) composer.render(); else renderer.render(scene, camera);
  }

  function saveScreenshot() {
    try {
      const url = renderer.domElement.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url; a.download = 'visualizer-3d.png'; a.click();
    } catch (_) {}
  }

  // initial size
  resize();

  async function loadModel(url) {
    try {
      while (modelGroup.children.length) modelGroup.remove(modelGroup.children[0]);
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync(url);
      const obj = gltf.scene || gltf.scenes && gltf.scenes[0];
      if (!obj) throw new Error('GLTF has no scene.');
      const box = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3(); box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const target = 6;
      const scale = target / maxDim;
      obj.scale.setScalar(scale);
      box.setFromObject(obj);
      const center = new THREE.Vector3(); box.getCenter(center);
      obj.position.sub(center);
      obj.position.y = (size.y * scale) * 0.5;
      modelGroup.add(obj);
      return true;
    } catch (e) {
      console.error('Model load failed:', e);
      return false;
    }
  }

  async function loadModelFromFiles(fileList) {
    try {
      while (modelGroup.children.length) modelGroup.remove(modelGroup.children[0]);
      // Build a map of name -> blob URL (case-insensitive)
      const files = Array.from(fileList);
      const urlMap = new Map();
      for (const f of files) {
        urlMap.set(f.name.toLowerCase(), URL.createObjectURL(f));
      }
      const gltfFile = files.find(f => f.name.toLowerCase().endsWith('.gltf'));
      if (!gltfFile) throw new Error('No .gltf file found in selection');
      const manager = new THREE.LoadingManager();
      manager.setURLModifier((url) => {
        const raw = url;
        const key = raw.split('/').pop().toLowerCase();
        return urlMap.get(key) || raw;
      });
      const loader = new GLTFLoader(manager);
      const gltf = await loader.loadAsync(urlMap.get(gltfFile.name.toLowerCase()));
      const obj = gltf.scene || gltf.scenes && gltf.scenes[0];
      if (!obj) throw new Error('GLTF has no scene.');
      const box = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3(); box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const target = 6;
      const scale = target / maxDim;
      obj.scale.setScalar(scale);
      box.setFromObject(obj);
      const center = new THREE.Vector3(); box.getCenter(center);
      obj.position.sub(center);
      obj.position.y = (size.y * scale) * 0.5;
      modelGroup.add(obj);
      // Revoke blob URLs
      for (const url of urlMap.values()) URL.revokeObjectURL(url);
      return true;
    } catch (e) {
      console.error('Model load failed:', e);
      return false;
    }
  }

  async function loadModelFromDirectory(fileList) {
    try {
      while (modelGroup.children.length) modelGroup.remove(modelGroup.children[0]);
      const files = Array.from(fileList);
      const urlMap = new Map();
      let gltfPath = null;
      for (const f of files) {
        const rel = (f.webkitRelativePath || f.name).replace(/^\/+/, '');
        const lowerRel = rel.toLowerCase();
        const blobUrl = URL.createObjectURL(f);
        urlMap.set(lowerRel, blobUrl);
        urlMap.set(lowerRel.split('/').pop(), blobUrl);
        if (lowerRel.endsWith('.gltf')) gltfPath = lowerRel;
      }
      if (!gltfPath) throw new Error('No .gltf file found in selected folder');
      const manager = new THREE.LoadingManager();
      manager.setURLModifier((url) => {
        const rel = url.replace(/^\.+\//, '').toLowerCase();
        return urlMap.get(rel) || urlMap.get(rel.split('/').pop()) || url;
      });
      const loader = new GLTFLoader(manager);
      const gltf = await loader.loadAsync(urlMap.get(gltfPath));
      const obj = gltf.scene || gltf.scenes && gltf.scenes[0];
      if (!obj) throw new Error('GLTF has no scene.');
      const box = new THREE.Box3().setFromObject(obj);
      const size = new THREE.Vector3(); box.getSize(size);
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      const target = 6;
      const scale = target / maxDim;
      obj.scale.setScalar(scale);
      box.setFromObject(obj);
      const center = new THREE.Vector3(); box.getCenter(center);
      obj.position.sub(center);
      obj.position.y = (size.y * scale) * 0.5;
      modelGroup.add(obj);
      for (const v of urlMap.values()) URL.revokeObjectURL(v);
      return true;
    } catch (e) {
      console.error('Model load failed:', e);
      return false;
    }
  }

  function clearModel() {
    while (modelGroup.children.length) modelGroup.remove(modelGroup.children[0]);
  }

  return { render, setOptions, resize, saveScreenshot, loadModel, loadModelFromFiles, loadModelFromDirectory, clearModel };
}


