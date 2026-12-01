import React from 'react';
import PlaylistCover from './PlaylistCover';
import { useOrganize } from '../contexts/OrganizeContext';
import { describeRules } from '../utils_smart';

// Liste des playlists de la barre latérale : épinglées, dossiers, autres, intelligentes
const PlaylistSidebar = ({ playlists, selectedId, dropPl, setDropPl, onOpen, onDropTrack, onOptions, onOpenSmart, onEditSmart, onNewSmart, onNewFolder, smartLists, gradient }) => {
  const org = useOrganize();
  const pinned = playlists.filter((p) => org.pinned.includes(p.id));
  const inFolder = (fid) => playlists.filter((p) => org.folderOf[p.id] === fid && !org.pinned.includes(p.id));
  const loose = playlists.filter((p) => !org.pinned.includes(p.id) && !org.folders.some((f) => f.id === org.folderOf[p.id]));

  const row = (pl) => (
    <div key={pl.id} className="playlist-item-container">
      <button
        className={`playlist-item ${selectedId === pl.id ? 'active' : ''}${dropPl === pl.id ? ' drop-target' : ''}`}
        onDragOver={(e) => { if (e.dataTransfer.types.includes('text/spotizer-track')) { e.preventDefault(); setDropPl(pl.id); } }}
        onDragLeave={() => setDropPl((c) => (c === pl.id ? null : c))}
        onDrop={(e) => { e.preventDefault(); setDropPl(null); onDropTrack(pl, e.dataTransfer.getData('text/spotizer-track')); }}
        onClick={() => onOpen(pl)}
        title="Ouvrir la playlist"
        style={selectedId === pl.id ? { background: gradient } : {}}
      >
        <PlaylistCover playlist={pl} className="playlist-cover" alt={`Cover de ${pl.name}`} />
        <div className="playlist-name">{org.pinned.includes(pl.id) ? '📌 ' : ''}{pl.name}</div>
        <div className="playlist-tracks">{pl.tracks.length} titres</div>
      </button>
      <button className="playlist-options-btn" onClick={() => onOptions(pl)} title="Options de la playlist">⋮</button>
    </div>
  );

  return (
    <>
      {pinned.length > 0 && <div className="pl-group-title">📌 Épinglées</div>}
      {pinned.map(row)}
      {org.folders.map((f) => (
        <div key={f.id} className="pl-folder">
          <button className="pl-folder-head" onClick={() => org.toggleFolder(f.id)}>
            <span>{f.open ? '📂' : '📁'} {f.name}</span>
            <span className="pl-folder-count">{inFolder(f.id).length}</span>
          </button>
          {f.open && inFolder(f.id).map(row)}
        </div>
      ))}
      {loose.map(row)}
      <div className="pl-group-title pl-group-row">
        <span>✨ Intelligentes</span>
        <span>
          <button className="mini-link" onClick={onNewFolder} title="Nouveau dossier">📁+</button>
          <button className="mini-link" onClick={onNewSmart} title="Nouvelle playlist intelligente">➕</button>
        </span>
      </div>
      {smartLists.map(({ sp, tracks, pl }) => (
        <div key={sp.id} className="playlist-item-container">
          <button className={`playlist-item ${selectedId === pl.id ? 'active' : ''}`} onClick={() => onOpenSmart(pl)}
            style={selectedId === pl.id ? { background: gradient } : {}} title={describeRules(sp.rules)}>
            <div className="playlist-cover smart-emoji">{sp.emoji || '✨'}</div>
            <div className="playlist-name">{sp.name}</div>
            <div className="playlist-tracks">{tracks.length} titres • auto</div>
          </button>
          <button className="playlist-options-btn" onClick={() => onEditSmart(sp)} title="Modifier les règles">⋮</button>
        </div>
      ))}
    </>
  );
};

export default PlaylistSidebar;
