import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Sparkles, Dices, Send, Trash2, Undo2, CloudSun, ShoppingBag } from 'lucide-react';
import { useStore } from '../../hooks/useStore.js';
import { useLang, t, getLang } from '../../i18n/index.js';
import { getAiStatus, askStylist, buildPool, fetchWeather } from '../../services/StylistAPI/index.js';
import { randomOutfit } from '../../engine/OutfitGenerator/index.js';

const OCCASIONS = [['everyday', 'Everyday'], ['school', 'School'], ['walk', 'Walk'], ['party', 'Party'], ['work', 'Work']];
const WEATHER = [['hot', 'Hot (28°+)'], ['warm', 'Warm (18–27°)'], ['cool', 'Cool (8–17°)'], ['cold', 'Cold (below 8°)'], ['rain', 'Rain']];
const WEATHER_EN = { hot: 'hot, 30°C', warm: 'warm, 22°C', cool: 'cool, 12°C', cold: 'cold, 2°C', rain: 'rainy, 14°C' };
const QUICK = ['Pick a stylish casual outfit with black sneakers', 'What should I wear for a walk today?', 'What is missing in my wardrobe?', 'Make an outfit for a school day'];

const ERR = {
  not_configured: 'The AI is not configured on the server yet: set ANTHROPIC_API_KEY (see README). Random outfit and Style Score work without it.',
  network: 'Cannot reach the FITORA server. Start the app with npm run dev or npm start so that /api is available.',
  rate_limited: 'Too many requests. Please wait a minute.',
  timeout: 'The AI took too long to answer. Try again.',
  upstream: 'The AI service returned an error. Check the API key and model name on the server.',
};

