import React, { useEffect, useState } from 'react';
import { subscribeFeed } from '../relay';

const HEX = /^[0-9a-fA-F]{6}$/;
const col = (q, k, d) => { const v = q.get(k); return v && HEX.test(v) ? `#${v}` : d; };

// Overlay « Pause » pour OBS : ?overlay=pause&room=XXXX — compte à rebours, apparaît seulement pendant une pause
const PauseOverlay = () => {
  const q = new URLSearchParams(window.location.search);
  const P = col(q, 'p', '#571249'); const S = col(q, 's', '#9917f0'); const A = col(q, 'a', '#a855f7');
  const [pause, setPause] = useState(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    document.title = 'Spotizer — Pause';
    document.body.style.background = 'transparent'; document.documentElement.style.background = 'transparent';
    const stop = subscribeFeed((d) => { if (d?.type === 'pause') setPause(d.until && d.until > Date.now() ? d : null); });
    const id = setInterval(() => setNow(Date.now()), 250);
    return () => { stop(); clearInterval(id); };
  }, []);
  const left = pause ? Math.max(0, Math.ceil((pause.until - now) / 1000)) : 0;
  const show = !!pause && left > 0;
  const pct = pause && pause.total ? Math.max(0, Math.min(100, ((pause.until - now) / pause.total) * 100)) : 0;
  const mm = String(Math.floor(left / 60)); const ss = String(left % 60).padStart(2, '0');
  return (
    <div className={`pz-root ${show ? 'show' : ''}`} style={{ '--p': P, '--s': S, '--a': A }}>
      <style>{`
        html,body{margin:0;background:transparent!important;overflow:hidden}
        .pz-root{font-family:'Segoe UI',Arial,sans-serif;width:640px;padding:16px;box-sizing:border-box;color:#fff;text-align:center;opacity:0;transform:scale(.96);transition:.45s}
        .pz-root.show{opacity:1;transform:none}
        .pz-card{border-radius:22px;padding:18px 22px 20px;background:linear-gradient(135deg,var(--p),var(--s));box-shadow:0 10px 34px rgba(0,0,0,.5),0 0 0 3px var(--a) inset}
        .pz-label{font-size:26px;font-weight:800;text-shadow:0 2px 6px rgba(0,0,0,.55)}
        .pz-time{font-size:96px;line-height:1.05;font-weight:900;font-variant-numeric:tabular-nums;text-shadow:0 4px 12px rgba(0,0,0,.55)}
        .pz-sub{font-size:16px;opacity:.9;margin-bottom:10px}
        .pz-bar{height:10px;border-radius:6px;background:rgba(0,0,0,.35);overflow:hidden}
        .pz-bar i{display:block;height:100%;background:linear-gradient(90deg,var(--a),#fff);border-radius:6px;transition:width .3s linear}
      `}</style>
      <div className="pz-card">
        <div className="pz-label">{pause?.label || '☕ Pause'}</div>
        <div className="pz-time">{mm}:{ss}</div>
        <div className="pz-sub">On revient très vite !</div>
        <div className="pz-bar"><i style={{ width: `${pct}%` }} /></div>
      </div>
    </div>
  );
};
export default PauseOverlay;
