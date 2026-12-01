import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { loadJSON } from '../utils_storage';
import { formatClock } from '../utils';

const DEFAULT_THEME = { primary: '#571249', secondary: '#9917f0', accent: '#a855f7' };
const HEX = /^#?[0-9a-fA-F]{6}$/;
const fromUrl = () => {
  const q = new URLSearchParams(window.location.search);
  const c = (k) => { const v = q.get(k); return v && HEX.test(v) ? `#${v.replace('#', '')}` : null; };
  const t = { primary: c('p'), secondary: c('s'), accent: c('a') };
  return t.primary || t.secondary ? { ...DEFAULT_THEME, ...Object.fromEntries(Object.entries(t).filter(([, v]) => v)) } : null;
};

// Texte qui défile (aller-retour) uniquement s'il est trop long : la taille de l'overlay ne change jamais
const Marquee = ({ text, className }) => {
  const box = useRef(null);
  const inner = useRef(null);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const measure = () => {
      if (!box.current || !inner.current) return;
      setShift(Math.max(0, Math.ceil(inner.current.scrollWidth - box.current.clientWidth)));
    };
    measure();
    const t = setTimeout(measure, 300);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <div ref={box} className={`ov-marq ${className || ''}`}>
      <span ref={inner} key={text}
        style={shift ? { '--shift': `-${shift}px`, animation: `ovmarq ${Math.max(6, shift / 28 + 4)}s ease-in-out infinite alternate` } : undefined}>
        {text}
      </span>
    </div>
  );
};

