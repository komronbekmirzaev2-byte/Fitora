// Off-screen renderer shared by product thumbnails, saved-outfit previews and PNG export.
// One WebGL context for everything; jobs run strictly one after another so low-end phones never get two heavy builds at once.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildAvatarGroup } from '../../engine/AvatarGenerator/index.js';
import { makeBodyModel, normalizeAvatar } from '../../engine/HumanGeometry/bodyModel.js';
import { resolveOutfit, buildOutfitGroup } from '../../engine/ClothingFitting/index.js';
import { disposeObject } from '../../engine/HumanGeometry/mesh.js';
import { idb } from '../Storage/index.js';

const THUMB_VERSION = 'v4';
let renderer = null;
let env = null;
let chain = Promise.resolve();
const memo = new Map();

function ensure() {
  if (renderer) return renderer;
  const canvas = document.createElement('canvas');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const pm = new THREE.PMREMGenerator(renderer);
  env = pm.fromScene(new RoomEnvironment(), 0.04).texture;
  pm.dispose();
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    renderer = null;
    env = null;
  });
  return renderer;
}

function enqueue(job) {
  const p = chain.then(job, job);
  chain = p.catch(() => {});
  return p;
}

function stageScene(bgColor) {
  const scene = new THREE.Scene();
  scene.environment = env;
  if (bgColor) scene.background = new THREE.Color(bgColor);
  const key = new THREE.DirectionalLight('#ffffff', 1.9);
  key.position.set(2, 3, 3);
  const rim = new THREE.DirectionalLight('#a9c7ff', 1.0);
  rim.position.set(-3, 2, -2);
  scene.add(new THREE.HemisphereLight('#ffffff', '#444455', 0.55), key, rim);
  return scene;
}

function frame(group, w, h, yaw, fill = 0.88, pitch = 0.08) {
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const c = box.getCenter(new THREE.Vector3());
  const cam = new THREE.PerspectiveCamera(24, w / h, 0.05, 40);
  const vf = (24 * Math.PI) / 180;
  const needH = size.y / fill;
  const needW = Math.max(size.x, size.z * 0.8) / fill;
  const dist = Math.max(needH / (2 * Math.tan(vf / 2)), needW / (2 * Math.tan(vf / 2) * (w / h))) + size.z * 0.5;
  cam.position.set(c.x + Math.sin(yaw) * dist, c.y + size.y * pitch, c.z + Math.cos(yaw) * dist);
  cam.lookAt(c);
  return cam;
}

function grabDataURL(r, scene, cam, type = 'image/png', q = 0.92) {
  r.render(scene, cam);
  return r.domElement.toDataURL(type, q);
}

const ghostModelCache = new Map();
function ghostModel() {
  const key = 'ghost';
  if (!ghostModelCache.has(key)) {
    const m = makeBodyModel(normalizeAvatar({ gender: 'male', height: 180, build: 'regular' }));
    m.q = 0.75;
    ghostModelCache.set(key, m);
  }
  return ghostModelCache.get(key);
}

const GHOST_YAW = { tops: 0.35, bottoms: 0.3, footwear: 0.75, accessories: 0.5 };
const GHOST_FILL = { tops: 0.9, bottoms: 0.92, footwear: 0.86, accessories: 0.8 };

/** Product thumbnail: the real 3D garment on its own ("ghost mannequin"), cached in memory + IndexedDB. */
export function garmentThumbnail(item, slot, category, size = 320) {
  const key = `thumb:${THUMB_VERSION}:${size}:${item.type}:${item.color}:${item.fabric || ''}:${JSON.stringify(item.partColors || {})}:${JSON.stringify(item.partMaterials || {})}:${item.length || ''}${item.fit || ''}${item.sleeve || ''}:${item.printText || ''}:${item.printColor || ''}`;
  if (memo.has(key)) return memo.get(key);
  const p = (async () => {
    const cached = await idb.get(key);
    if (typeof cached === 'string') return cached;
    return enqueue(async () => {
      const r = ensure();
      r.setSize(size, size, false);
      r.setClearColor(0x000000, 0);
      const model = ghostModel();
      const resolved = resolveOutfit({ [slot]: item });
      const grp = buildOutfitGroup(model, resolved, {});
      const ghost = new THREE.Group();
      grp.children
        .filter((m) => m.userData.slot === slot)
        .forEach((m) => {
          grp.remove(m);
          ghost.add(m);
        });
      const scene = stageScene(null);
      scene.add(ghost);
      const cam = frame(ghost, size, size, GHOST_YAW[category] ?? 0.4, GHOST_FILL[category] ?? 0.88, 0.05);
      const url = grabDataURL(r, scene, cam, 'image/png');
      disposeObject(ghost);
      disposeObject(grp);
      idb.set(key, url);
      return url;
    });
  })().catch((e) => {
    memo.delete(key);
    throw e;
  });
  memo.set(key, p);
  return p;
}

/** Full outfit picture on the avatar (saved-outfit preview and PNG export). */
export function outfitImage({ avatar, outfit, uploads = {}, width = 720, height = 900, yaw = 0.35, background = '#17181d', quality = 'high' }) {
  return enqueue(async () => {
    const r = ensure();
    r.setSize(width, height, false);
    r.setClearColor(new THREE.Color(background), 1);
    const grp = buildAvatarGroup({ avatar, outfit, quality, uploads });
    const scene = stageScene(background);
    // soft floor disc
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(0.55, 48),
      new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.35 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.001;
    scene.add(floor);
    scene.add(grp);
    const cam = frame(grp, width, height, yaw, 0.92, 0.02);
    const url = grabDataURL(r, scene, cam, 'image/png');
    disposeObject(grp);
    floor.geometry.dispose();
    floor.material.dispose();
    return url;
  });
}

export function dataURLToBlob(url) {
  const [head, b64] = url.split(',');
  const mime = /:(.*?);/.exec(head)[1];
  const bin = atob(b64);
  const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: mime });
}
