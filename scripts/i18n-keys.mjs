// Prints every translatable key that has no entry in src/i18n/dict.js (static t('..') calls + data-driven labels).
import fs from 'node:fs'; import path from 'node:path';
const { D } = await import('../src/i18n/dict.js');
const keys = new Set();
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).forEach((e) => { const p = path.join(d, e.name); e.isDirectory() ? (e.name !== 'i18n' && walk(p)) : /\.(jsx?|mjs)$/.test(e.name) && scan(p); });
function scan(p) {
  const s = fs.readFileSync(p, 'utf8');
  for (const m of s.matchAll(/\bt\(\s*'((?:[^'\\]|\\.)*)'/g)) keys.add(m[1].replace(/\\'/g, "'"));
  for (const m of s.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) keys.add(m[1]);
}
walk('src');
const add = (v) => v && typeof v === 'string' && !v.includes(' — ') && keys.add(v);
const { PRODUCTS, CATEGORIES, SLOT_LABEL, COLOR_FILTERS } = await import('../src/data/catalog.js');
PRODUCTS.forEach((p) => { add(p.name); add(p.baseName); add(p.family); add(p.colorName); add(p.description); });
CATEGORIES.forEach((c) => { add(c.label); add(c.short); }); Object.values(SLOT_LABEL).forEach(add); COLOR_FILTERS.forEach(([n]) => add(n));
const { PRESETS } = await import('../src/data/presets.js'); PRESETS.forEach((p) => add(p.name));
const { FABRICS } = await import('../src/engine/FabricMaterials/index.js'); Object.values(FABRICS).forEach((f) => { add(f.label); add(f.desc); });
const { BUILD_LABELS } = await import('../src/engine/HumanGeometry/bodyModel.js'); Object.values(BUILD_LABELS).forEach(add);
const { HAIR_STYLES } = await import('../src/engine/HairGenerator/index.js'); Object.values(HAIR_STYLES).forEach((h) => add(h.label));
const { FACE_PRESETS } = await import('../src/engine/FaceGenerator/index.js'); FACE_PRESETS.forEach((f) => add(f.name));
const { SHOE_PART_LABELS, SHOE_SPECS } = await import('../src/engine/SneakerGenerator/index.js'); Object.values(SHOE_PART_LABELS).forEach(add); Object.values(SHOE_SPECS).forEach((s) => add(s.label));
const { TOP_SPECS } = await import('../src/engine/ClothingGenerator/tops.js'); Object.values(TOP_SPECS).forEach((s) => add(s.label));
const { BOTTOM_SPECS } = await import('../src/engine/ClothingGenerator/bottoms.js'); Object.values(BOTTOM_SPECS).forEach((s) => add(s.label));
const { ACCESSORY_SPECS } = await import('../src/engine/ClothingGenerator/accessories.js'); Object.values(ACCESSORY_SPECS).forEach((s) => add(s.label));
const AT = await import('../src/data/attributes.js'); [AT.SEASONS, AT.SHOE_KINDS, AT.FEATURES, AT.SHOE_MATERIALS].forEach((l) => l.forEach(([, v]) => add(v))); Object.values(AT.MATERIAL_LABELS).forEach(add);
// files whose user-facing strings are data (translated later with t(variable)): every capitalised string literal
for (const f of ['src/engine/StyleAdvisor/index.js', 'src/components/StyleLab/index.jsx']) {
  const s = fs.readFileSync(f, 'utf8');
  for (const m of s.matchAll(/'([A-ZА-ЯЁ][^'\n]{4,})'/g)) if (!/^(Enter|Escape)$/.test(m[1])) add(m[1]);
}
['Smart', 'Sporty', 'Casual'].forEach(add);
try { const x = await import('../src/i18n/extra-keys.js'); x.EXTRA.forEach(add); } catch {}
const missing = [...keys].filter((k) => !D[k]).sort();
const unused = Object.keys(D).filter((k) => !keys.has(k));
if (process.argv[2] === 'json') console.log(JSON.stringify(missing, null, 1)); else { console.log(missing.length + ' missing of ' + keys.size); if (process.argv[2] === 'list') console.log(missing.join('\n')); }
process.exit(0);
