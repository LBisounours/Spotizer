import React, { useEffect, useRef, useState } from 'react';

// Mini-lecteur flottant déplaçable (reste visible sur toutes les pages)
const MiniPlayer = ({ track, isPlaying, onToggle, onNext, onPrev, onClose, progress }) => {
  const [pos, setPos] = useState(() => { try { return JSON.parse(localStorage.getItem('spotizer-mini-pos')) || { x: 24, y: 90 }; } catch (e) { return { x: 24, y: 90 }; } });
  const drag = useRef(null);
  useEffect(() => { try { localStorage.setItem('spotizer-mini-pos', JSON.stringify(pos)); } catch (e) {} }, [pos]);
  if (!track) return null;
  const down = (e) => { drag.current = { dx: e.clientX - pos.x, dy: e.clientY - pos.y }; e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e) => { if (!drag.current) return; setPos({ x: Math.max(0, Math.min(window.innerWidth - 240, e.clientX - drag.current.dx)), y: Math.max(0, Math.min(window.innerHeight - 90, e.clientY - drag.current.dy)) }); };
  return (
    <div className="mini-player" style={{ left: pos.x, top: pos.y }}>
      <div className="mini-grip" onPointerDown={down} onPointerMove={move} onPointerUp={() => { drag.current = null; }} title="Déplacer">
        <img src={track.cover} alt="" /><div className="mini-info"><b>{track.title}</b><small>{track.artist.trim()}</small></div>
        <button onClick={onClose} aria-label="Fermer" onPointerDown={(e) => e.stopPropagation()}>✕</button>
      </div>
      <div className="mini-ctrl"><button onClick={onPrev}>⏮️</button><button onClick={onToggle}>{isPlaying ? '⏸️' : '▶️'}</button><button onClick={onNext}>⏭️</button></div>
      <div className="mini-bar"><i style={{ width: `${progress * 100}%` }} /></div>
    </div>
  );
};
export default MiniPlayer;
