import { attrsOf } from './attributes.js';
// Real-shop search: builds queries like "чёрная куртка" / "qora kurtka" / "black jacket" for an outfit piece and
// the search URLs of online shops. No products or prices are invented – FITORA only opens the shop's own search page.

// type -> { ru: [phrase, gender m|f|n|p], uz: phrase, en: phrase }
const T = {
  'tshirt-regular': { ru: ['футболка', 'f'], uz: 'futbolka', en: 't-shirt' },
  'tshirt-oversize': { ru: ['футболка оверсайз', 'f'], uz: 'oversayz futbolka', en: 'oversized t-shirt' },
  'tshirt-slim': { ru: ['облегающая футболка', 'f'], uz: 'tor futbolka', en: 'slim fit t-shirt' },
  'tshirt-long': { ru: ['удлинённая футболка', 'f'], uz: 'uzun futbolka', en: 'longline t-shirt' },
  'tshirt-printed': { ru: ['футболка с принтом', 'f'], uz: 'rasmli futbolka', en: 'graphic t-shirt' },
  shirt: { ru: ['рубашка', 'f'], uz: "ko'ylak", en: 'button-up shirt' },
  'hoodie-classic': { ru: ['худи', 'n'], uz: 'xudi', en: 'hoodie' },
  'hoodie-oversize': { ru: ['худи оверсайз', 'n'], uz: 'oversayz xudi', en: 'oversized hoodie' },
  'hoodie-zip': { ru: ['худи на молнии', 'n'], uz: 'zamokli xudi', en: 'zip hoodie' },
  sweatshirt: { ru: ['свитшот', 'm'], uz: 'svitshot', en: 'sweatshirt' },
  sweater: { ru: ['вязаный свитер', 'm'], uz: "to'qilgan sviter", en: 'knit sweater' },
  puffer: { ru: ['пуховик', 'm'], uz: 'pufakli kurtka', en: 'puffer jacket' },
  bomber: { ru: ['бомбер', 'm'], uz: 'bomber kurtka', en: 'bomber jacket' },
  'leather-jacket': { ru: ['кожаная куртка', 'f'], uz: 'charm kurtka', en: 'leather jacket' },
  'denim-jacket': { ru: ['джинсовая куртка', 'f'], uz: 'jinsi kurtka', en: 'denim jacket' },
  windbreaker: { ru: ['ветровка', 'f'], uz: 'shamolpana kurtka', en: 'windbreaker' },
  'winter-jacket': { ru: ['зимняя куртка', 'f'], uz: 'qishki kurtka', en: 'winter jacket' },
  'baggy-jeans': { ru: ['свободные джинсы', 'p'], uz: 'keng jinsi shim', en: 'baggy jeans' },
  'straight-jeans': { ru: ['джинсы прямого кроя', 'p'], uz: "to'g'ri jinsi shim", en: 'straight jeans' },
  'slim-jeans': { ru: ['зауженные джинсы', 'p'], uz: 'tor jinsi shim', en: 'slim jeans' },
  cargo: { ru: ['брюки карго', 'p'], uz: 'kargo shim', en: 'cargo pants' },
  'wide-pants': { ru: ['широкие брюки', 'p'], uz: 'keng shim', en: 'wide leg pants' },
  'classic-pants': { ru: ['классические брюки', 'p'], uz: 'klassik shim', en: 'classic trousers' },
  joggers: { ru: ['джоггеры', 'p'], uz: 'joggers shim', en: 'joggers' },
  sweatpants: { ru: ['спортивные штаны', 'p'], uz: 'sport shim', en: 'sweatpants' },
  shorts: { ru: ['шорты', 'p'], uz: 'shortik', en: 'shorts' },
  lowtop: { ru: ['кроссовки', 'p'], uz: 'krossovka', en: 'sneakers' },
  hightop: { ru: ['высокие кроссовки', 'p'], uz: 'baland krossovka', en: 'high top sneakers' },
  chunky: { ru: ['массивные кроссовки', 'p'], uz: 'qalin tagli krossovka', en: 'chunky sneakers' },
  basketball: { ru: ['баскетбольные кроссовки', 'p'], uz: 'basketbol krossovka', en: 'basketball shoes' },
  running: { ru: ['беговые кроссовки', 'p'], uz: 'yugurish krossovkasi', en: 'running shoes' },
  casual: { ru: ['кеды', 'p'], uz: 'kedi', en: 'canvas sneakers' },
  boots: { ru: ['ботинки', 'p'], uz: 'botinka', en: 'boots' },
  trail: { ru: ['трейловые кроссовки', 'p'], uz: 'trail krossovka', en: 'trail running shoes' },
  oxford: { ru: ['туфли оксфорды', 'p'], uz: 'oksford tufli', en: 'oxford shoes' },
  loafer: { ru: ['лоферы', 'p'], uz: 'lofer tufli', en: 'loafers' },
  'winter-boots': { ru: ['ботинки', 'p'], uz: 'botinka', en: 'boots' },
  cap: { ru: ['бейсболка', 'f'], uz: 'beysbolka', en: 'baseball cap' },
  beanie: { ru: ['шапка бини', 'f'], uz: 'bini shapka', en: 'beanie' },
  sunglasses: { ru: ['солнцезащитные очки', 'p'], uz: "quyosh ko'zoynagi", en: 'sunglasses' },
  watch: { ru: ['наручные часы', 'p'], uz: "qo'l soati", en: 'wrist watch' },
  backpack: { ru: ['рюкзак', 'm'], uz: 'ryukzak', en: 'backpack' },
  crossbody: { ru: ['сумка через плечо', 'f'], uz: 'yelkadan osma sumka', en: 'crossbody bag' },
  messenger: { ru: ['сумка-мессенджер', 'f'], uz: 'messenjer sumka', en: 'messenger bag' },
};

