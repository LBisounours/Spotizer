import React, { useEffect, useMemo, useRef, useState } from 'react';
import { normalize } from '../utils';

// Palette de commandes (Ctrl+P) : pages, actions, playlists et titres
const CommandPalette = ({ open, onClose, commands, tracks, playlists, onPlayTrack, onOpenPlaylist }) => {
  const [q, setQ] = useState('');
  const [idx, setIdx] = useState(0);
  const input = useRef(null);
  useEffect(() => { if (open) { setQ(''); setIdx(0); setTimeout(() => input.current?.focus(), 30); } }, [open]);

  const items = useMemo(() => {
    const n = normalize(q);
    const cmd = commands.filter((c) => !n || normalize(c.label).includes(n)).map((c) => ({ key: `c-${c.label}`, icon: c.icon, label: c.label, run: c.run }));
    if (!n) return cmd;
    const pls = playlists.filter((p) => normalize(p.name).includes(n)).slice(0, 4).map((p) => ({ key: `p-${p.id}`, icon: '📚', label: `Playlist : ${p.name}`, run: () => onOpenPlaylist(p) }));
    const trs = tracks.filter((t) => normalize(`${t.title} ${t.artist}`).includes(n)).slice(0, 8).map((t) => ({ key: `t-${t.id}`, icon: '🎵', label: `${t.title} — ${t.artist.trim()}`, run: () => onPlayTrack(t) }));
    return [...cmd, ...pls, ...trs];
  }, [q, commands, tracks, playlists, onPlayTrack, onOpenPlaylist]);

  if (!open) return null;
  const go = (it) => { onClose(); it?.run(); };
  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div className="palette" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Palette de commandes">
        <input ref={input} value={q} placeholder="Taper une commande, un titre, une playlist…" onChange={(e) => { setQ(e.target.value); setIdx(0); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setIdx((i) => Math.min(items.length - 1, i + 1)); }
            else if (e.key === 'ArrowUp') { e.preventDefault(); setIdx((i) => Math.max(0, i - 1)); }
            else if (e.key === 'Enter') { e.preventDefault(); go(items[idx]); }
            else if (e.key === 'Escape') onClose();
          }} />
        <div className="palette-list">
          {items.length === 0 && <div className="palette-empty">Aucun résultat</div>}
          {items.map((it, i) => (
            <button key={it.key} className={i === idx ? 'on' : ''} onMouseEnter={() => setIdx(i)} onClick={() => go(it)}><span>{it.icon}</span>{it.label}</button>
          ))}
        </div>
      </div>
    </div>
  );
};
export default CommandPalette;
