// Assembles a complete avatar: skin, face, hair and (via the fitting system) layered clothing.
import * as THREE from 'three';
import { makeBodyModel, normalizeAvatar, SKIN_TONES, HAIR_COLORS } from '../HumanGeometry/bodyModel.js';
import { buildBodyGeometry, headGeometry } from '../HumanGeometry/bodyGeometry.js';
import { buildFace } from '../FaceGenerator/index.js';
import { buildHair } from '../HairGenerator/index.js';
import { getSkinMaterial } from '../FabricMaterials/index.js';
import { buildOutfitGroup, resolveOutfit } from '../ClothingFitting/index.js';
import { buildRealBody, getHumanAssets, shrinkBodyUnderOutfit, conformOutside, outfitBVH, tuckFeetIntoShoes } from '../HumanGeometry/realBody.js';

export const QUALITY = { high: 1, medium: 0.75, low: 0.55 };

/** Half-width and height of the ears on the real head, so long hair drapes over them instead of through them. */
function earMetrics(model, body) {
  if (!model.eyes) return {};
  const ey = model.ft + ((model.eyes.L.c[1] + model.eyes.R.c[1]) / 2) * model.sY;
  const ez = ((model.eyes.L.c[2] + model.eyes.R.c[2]) / 2) * model.ws;
  const pos = body.geometry.getAttribute('position');
  let w = 0;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    const z = pos.getZ(i);
    if (y < ey - 0.06 || y > ey + 0.03 || z > ez - 0.04 || z < ez - 0.16) continue;
    w = Math.max(w, Math.abs(pos.getX(i)));
  }
  return { earHalfWidth: w, earY: ey - 0.012 };
}

export function buildBodyGroup(avatarSettings, quality = 'high', outfit = {}, { makeClothes } = {}) {
  const avatar = normalizeAvatar(avatarSettings);
  const model = makeBodyModel(avatar);
  model.q = QUALITY[quality] || 1;
  const skinHex = SKIN_TONES[avatar.skin];
  const hairHex = HAIR_COLORS[avatar.hairColor];
  const group = new THREE.Group();
  group.name = 'avatar';

  // realistic MakeHuman-based body when its assets are loaded, otherwise the parametric body
  const real = model.calibrated && getHumanAssets() ? buildRealBody(model, { skinHex, hairHex, eyeColor: avatar.eyeColor }) : null;
  let body;
  if (real) {
    group.add(real.group);
    body = real.body;
  } else {
    const fallback = makeBodyModel({ ...avatar, procedural: true });
    fallback.q = model.q;
    Object.assign(model, { _procedural: fallback });
    const bodyGeo = buildBodyGeometry(fallback);
    body = new THREE.Mesh(bodyGeo, getSkinMaterial(skinHex));
    body.name = 'skin';
    group.add(body);
    const hg = headGeometry(fallback);
    group.add(buildFace(fallback, hg, avatar.face, hairHex, skinHex));
    hg.dispose();
  }

  const effModel = real ? model : model._procedural || model;
  const resolved = resolveOutfit(outfit);
  const hooded = resolved.hooded;
  const headwear = !!resolved.headwear;
  // clothes are built before the hair so that long hair can be laid over them instead of through them
  const clothes = makeClothes ? makeClothes(effModel, resolved) : null;
  const shell = real && clothes ? outfitBVH(clothes) : null;
  const hair = buildHair(real ? model : model._procedural || model, avatar.hairStyle, hairHex, {
    flat: headwear,
    maxDrop: hooded ? 0.1 : null,
    quality: model.q,
    body: real ? body : null,
    outfitBVH: shell ? shell.bvh : null,
    ...(real ? earMetrics(model, body) : {}),
  });
  if (real) hair.traverse((o) => o.isMesh && o.name !== 'hair-cap' && o.name !== 'hair-curtain' && conformOutside(o, body, { gap: 0.0025 }));
  if (shell) shell.geometry.dispose();
  group.add(hair);
  group.userData.model = effModel;
  group.userData.body = body;
  group.userData.real = !!real;
  return { group, model: effModel, resolved, clothes };
}

export function buildAvatarGroup({ avatar, outfit = {}, quality = 'high', uploads = {} } = {}) {
  const { group, clothes } = buildBodyGroup(avatar, quality, outfit, { makeClothes: (m, r) => buildOutfitGroup(m, r, { uploads }) });
  group.add(clothes);
  if (group.userData.real) {
    if (outfit && outfit.shoes && outfit.shoes.type) tuckFeetIntoShoes(group.userData.body, group.userData.model);
    shrinkBodyUnderOutfit(group.userData.body, clothes);
  }
  const box = new THREE.Box3().setFromObject(group);
  let verts = 0;
  let meshes = 0;
  group.traverse((o) => {
    if (o.isMesh) {
      meshes++;
      verts += o.geometry.getAttribute('position').count;
    }
  });
  group.userData.info = { height: box.max.y - box.min.y, minY: box.min.y, maxY: box.max.y, width: box.max.x - box.min.x, verts, meshes };
  return group;
}