// base colour -> ru [m, f, n, p], uz, en
const C = {
  Black: { ru: ['чёрный', 'чёрная', 'чёрное', 'чёрные'], uz: 'qora', en: 'black' },
  White: { ru: ['белый', 'белая', 'белое', 'белые'], uz: 'oq', en: 'white' },
  Grey: { ru: ['серый', 'серая', 'серое', 'серые'], uz: 'kulrang', en: 'grey' },
  Blue: { ru: ['синий', 'синяя', 'синее', 'синие'], uz: "ko'k", en: 'blue' },
  Green: { ru: ['зелёный', 'зелёная', 'зелёное', 'зелёные'], uz: 'yashil', en: 'green' },
  Red: { ru: ['красный', 'красная', 'красное', 'красные'], uz: 'qizil', en: 'red' },
  Brown: { ru: ['коричневый', 'коричневая', 'коричневое', 'коричневые'], uz: 'jigarrang', en: 'brown' },
  Beige: { ru: ['бежевый', 'бежевая', 'бежевое', 'бежевые'], uz: 'bej', en: 'beige' },
  Violet: { ru: ['фиолетовый', 'фиолетовая', 'фиолетовое', 'фиолетовые'], uz: 'binafsha', en: 'purple' },
  Yellow: { ru: ['жёлтый', 'жёлтая', 'жёлтое', 'жёлтые'], uz: 'sariq', en: 'yellow' },
};
const G = { m: 0, f: 1, n: 2, p: 3 };

