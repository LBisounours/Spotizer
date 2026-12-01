import React, { useMemo, useState } from 'react';
import TrackRow from './TrackRow';
import { useLibrary } from '../contexts/LibraryContext';
import { normalize, splitArtists, primaryArtist, parseDuration } from '../utils';
import { useOrganize } from '../contexts/OrganizeContext';
import { useMusic } from '../contexts/MusicContext';
import { useOffline } from '../contexts/OfflineContext';

const F0 = { genre: '', artist: '', status: '', tag: '', minDur: '', maxDur: '' };

const GENRES = ['Rap', 'Pop', 'Rock', 'Electro', 'Alternative', 'Opening', 'Film', 'Théâtre', 'Remix', 'IA', 'Metal', 'Indie', 'Folk', 'J-Pop'];
const TABS = [
  { id: 'all', label: 'Tout' },
  { id: 'title', label: 'Titres' },
  { id: 'artist', label: 'Artistes' },
  { id: 'genre', label: 'Genres' }
];

const SearchPage = ({
  musicDatabase, query, onQuery, currentTrack, isPlaying, currentTheme,
  onPlay, onShuffleAll, onAddToPlaylist, onAddToQueue, onContextMenu, onOpenArtist, onOpenGenre
}) => {
  const { recentSearches, addRecentSearch, removeRecentSearch, clearRecentSearches } = useLibrary();
  const [tab, setTab] = useState('all');
  const { likedIds } = useLibrary();
  const org = useOrganize();
  const { playStats } = useMusic();
  const off = useOffline();
  const [f, setF] = useState(F0);
  const [showF, setShowF] = useState(false);
  const filtersActive = Object.values(f).some((v) => v !== '');
  const genresList = useMemo(() => [...new Set(musicDatabase.map((t) => t.genre).filter(Boolean))].sort(), [musicDatabase]);
  const passes = (t) => {
    if (f.genre && t.genre !== f.genre) return false;
    if (f.artist && !normalize(t.artist).includes(normalize(f.artist))) return false;
    if (f.tag && !(org.meta[t.id]?.tags || []).includes(f.tag)) return false;
    if (f.status === 'liked' && !likedIds.includes(t.id)) return false;
    if (f.status === 'downloaded' && !off.downloaded?.[t.id]) return false;
    if (f.status === 'never' && playStats[t.id]) return false;
    if (f.status === 'played' && !playStats[t.id]) return false;
    const d = parseDuration(t.duration);
    if (f.minDur !== '' && d < Number(f.minDur) * 60) return false;
    if (f.maxDur !== '' && d > Number(f.maxDur) * 60) return false;
    return true;
  };

  const tokens = useMemo(() => normalize(query).split(/\s+/).filter(Boolean), [query]);

  const results = useMemo(() => {
    if (!tokens.length && !filtersActive) return [];
    return musicDatabase.filter((t) => {
      if (!passes(t)) return false;
      const fields = {
        all: `${t.title} ${t.artist} ${t.album} ${t.genre}`,
        title: t.title,
        artist: t.artist,
        genre: t.genre
      }[tab];
      const hay = normalize(fields);
      return tokens.every((tok) => hay.includes(tok));
    });
  }, [musicDatabase, tokens, tab, f, likedIds, playStats, off.downloaded, org.meta]); // eslint-disable-line

  // Artistes qui correspondent à la recherche
  const artists = useMemo(() => {
    if (!tokens.length || tab === 'title' || tab === 'genre') return [];
    const names = new Map();
    musicDatabase.forEach((t) => {
      splitArtists(t.artist).forEach((a) => {
        const key = normalize(a);
        if (tokens.every((tok) => key.includes(tok)) && !names.has(key)) {
          names.set(key, { name: a, cover: t.cover });
        }
      });
    });
    return [...names.values()].slice(0, 8);
  }, [musicDatabase, tokens, tab]);

  const play = (track) => {
    addRecentSearch(query);
    onPlay(track, results);
  };

  if (!tokens.length && !filtersActive) {
    return (
      <div className="page-container">
        <div className="search-empty">
          <h2 className="search-empty-title">Rechercher dans {musicDatabase.length} musiques</h2>
          <p className="search-empty-subtitle">Trouvez vos artistes, albums et titres préférés (Ctrl+K ou / pour chercher partout)</p>

          {recentSearches.length > 0 && (
            <div className="recent-searches">
              <div className="recent-head">
                <h3 className="genres-title">Recherches récentes</h3>
                <button className="see-all-btn" onClick={clearRecentSearches}>Tout effacer</button>
              </div>
              <div className="chip-row">
                {recentSearches.map((q) => (
                  <span key={q} className="chip recent-chip">
                    <button onClick={() => onQuery(q)}>🕘 {q}</button>
                    <button className="chip-x" onClick={() => removeRecentSearch(q)} aria-label={`Supprimer ${q}`}>✕</button>
                  </span>
                ))}
              </div>
            </div>
          )}

          <button className="chip" onClick={() => setShowF(true)}>🎛️ Recherche avancée</button>
          {showF && <FilterPanel f={f} setF={setF} genres={genresList} tags={org.allTags} />}
          <div className="genres-section">
            <h3 className="genres-title">Rechercher par genre</h3>
            <div className="genres-grid">
              {GENRES.map((g) => (
                <div key={g} className="genre-card" onClick={() => onOpenGenre(g)}
                  style={{ background: currentTheme.gradient }}>
                  <h4 className="genre-name">{g}</h4>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-container">
      <div className="search-results-header">
        <h2 className="section-title">Résultats{query ? ` pour « ${query} »` : ''} ({results.length})</h2>
        {results.length > 0 && (
          <button className="shuffle-results-btn" onClick={() => onShuffleAll(results)}
            style={{ background: currentTheme.gradient }}>
            🔀 Lecture aléatoire
          </button>
        )}
      </div>

      <div className="chip-row">
        <button className={`chip ${showF || filtersActive ? 'active' : ''}`} onClick={() => setShowF((v) => !v)}>🎛️ Filtres{filtersActive ? ' •' : ''}</button>
        {TABS.map((t) => (
          <button key={t.id} className={`chip ${tab === t.id ? 'active' : ''}`} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </div>

      {showF && <FilterPanel f={f} setF={setF} genres={genresList} tags={org.allTags} />}

      {artists.length > 0 && (
        <div className="artist-row" style={{ marginBottom: 20 }}>
          {artists.map((a) => (
            <button key={a.name} className="artist-chip" onClick={() => { addRecentSearch(query); onOpenArtist(primaryArtist(a.name)); }}>
              <img src={a.cover} alt="" loading="lazy" />
              <span>{a.name}</span>
            </button>
          ))}
        </div>
      )}

      {results.length === 0 ? (
        <div className="search-empty">
          <p>Aucun résultat trouvé pour « {query} »</p>
          <p style={{ opacity: 0.7, marginTop: 8 }}>Vérifiez l'orthographe ou essayez un autre onglet.</p>
        </div>
      ) : (
        <div className="track-list">
          {results.map((track, index) => (
            <TrackRow
              key={track.id}
              track={track}
              index={index}
              isCurrent={currentTrack?.id === track.id}
              isPlaying={isPlaying}
              currentTheme={currentTheme}
              onPlay={play}
              onAddToPlaylist={onAddToPlaylist}
              onAddToQueue={onAddToQueue}
              onContextMenu={onContextMenu}
              onOpenArtist={onOpenArtist}
              onOpenGenre={onOpenGenre}
            />
          ))}
        </div>
      )}
    </div>
  );
};


const FilterPanel = ({ f, setF, genres, tags }) => {
  const up = (k, v) => setF((x) => ({ ...x, [k]: v }));
  return (
    <div className="filter-panel">
      <label>Genre<select className="form-input" value={f.genre} onChange={(e) => up('genre', e.target.value)}><option value="">Tous</option>{genres.map((g) => <option key={g}>{g}</option>)}</select></label>
      <label>Artiste<input className="form-input" value={f.artist} onChange={(e) => up('artist', e.target.value)} /></label>
      <label>Statut<select className="form-input" value={f.status} onChange={(e) => up('status', e.target.value)}><option value="">Peu importe</option><option value="liked">Likés</option><option value="downloaded">Téléchargés</option><option value="never">Jamais écoutés</option><option value="played">Déjà écoutés</option></select></label>
      <label>Tag<select className="form-input" value={f.tag} onChange={(e) => up('tag', e.target.value)}><option value="">—</option>{tags.map((t) => <option key={t} value={t}>#{t}</option>)}</select></label>
      <label>Durée min (min)<input className="form-input" type="number" min="0" step="0.5" value={f.minDur} onChange={(e) => up('minDur', e.target.value)} /></label>
      <label>Durée max (min)<input className="form-input" type="number" min="0" step="0.5" value={f.maxDur} onChange={(e) => up('maxDur', e.target.value)} /></label>
      <button className="chip" onClick={() => setF(F0)}>↺ Réinitialiser</button>
    </div>
  );
};

export default SearchPage;
