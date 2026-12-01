import React from 'react';
import { useSelection } from '../contexts/SelectionContext';
import { useOrganize } from '../contexts/OrganizeContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useOffline } from '../contexts/OfflineContext';

// Barre d'actions groupées pour la sélection multiple
const SelectionBar = ({ playlists, onAddToPlaylist, onQueue, onPlay, onCreate, selectedPlaylist, onRemoveFromPlaylist, toast }) => {
  const sel = useSelection();
  const org = useOrganize();
  const lib = useLibrary();
  const off = useOffline();
  if (!sel?.selecting) return null;
  const list = sel.list;
  const n = list.length;
  return (
    <div className="selection-bar" role="toolbar">
      <strong>{n} sélectionné{n > 1 ? 's' : ''}</strong>
      <button disabled={!n} onClick={() => { onPlay(list); sel.clear(); }}>▶️ Lire</button>
      <button disabled={!n} onClick={() => { list.forEach(onQueue); sel.clear(); }}>📋 File</button>
      <button disabled={!n} onClick={() => { list.forEach((t) => { if (!lib.isLiked(t.id)) lib.toggleLike(t.id); }); toast(`${n} titre(s) likés`, '💜'); sel.clear(); }}>💜 Liker</button>
      {off.supported && <button disabled={!n} onClick={() => { off.downloadMany(list); sel.clear(); }}>⬇️</button>}
      <select disabled={!n} value="" onChange={(e) => { const v = e.target.value; if (!v) return; if (v === '__new') onCreate(list); else onAddToPlaylist(v, list); sel.clear(); }}>
        <option value="">➕ Playlist…</option>
        {playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        <option value="__new">✨ Nouvelle playlist</option>
      </select>
      {selectedPlaylist && !selectedPlaylist.isSmart && <button disabled={!n} onClick={() => { onRemoveFromPlaylist(selectedPlaylist, list); sel.clear(); }}>➖ Retirer</button>}
      <button disabled={!n} onClick={() => { org.setDmca(list.map((t) => t.id), true); toast(`${n} marqué(s) 🚫`, '🚫'); sel.clear(); }}>🚫</button>
      <button onClick={sel.clear}>✕</button>
    </div>
  );
};
export default SelectionBar;