export function colourClassOf(hex) {
  hex = String(hex || '#808080');
  if (/^#[0-9a-f]{3}$/i.test(hex)) hex = '#' + hex.slice(1).split('').map((c) => c + c).join('');
  if (!/^#[0-9a-f]{6}$/i.test(hex)) hex = '#808080';
  const r = parseInt(hex.slice(1, 3), 16) / 255;
  const g = parseInt(hex.slice(3, 5), 16) / 255;
  const b = parseInt(hex.slice(5, 7), 16) / 255;
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const l = (mx + mn) / 2;
  const d = mx - mn;
  if (l < 0.16) return 'Black';
  if (l > 0.86) return 'White';
  if (d < 0.1) return 'Grey';
  let h;
  if (mx === r) h = ((g - b) / d) % 6;
  else if (mx === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  if (l > 0.65 && d < 0.25) return 'Beige';
  if (h < 15 || h >= 345) return 'Red';
  if (h < 45) return l < 0.45 ? 'Brown' : 'Beige';
  if (h < 70) return 'Yellow';
  if (h < 170) return 'Green';
  if (h < 250) return 'Blue';
  if (h < 345) return 'Violet';
  return 'Grey';
}

// adjectives: ru [m, f, n, p], uz, en
const SEASON_W = {
  summer: { ru: ['летний', 'летняя', 'летнее', 'летние'], uz: 'yozgi', en: 'summer' },
  demi: { ru: ['демисезонный', 'демисезонная', 'демисезонное', 'демисезонные'], uz: 'kuz-bahor', en: 'mid-season' },
  winter: { ru: ['зимний', 'зимняя', 'зимнее', 'зимние'], uz: 'qishki', en: 'winter' },
};
const GENDER_W = {
  male: { ru: ['мужской', 'мужская', 'мужское', 'мужские'], uz: 'erkaklar', en: "men's" },
  female: { ru: ['женский', 'женская', 'женское', 'женские'], uz: 'ayollar', en: "women's" },
};
const MATERIAL_W = {
  leather: { ru: ['кожаный', 'кожаная', 'кожаное', 'кожаные'], uz: 'charm', en: 'leather' },
  suede: { ru: ['замшевый', 'замшевая', 'замшевое', 'замшевые'], uz: 'zamsh', en: 'suede' },
  textile: { ru: ['текстильный', 'текстильная', 'текстильное', 'текстильные'], uz: 'tekstil', en: 'textile' },
  synthetic: { ru: ['синтетический', 'синтетическая', 'синтетическое', 'синтетические'], uz: 'sintetik', en: 'synthetic' },
  cotton: { ru: ['хлопковый', 'хлопковая', 'хлопковое', 'хлопковые'], uz: 'paxta', en: 'cotton' },
  denim: { ru: ['джинсовый', 'джинсовая', 'джинсовое', 'джинсовые'], uz: 'jinsi', en: 'denim' },
  wool: { ru: ['шерстяной', 'шерстяная', 'шерстяное', 'шерстяные'], uz: 'jun', en: 'wool' },
  fleece: { ru: ['флисовый', 'флисовая', 'флисовое', 'флисовые'], uz: 'flis', en: 'fleece' },
  nylon: { ru: ['нейлоновый', 'нейлоновая', 'нейлоновое', 'нейлоновые'], uz: 'neylon', en: 'nylon' },
  down: { ru: ['пуховый', 'пуховая', 'пуховое', 'пуховые'], uz: 'parli', en: 'down' },
  membrane: { ru: ['мембранный', 'мембранная', 'мембранное', 'мембранные'], uz: 'membranali', en: 'membrane' },
};
// features: post = placed after the noun in Russian (as in «ботинки утеплённые водонепроницаемые»)
const FEATURE_W = {
  insulated: { ru: ['утеплённый', 'утеплённая', 'утеплённое', 'утеплённые'], uz: 'issiq', en: 'insulated' },
  waterproof: { ru: ['водонепроницаемый', 'водонепроницаемая', 'водонепроницаемое', 'водонепроницаемые'], uz: "suv o'tkazmaydigan", en: 'waterproof' },
  waterResistant: { ru: ['водоотталкивающий', 'водоотталкивающая', 'водоотталкивающее', 'водоотталкивающие'], uz: 'suvga chidamli', en: 'water-resistant' },
  breathable: { ru: ['дышащий', 'дышащая', 'дышащее', 'дышащие'], uz: "havo o'tkazuvchan", en: 'breathable' },
  antiSlip: { ru: 'с нескользящей подошвой', uz: 'sirpanmaydigan tagli', en: 'anti-slip' },
  cushioning: { ru: 'с амортизацией', uz: 'amortizatsiyali', en: 'cushioned' },
};
const FEATURE_ORDER = ['insulated', 'waterproof', 'waterResistant', 'breathable', 'antiSlip', 'cushioning'];
const GENDERED = (type) => !['sunglasses', 'watch', 'backpack', 'crossbody', 'messenger', 'cap', 'beanie'].includes(type);

const stem = (w) => w.toLowerCase().replace(/ё/g, 'е').slice(0, 5);

/**
 * Search phrase for an outfit item in 'ru' | 'uz' | 'en', built from its type, colour, season, gender, material and
 * real characteristics (see data/attributes.js), e.g. «чёрные зимние мужские ботинки утеплённые водонепроницаемые».
 * opts: { gender: 'male' | 'female', detail: 'full' | 'short' }
 */
export function searchQuery(item, lang = 'ru', opts = {}) {
  const t = T[item.type];
  if (!t) return item.name || '';
  const a = attrsOf(item);
  const full = opts.detail !== 'short';
  const c = C[colourClassOf(item.color || '#808080')];
  const season = a.seasons.length === 1 ? SEASON_W[a.seasons[0]] : null;
  const gender = opts.gender && GENDERED(item.type) ? GENDER_W[opts.gender] : null;
  const mat = full && a.material ? MATERIAL_W[a.material] : null;
  const feats = full ? FEATURE_ORDER.filter((f) => a.features.includes(f)).slice(0, 3).map((f) => FEATURE_W[f]) : [];
  if (lang === 'uz' || lang === 'en') {
    const noun = t[lang];
    const words = [c[lang]];
    if (season && !noun.includes(season[lang])) words.push(season[lang]);
    if (gender) words.push(gender[lang]);
    feats.forEach((f) => words.push(f[lang]));
    if (mat && !noun.includes(mat[lang])) words.push(mat[lang]);
    words.push(noun);
    return words.join(' ');
  }
  const [phrase, g] = t.ru;
  const gi = G[g];
  const has = (w) => phrase.split(' ').some((x) => stem(x) === stem(w));
  const words = [c.ru[gi]];
  if (season && !has(season.ru[gi])) words.push(season.ru[gi]);
  if (gender) words.push(gender.ru[gi]);
  if (mat && !has(mat.ru[gi])) words.push(mat.ru[gi]);
  words.push(phrase);
  feats.forEach((f) => words.push(Array.isArray(f.ru) ? f.ru[gi] : f.ru));
  return words.join(' ');
}

export const SHOPS = [
  { id: 'google-search', name: 'Google Search', url: (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}` },
  { id: 'google', name: 'Google Shopping', url: (q) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(q)}` },
  { id: 'uzum', name: 'Uzum Market', url: (q, lang) => `https://uzum.uz/${lang === 'uz' ? 'uz' : 'ru'}/search?query=${encodeURIComponent(q)}` },
  { id: 'wb', name: 'Wildberries', url: (q) => `https://www.wildberries.ru/catalog/0/search.aspx?search=${encodeURIComponent(q)}` },
  { id: 'ozon', name: 'Ozon', url: (q) => `https://www.ozon.ru/search/?text=${encodeURIComponent(q)}` },
  { id: 'ali', name: 'AliExpress', url: (q) => `https://www.aliexpress.com/wholesale?SearchText=${encodeURIComponent(q)}` },
  { id: 'amazon', name: 'Amazon', url: (q) => `https://www.amazon.com/s?k=${encodeURIComponent(q)}` },
];
/** Backup for Uzum if its own search page changes: the same query restricted to uzum.uz through Google. */
export const uzumViaGoogle = (q) => `https://www.google.com/search?q=${encodeURIComponent(`site:uzum.uz ${q}`)}`;
export const shopUrl = (shopId, q, lang) => (SHOPS.find((s) => s.id === shopId) || SHOPS[0]).url(q, lang);
