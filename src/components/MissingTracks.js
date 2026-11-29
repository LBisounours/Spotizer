import React, { useMemo, useState } from 'react';
import TrackRow from './TrackRow';
import { normalize } from '../utils';

const PAGE = 60;

// Titres pas encore rangés : absents de CETTE playlist, ou absents de TOUTES tes playlists
const MissingTracks = ({
  musicDatabase, playlist, playlists, currentTrack, isPlaying, currentTheme,
  onPlay, onAdd, onAddMany, onAddToQueue, onContextMenu, onOpenArtist, onOpenGenre, onClose
}) => {
  const [scope, setScope] = useState('here'); // 'here' | 'any'
  const [q, setQ] = useState('');
  const [genre, setGenre] = useState('');
  const [limit, setLimit] = useState(PAGE);

  const inHere = useMemo(() => new Set(playlist.tracks.map((t) => t.id)), [playlist]);
  const inAny = useMemo(() => {
    const s = new Set();
    playlists.forEach((p) => p.tracks.forEach((t) => s.add(t.id)));
    return s;
  }, [playlists]);

  const base = useMemo(
    () => musicDatabase.filter((t) => (scope === 'here' ? !inHere.has(t.id) : !inAny.has(t.id))),
    [musicDatabase, scope, inHere, inAny]
  );
  const genres = useMemo(() => [...new Set(base.map((t) => t.genre))].sort(), [base]);
  const list = useMemo(() => {
    const n = normalize(q);
    return base.filter((t) => (!genre || t.genre === genre)
      && (!n || normalize(`${t.title} ${t.artist} ${t.genre}`).includes(n)));
  }, [base, q, genre]);

  return (
    <div className="missing-panel">
      <div className="missing-head">
        <h3>🧩 Titres à ajouter à « {playlist.name} »</h3>
        <button className="qf-chip" onClick={onClose}>✕ Fermer</button>
      </div>
      <div className="quick-filters">
        <button className={`qf-chip ${scope === 'here' ? 'on' : ''}`} onClick={() => { setScope('here'); setLimit(PAGE); }}>
          Absents de cette playlist ({musicDatabase.length - inHere.size})
        </button>
        <button className={`qf-chip ${scope === 'any' ? 'on' : ''}`} onClick={() => { setScope('any'); setLimit(PAGE); }}>
          Dans aucune de mes playlists ({musicDatabase.length - inAny.size})
        </button>
      </div>
      <div className="missing-tools">
        <input className="missing-search" placeholder="Filtrer (titre, artiste, genre)…" value={q}
          onChange={(e) => { setQ(e.target.value); setLimit(PAGE); }} />
        <select className="playlist-sort" value={genre} onChange={(e) => { setGenre(e.target.value); setLimit(PAGE); }}>
          <option value="">Tous les genres</option>
          {genres.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <button className="btn btn-secondary" disabled={!list.length}
          onClick={() => onAddMany(list)}>➕ Tout ajouter ({list.length})</button>
      </div>
      {list.length === 0 ? (
        <p className="missing-empty">🎉 Rien à ajouter ici : tout est déjà rangé !</p>
      ) : (
        <>
          <div className="playlist-tracks-list">
            {list.slice(0, limit).map((t, i) => (
              <TrackRow key={t.id} track={t} index={i} isCurrent={currentTrack?.id === t.id} isPlaying={isPlaying}
                currentTheme={currentTheme} onPlay={() => onPlay(t, list)} onAddToPlaylist={onAdd}
                onAddToQueue={onAddToQueue} onContextMenu={onContextMenu} onOpenArtist={onOpenArtist} onOpenGenre={onOpenGenre} />
            ))}
          </div>
          {list.length > limit && (
            <button className="btn btn-secondary missing-more" onClick={() => setLimit((n) => n + PAGE)}>
              Afficher {Math.min(PAGE, list.length - limit)} de plus ({list.length - limit} restants)
            </button>
          )}
        </>
      )}
    </div>
  );
};

export default MissingTracks;