export default function StylistPanel({ compact = false, onNeedWardrobe }) {
  useLang();
  const lang = getLang();
  const wardrobe = useStore((s) => s.wardrobe);
  const outfit = useStore((s) => s.outfit);
  const chat = useStore((s) => s.chat);
  const pushChat = useStore((s) => s.pushChat);
  const clearChat = useStore((s) => s.clearChat);
  const applyOutfit = useStore((s) => s.applyOutfit);
  const toast = useStore((s) => s.toast);
  const [ai, setAi] = useState(null);
  const [busy, setBusy] = useState(false);
  const [text, setText] = useState('');
  const [occasion, setOccasion] = useState('everyday');
  const [weather, setWeather] = useState('');
  const [city, setCity] = useState('');
  const [wx, setWx] = useState(null);
  const [useCatalog, setUseCatalog] = useState(wardrobe.length < 6);
  const [prev, setPrev] = useState(null);
  const [missing, setMissing] = useState([]);
  const end = useRef(null);

  useEffect(() => {
    getAiStatus().then((s) => setAi(s));
  }, []);
  useEffect(() => {
    end.current && end.current.scrollIntoView({ block: 'nearest' });
  }, [chat.length, busy]);

  const pool = useMemo(() => buildPool(wardrobe, useCatalog || wardrobe.length < 3), [wardrobe, useCatalog]);
  const weatherText = wx ? `${wx.place}: ${wx.temp}°C${wx.rain ? ', rain' : ''}, wind ${wx.wind} km/h` : weather ? WEATHER_EN[weather] : '';

  const wear = (map) => {
    setPrev(outfit);
    applyOutfit(map);
  };
  const run = async (task, userText, label) => {
    if (busy) return;
    if (!ai || !ai.ai) {
      toast(t(ERR.not_configured), 'error');
      return;
    }
    setBusy(true);
    const shown = label || userText;
    if (shown) pushChat({ role: 'user', content: shown });
    try {
      const history = useStore.getState().chat.filter((m) => m.role === 'user' || m.role === 'assistant').map(({ role, content }) => ({ role, content }));
      const r = await askStylist({ task, text: userText, lang, messages: history.length ? history : [], pool, outfit, weather: weatherText, occasion: t(OCCASIONS.find((o) => o[0] === occasion)[1]) });
      pushChat({ role: 'assistant', content: r.reply, hasOutfit: !!r.outfit });
      setMissing(r.missing);
      if (r.outfit) wear(r.outfit);
    } catch (e) {
      const msg = t(ERR[e.code] || 'Something went wrong. Try again.') + (e.code === 'upstream' && e.status ? ` (${e.status})` : '');
      pushChat({ role: 'assistant', content: msg, error: true });
    } finally {
      setBusy(false);
    }
  };
  const send = () => {
    const v = text.trim();
    if (!v) return;
    setText('');
    run('chat', v);
  };
  const random = () => {
    const o = randomOutfit(pool);
    if (!o) return toast(t('Your wardrobe is empty'), 'info');
    wear(o);
    toast(t('Random outfit is on your avatar'), 'success');
  };
  const getWx = async () => {
    if (!city.trim()) return;
    try {
      const w = await fetchWeather(city.trim());
      setWx(w);
      setWeather('');
    } catch (e) {
      toast(t(e.code === 'city' ? 'City not found' : 'Could not load the weather'), 'error');
    }
  };

  const disabled = busy || (ai && !ai.ai);
  return (
    <div className="space-y-4">
      {ai && !ai.ai && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-100">
          {ai.server ? t(ERR.not_configured) : t(ERR.network)}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button className="btn-primary col-span-2" disabled={disabled} onClick={() => run('create', t('Create an outfit from my wardrobe'), t('Create an outfit with AI'))}>
          <Sparkles size={16} /> {busy ? t('Thinking…') : t('Create an outfit with AI')}
        </button>
        <button className="btn-ghost" onClick={random}><Dices size={16} /> {t('Random outfit')}</button>
        <button className="btn-ghost" disabled={!prev} onClick={() => { applyOutfit(prev); setPrev(null); }}><Undo2 size={16} /> {t('Undo')}</button>
      </div>

      <div>
        <span className="label">{t('Occasion')}</span>
        <div className="flex flex-wrap gap-1.5">
          {OCCASIONS.map(([id, l]) => <button key={id} className="chip" data-on={occasion === id} onClick={() => setOccasion(id)}>{t(l)}</button>)}
        </div>
      </div>
      <div>
        <span className="label flex items-center gap-1.5"><CloudSun size={13} /> {t('Weather')}</span>
        <div className="flex flex-wrap gap-1.5">
          {WEATHER.map(([id, l]) => <button key={id} className="chip" data-on={weather === id && !wx} onClick={() => { setWeather(weather === id ? '' : id); setWx(null); }}>{t(l)}</button>)}
        </div>
        <div className="mt-2 flex gap-2">
          <input className="field !min-h-[40px]" placeholder={t('City for live weather')} value={city} onChange={(e) => setCity(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && getWx()} aria-label={t('City for live weather')} />
          <button className="btn-ghost !min-h-[40px] shrink-0" onClick={getWx}>{t('Get weather')}</button>
        </div>
        {wx && <p className="mt-1.5 text-xs text-muted">{wx.place}: {wx.temp}°C{wx.rain ? ' · ' + t('rain') : ''}</p>}
      </div>
      <label className="flex items-start gap-2 text-xs text-muted">
        <input type="checkbox" className="mt-0.5" checked={useCatalog} onChange={(e) => setUseCatalog(e.target.checked)} />
        <span>{t('Also use items from the catalogue (your wardrobe has {n} pieces)', { n: wardrobe.length })}</span>
      </label>

      <div className="rounded-2xl border border-white/10 bg-black/20">
        <div className="flex items-center justify-between px-3 pt-2.5">
          <span className="font-display text-sm font-bold">FITORA AI</span>
          {chat.length > 0 && <button className="grid h-8 w-8 place-items-center text-muted hover:text-ink" aria-label={t('Clear chat')} onClick={clearChat}><Trash2 size={15} /></button>}
        </div>
        <div className={`space-y-2 overflow-y-auto px-3 py-2 ${compact ? 'max-h-56' : 'max-h-80'}`} aria-live="polite">
          {chat.length === 0 && !busy && (
            <div className="flex flex-wrap gap-1.5">
              {QUICK.map((q) => <button key={q} className="chip !h-auto max-w-full py-1.5 text-left !text-[11px] !whitespace-normal" disabled={disabled} onClick={() => run('chat', t(q))}>{t(q)}</button>)}
            </div>
          )}
          {chat.map((m, i) => (
            <div key={i} className={`max-w-[92%] whitespace-pre-wrap rounded-2xl px-3 py-2 text-[13px] leading-snug ${m.role === 'user' ? 'ml-auto bg-violet/25' : m.error ? 'bg-rose-500/15 text-rose-100' : 'bg-white/8'}`}>
              {m.content}
              {m.hasOutfit && <div className="mt-1 text-[11px] text-violet">✓ {t('The outfit is on your avatar')}</div>}
            </div>
          ))}
          {busy && <div className="w-16 rounded-2xl bg-white/8 px-3 py-2"><span className="skeleton block h-3 w-full rounded" /></div>}
          <div ref={end} />
        </div>
        <div className="flex gap-2 p-2.5">
          <input className="field !min-h-[42px]" value={text} maxLength={500} placeholder={t('Ask your stylist…')} aria-label={t('Ask your stylist…')} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && send()} />
          <button className="btn-primary !min-h-[42px] !px-3" disabled={disabled || !text.trim()} aria-label={t('Send')} onClick={send}><Send size={16} /></button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button className="btn-ghost text-xs" disabled={disabled} onClick={() => run('analyse', t('Analyse my current outfit'))}>{t('Analyse my outfit')}</button>
        <button className="btn-ghost text-xs" disabled={disabled} onClick={() => run('gaps', t('What is missing in my wardrobe?'))}>{t('What is missing?')}</button>
      </div>
      {missing.length > 0 && (
        <div className="rounded-xl border border-white/10 p-3 text-xs">
          <span className="label flex items-center gap-1.5"><ShoppingBag size={13} /> {t('Worth adding to your wardrobe')}</span>
          <ul className="list-inside list-disc space-y-0.5">{missing.map((m, i) => <li key={i}>{m}</li>)}</ul>
        </div>
      )}
    </div>
  );
}
