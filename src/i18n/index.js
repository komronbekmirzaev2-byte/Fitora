// Tiny i18n: English source text is the key, dictionary maps it to [ru, uz]. Language persists in localStorage.
import { useSyncExternalStore } from 'react';
import { D } from './dict.js';

const KEY = 'fitora:lang';
export const LANGS = ['ru', 'uz'];
const listeners = new Set();

function initial() {
  try {
    const s = localStorage.getItem(KEY);
    if (LANGS.includes(s)) return s;
  } catch {
    /* ignore */
  }
  return typeof navigator !== 'undefined' && /^uz/i.test(navigator.language || '') ? 'uz' : 'ru';
}
let lang = initial();
if (typeof document !== 'undefined') document.documentElement.lang = lang === 'uz' ? 'uz' : 'ru';

export const getLang = () => lang;
export function setLang(l) {
  if (!LANGS.includes(l) || l === lang) return;
  lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* ignore */
  }
  if (typeof document !== 'undefined') document.documentElement.lang = l;
  listeners.forEach((f) => f());
}
export function useLang() {
  return useSyncExternalStore(
    (f) => (listeners.add(f), () => listeners.delete(f)),
    () => lang
  );
}

/** t('English text', {n: 3}) -> translated string with {n} placeholders filled. */
export function t(key, vars) {
  const e = D[key];
  let s;
  if (e) s = e[lang === 'ru' ? 0 : 1];
  else if (typeof key === 'string' && key.includes(' — ')) s = key.split(' — ').map((p) => t(p)).join(' — '); // "Hoodie — Black"
  else {
    s = key;
    if (import.meta.env && import.meta.env.DEV && typeof key === 'string' && /[A-Za-z]{2}/.test(key)) (window.__i18nMissing ||= new Set()).add(key);
  }
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? vars[k] : m));
  return s;
}
export const hasTranslation = (key) => !!D[key];

// ---- dates (own names: browser Intl gives broken month names for uz)
const MON = {
  ru: ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'],
  uz: ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
};
const MON_GEN = { ru: ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'], uz: MON.uz };
const WD = {
  ru: ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'],
  uz: ['yakshanba', 'dushanba', 'seshanba', 'chorshanba', 'payshanba', 'juma', 'shanba'],
};
const WD_SHORT = { ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'], uz: ['Yak', 'Dush', 'Sesh', 'Chor', 'Pay', 'Juma', 'Shan'] };
/** "четверг, 3 декабря" / "payshanba, 3-dekabr" */
export function dateLong(d) {
  const L = lang;
  return `${WD[L][d.getDay()]}, ${L === 'ru' ? `${d.getDate()} ${MON_GEN.ru[d.getMonth()]}` : `${d.getDate()}-${MON.uz[d.getMonth()]}`}`;
}
/** "декабрь 2026" */
export const monthYear = (d) => `${MON[lang][d.getMonth()]} ${d.getFullYear()}`.replace(/^./, (c) => c.toUpperCase());
/** weekday short name for JS day index 0=Sunday */
export const weekdayShort = (i) => WD_SHORT[lang][i];
/** 03.12.2026 */
export const dateNumeric = (d) => `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
