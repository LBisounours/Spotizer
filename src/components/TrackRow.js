import React from 'react';
import { HeartButton, EqBars } from './Common';
import DownloadButton from './DownloadButton';
import { primaryArtist } from '../utils';
import { useMusic } from '../contexts/MusicContext';
import { useOffline } from '../contexts/OfflineContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useOrganize } from '../contexts/OrganizeContext';
import { useSelection } from '../contexts/SelectionContext';
import { startPreview, stopPreview } from '../preview';

// Ligne de titre réutilisable (collections, recherche...)
const TrackRow = React.memo(({
  track, index, isCurrent, isPlaying, currentTheme,
  onPlay, onAddToPlaylist, onAddToQueue, onContextMenu, onOpenArtist, onOpenGenre
}) => {
  const { playStats } = useMusic();
  const plays = playStats[track.id] || 0;
  const off = useOffline();
  const { settings, toggleLike, isLiked } = useLibrary();
  const org = useOrganize();
  const sel = useSelection();
  const flagged = org.isDmca(track.id);
  const unavailable = (off && !off.canPlay(track)) || (settings.dmcaSafe && flagged);
  const hasNote = !!org.meta[track.id];
  const touch = React.useRef(null);
  const onTouchStart = (e) => { if (!settings.swipeGestures) return; const t = e.touches[0]; touch.current = { x: t.clientX, y: t.clientY, dx: 0 }; };
  const onTouchMove = (e) => {
    const c = touch.current; if (!c) return;
    const t = e.touches[0]; const dx = t.clientX - c.x; const dy = t.clientY - c.y;
    if (Math.abs(dy) > Math.abs(dx)) { touch.current = null; e.currentTarget.style.transform = ''; return; }
    c.dx = dx; e.currentTarget.style.transform = `translateX(${Math.max(-90, Math.min(90, dx))}px)`;
  };
  const onTouchEnd = (e) => {
    const c = touch.current; touch.current = null; e.currentTarget.style.transform = '';
    if (!c) return;
    if (c.dx > 80) { toggleLike(track.id); try { navigator.vibrate?.(15); } catch (er) {} }
    else if (c.dx < -80 && onAddToQueue) { onAddToQueue(track); try { navigator.vibrate?.(15); } catch (er) {} }
  };
  const hover = settings.hoverPreview ? { onMouseEnter: () => startPreview(track, off?.isDownloaded?.(track.id)), onMouseLeave: stopPreview } : {};
  return (
  <div
    {...hover}
    onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd}
    className={`track-item ${isCurrent ? 'is-current' : ''}${unavailable ? ' unavailable' : ''}${sel?.selected.has(track.id) ? ' selected' : ''}`}
    draggable
    onDragStart={(e) => { e.dataTransfer.setData('text/spotizer-track', String(track.id)); e.dataTransfer.effectAllowed = 'copy'; }}
    onClick={() => (sel?.selecting ? sel.toggle(track) : onPlay(track))}
    onContextMenu={onContextMenu ? (e) => { e.preventDefault(); onContextMenu(e, track); } : undefined}
    style={{ cursor: 'pointer', background: currentTheme.gradient }}
    title="Cliquer pour jouer • clic droit pour plus d'options"
  >
    {sel?.selecting && <input type="checkbox" className="sel-check" checked={sel.selected.has(track.id)} onChange={() => sel.toggle(track)} onClick={(e) => e.stopPropagation()} aria-label="Sélectionner" />}
    <div className="track-number">
      {isCurrent && isPlaying ? <EqBars /> : index + 1}
    </div>
    <button
      className="track-play-btn"
      onClick={(e) => { e.stopPropagation(); onPlay(track); }}
      aria-label={isCurrent && isPlaying ? 'Pause' : 'Lecture'}
    >
      {isCurrent && isPlaying ? '⏸️' : '▶️'}
    </button>
    <img src={track.cover} alt={track.title} className="track-cover" loading="lazy" decoding="async" />
    <div className="track-info">
      <div className="track-title">{flagged && <span title="Marqué DMCA">🚫 </span>}{hasNote && <span title="Note / tags">📝 </span>}{track.title}</div>
      <div className="track-artist">
        {onOpenArtist ? (
          <span
            className="link-artist"
            onClick={(e) => { e.stopPropagation(); onOpenArtist(primaryArtist(track.artist)); }}
          >
            {track.artist}
          </span>
        ) : track.artist}
        {track.album ? ` • ${track.album}` : ''}
      </div>
    </div>
    {(settings.hideCols || []).includes('genre') ? null : onOpenGenre ? (
      <div
        className="track-genre link-artist"
        onClick={(e) => { e.stopPropagation(); onOpenGenre(track.genre); }}
      >
        {track.genre}
      </div>
    ) : (
      <div className="track-genre">{track.genre}</div>
    )}
    <HeartButton track={track} />
    <DownloadButton track={track} />
    <button
      className="add-to-playlist-btn-small"
      onClick={(e) => { e.stopPropagation(); onAddToPlaylist(track); }}
      title="Ajouter à une playlist"
      aria-label="Ajouter à une playlist"
    >
      ➕
    </button>
    <button
      className="add-to-queue-btn-small"
      onClick={(e) => { e.stopPropagation(); onAddToQueue(track); }}
      title="Ajouter à la file d'attente"
      aria-label="Ajouter à la file d'attente"
    >
      📋
    </button>
    {onContextMenu && (
      <button
        className="add-to-queue-btn-small more-btn"
        onClick={(e) => { e.stopPropagation(); onContextMenu(e, track); }}
        title="Plus d'options"
        aria-label="Plus d'options"
      >
        ⋯
      </button>
    )}
    {plays > 0 && !(settings.hideCols || []).includes('plays') && <span className="play-badge" title={`${plays} écoute${plays > 1 ? 's' : ''}`}>▶ {plays}</span>}
    {!(settings.hideCols || []).includes('duration') && <div className="track-duration">{track.duration}</div>}
  </div>
  );
});

export default TrackRow;
