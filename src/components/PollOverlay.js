import React, { useEffect, useState } from 'react';
import { subscribeFeed } from '../relay';

const HEX = /^[0-9a-fA-F]{6}$/;
const col = (q, k, d) => { const v = q.get(k); return v && HEX.test(v) ? `#${v}` : d; };

// Overlay « Sondage » pour OBS : ?overlay=poll&room=XXXX — affiche les titres à voter et les scores en direct
const PollOverlay = () => {
  const q = new URLSearchParams(window.location.search);
  const P = col(q, 'p', '#571249'); const S = col(q, 's', '#9917f0'); const A = col(q, 'a', '#a855f7');
  const [poll, setPoll] = useState(null);
  const [winner, setWinner] = useState(null);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    document.title = 'Spotizer — Sondage';
    document.body.style.background = 'transparent'; document.documentElement.style.background = 'transparent';
    let t = null;
    const stop = subscribeFeed((d) => {
      if (d?.type !== 'poll') return;
      setPoll(d.poll || null);
      if (d.winner) { setWinner(d.winner); clearTimeout(t); t = setTimeout(() => setWinner(null), 10000); }
      if (d.poll) { setWinner(null); }
    });
    const id = setInterval(() => setNow(Date.now()), 500);
    return () => { stop(); clearInterval(id); clearTimeout(t); };
  }, []);
  const total = poll ? poll.options.reduce((a, o) => a + o.votes, 0) : 0;
  const left = poll ? Math.max(0, Math.ceil((poll.endsAt - now) / 1000)) : 0;
  const show = !!poll || !!winner;
  return (
    <div className={`pv-root ${show ? 'show' : ''}`} style={{ '--p': P, '--s': S, '--a': A }}>
      <style>{`
        html,body{margin:0;background:transparent!important;overflow:hidden}
        .pv-root{font-family:'Segoe UI',Arial,sans-serif;width:560px;padding:14px;box-sizing:border-box;color:#fff;opacity:0;transform:translateY(12px);transition:.4s}
        .pv-root.show{opacity:1;transform:none}
        .pv-card{border-radius:18px;padding:14px 16px;background:linear-gradient(135deg,var(--p),var(--s));box-shadow:0 8px 28px rgba(0,0,0,.45),0 0 0 3px var(--a) inset}
        .pv-head{display:flex;justify-content:space-between;font-weight:800;font-size:22px;margin-bottom:10px;text-shadow:0 2px 4px rgba(0,0,0,.5)}
        .pv-row{position:relative;display:flex;align-items:center;gap:10px;margin:8px 0;padding:6px;border-radius:12px;background:rgba(0,0,0,.35);overflow:hidden}
        .pv-fill{position:absolute;inset:0 auto 0 0;background:linear-gradient(90deg,var(--a),transparent);opacity:.55;transition:width .5s}
        .pv-row>*:not(.pv-fill){position:relative}
        .pv-n{font-weight:900;font-size:20px;width:34px;text-align:center}
        .pv-cover{width:46px;height:46px;border-radius:8px;object-fit:cover}
        .pv-info{flex:1;min-width:0}
        .pv-t{font-weight:800;font-size:18px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .pv-a{font-size:13px;opacity:.85;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .pv-v{font-weight:900;font-size:20px;min-width:40px;text-align:right}
        .dense .pv-row{margin:4px 0;padding:3px 6px}.dense .pv-cover{width:30px;height:30px}.dense .pv-t{font-size:14px}.dense .pv-a{display:none}.dense .pv-n,.dense .pv-v{font-size:15px}.dense .pv-head{font-size:18px;margin-bottom:6px}
        .pv-win{text-align:center;font-weight:900;font-size:24px;text-shadow:0 2px 4px rgba(0,0,0,.5)}
      `}</style>
      {poll && (
        <div className={`pv-card${poll.options.length > 5 ? ' dense' : ''}`}>
          <div className="pv-head"><span>🗳️ Vote : tape !1 !2 …</span><span>{left}s</span></div>
          {poll.options.map((o, i) => (
            <div className="pv-row" key={i}>
              <div className="pv-fill" style={{ width: `${total ? (o.votes / total) * 100 : 0}%` }} />
              <span className="pv-n">!{i + 1}</span>
              {o.cover && <img className="pv-cover" src={o.cover} alt="" />}
              <div className="pv-info"><div className="pv-t">{o.title}</div><div className="pv-a">{o.artist}</div></div>
              <span className="pv-v">{o.votes}</span>
            </div>
          ))}
        </div>
      )}
      {!poll && winner && <div className="pv-card"><div className="pv-win">🏆 {winner.title}<div className="pv-a">{winner.artist} • {winner.votes} vote(s)</div></div></div>}
    </div>
  );
};
export default PollOverlay;
