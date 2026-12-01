import React from 'react';
import { useOrganize } from '../contexts/OrganizeContext';

const DEFAULT_COVER = 'Musique/Images/favorite.png';

// Pochette de playlist : mosaïque automatique de 4 pochettes (si la playlist n'a pas de pochette perso)
const PlaylistCover = ({ playlist, className = '', alt }) => {
  const org = useOrganize();
  const opt = org?.plOpts?.[playlist.id]?.mosaic; // true / false / undefined = auto
  const covers = [...new Set(playlist.tracks.map((t) => t.cover))].slice(0, 4);
  const isDefaultCover = !playlist.cover || playlist.cover === DEFAULT_COVER || playlist.cover === playlist.tracks[0]?.cover;
  const mosaic = opt === undefined ? (isDefaultCover && covers.length >= 4) : (opt && covers.length >= 2);
  if (!mosaic) {
    return (
      <img src={playlist.cover} alt={alt || playlist.name} className={className} loading="lazy" decoding="async"
        onError={(e) => { e.target.onerror = null; e.target.src = 'Musique/Images/Bisounours.png'; }} />
    );
  }
  const cells = [0, 1, 2, 3].map((i) => covers[i % covers.length]);
  return (
    <div className={`pl-mosaic ${className}`} role="img" aria-label={alt || playlist.name}>
      {cells.map((c, i) => <img key={i} src={c} alt="" loading="lazy" decoding="async" />)}
    </div>
  );
};

export default PlaylistCover;