// Overlay « Now Playing » pour OBS : ouvrir l'application avec ?overlay=1
// Reçoit les infos de la fenêtre principale via BroadcastChannel (temps réel) et localStorage (état initial).
// Les couleurs suivent le thème choisi dans Spotizer (ou ?p=&s=&a= dans l'adresse).
const Overlay = () => {
  const [np, setNp] = useState(() => loadJSON('spotizer-now-playing', null));
  const [time, setTime] = useState({ currentTime: 0, duration: np?.duration || 0 });
  const urlTheme = useRef(fromUrl());
  const q = useRef(new URLSearchParams(window.location.search));
  const style = ['classic', 'compact', 'minimal'].includes(q.current.get('style')) ? q.current.get('style') : 'classic';
  const showNext = q.current.get('next') === '1';
  const [pause, setPause] = useState(null);

  useEffect(() => {
    document.title = 'Spotizer — Overlay';
    document.body.style.background = 'transparent';
    document.documentElement.style.background = 'transparent';

    let channel = null;
    try {
      channel = new BroadcastChannel('spotizer-np');
      channel.onmessage = (e) => {
        if (e.data?.type === 'np') {
          setNp(e.data.payload);
          setTime({ currentTime: e.data.payload?.currentTime || 0, duration: e.data.payload?.duration || 0 });
        } else if (e.data?.type === 'pause') {
          setPause(e.data.until ? e.data : null);
        } else if (e.data?.type === 'time') {
          setTime({ currentTime: e.data.currentTime, duration: e.data.duration });
        }
      };
    } catch (err) { /* BroadcastChannel indisponible */ }

    const onStorage = (e) => {
      if (e.key === 'spotizer-now-playing') setNp(loadJSON('spotizer-now-playing', null));
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      if (channel) channel.close();
    };
  }, []);

  const [now, setNow] = useState(Date.now());
  useEffect(() => { if (!pause) return undefined; const id = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(id); }, [pause]);
  const left = pause ? Math.max(0, Math.ceil((pause.until - now) / 1000)) : 0;
  const theme = np?.theme || urlTheme.current || DEFAULT_THEME;
  const visible = !!np && np.isPlaying;
  const pct = time.duration ? Math.min(100, (time.currentTime / time.duration) * 100) : 0;

  return (
    <div className={`ov-root ov-${style} ${visible || (pause && left > 0) ? 'show' : ''}`}
      style={{ '--p': theme.primary, '--s': theme.secondary, '--a': theme.accent }}>
      <style>{`
        html, body, #root { background: transparent !important; margin: 0; overflow: hidden; }
        .ov-root { font-family: 'Segoe UI', -apple-system, Roboto, sans-serif; padding: 26px; box-sizing: border-box; }
        .ov-card {
          display: flex; align-items: center; gap: 22px; width: 680px; height: 128px; box-sizing: border-box; color: #fff;
          transform: translateY(14px); opacity: 0; transition: transform .6s cubic-bezier(.2,.9,.2,1), opacity .5s ease;
        }
        .ov-root.show .ov-card { transform: none; opacity: 1; }
        .ov-cover { width: 116px; height: 116px; flex: none; border-radius: 14px; object-fit: cover; display: block;
          border: 4px solid var(--s); outline: 3px solid var(--p); outline-offset: 0; background: rgba(0,0,0,.35); }
        .ov-info { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; }
        .ov-marq { overflow: hidden; white-space: nowrap; max-width: 100%; padding: 4px 4px; margin: -4px -4px; }
        .ov-marq > span { display: inline-block; }
        /* contour des textes = couleur du thème (pas d'ombre floue) */
        .ov-title, .ov-artist, .ov-time { -webkit-text-stroke: 6px var(--p); paint-order: stroke fill; text-shadow: none; }
        .ov-title { font-size: 28px; font-weight: 800; line-height: 1.25; }
        .ov-artist { font-size: 19px; font-weight: 700; line-height: 1.25; color: #f1ecf7; }
        .ov-bar { margin-top: 12px; height: 12px; border-radius: 8px; background: rgba(255,255,255,.3); border: 3px solid var(--p); box-sizing: border-box; overflow: hidden; }
        .ov-bar > div { height: 100%; border-radius: 6px; background: linear-gradient(90deg, var(--s), var(--a)); transition: width .35s linear; }
        .ov-time { margin-top: 6px; font-size: 15px; font-weight: 800; display: flex; justify-content: space-between; }
        .ov-compact .ov-card { width: 460px; height: 76px; gap: 14px; }
        .ov-compact .ov-cover { width: 68px; height: 68px; border-width: 3px; border-radius: 10px; }
        .ov-compact .ov-title { font-size: 20px; } .ov-compact .ov-artist { font-size: 14px; }
        .ov-compact .ov-bar, .ov-compact .ov-time { display: none; }
        .ov-minimal .ov-card { width: 560px; height: 56px; }
        .ov-minimal .ov-cover, .ov-minimal .ov-bar, .ov-minimal .ov-time, .ov-minimal .ov-artist { display: none; }
        .ov-minimal .ov-title { font-size: 24px; }
        .ov-next { margin-top: 10px; width: 680px; color: #fff; font-weight: 800; font-size: 17px; -webkit-text-stroke: 5px var(--p); paint-order: stroke fill; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .ov-compact .ov-next, .ov-minimal .ov-next { width: 460px; font-size: 14px; }
        .ov-pause { color: #fff; text-align: center; width: 680px; font-weight: 900; font-size: 34px; -webkit-text-stroke: 8px var(--p); paint-order: stroke fill; }
        @keyframes ovmarq { 0%, 18% { transform: translateX(0); } 82%, 100% { transform: translateX(var(--shift)); } }
      `}</style>
      {pause && left > 0 && (
        <div className="ov-pause">{pause.label || '☕ Pause'} — {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</div>
      )}
      {np && !(pause && left > 0) && (
        <div className="ov-card">
          <img className="ov-cover" src={np.cover} alt="" />
          <div className="ov-info">
            <Marquee className="ov-title" text={np.title} />
            <Marquee className="ov-artist" text={np.artist} />
            <div className="ov-bar"><div style={{ width: `${pct}%` }} /></div>
            <div className="ov-time"><span>{formatClock(time.currentTime)}</span><span>{formatClock(time.duration)}</span></div>
          </div>
        </div>
      )}
      {np && np.next && showNext && !(pause && left > 0) && <div className="ov-next">⏭ Prochain : {np.next}</div>}
    </div>
  );
};

export default Overlay;
