import React, { useMemo, useRef, useState } from 'react';
import { useOrganize } from '../contexts/OrganizeContext';
import { useTheme } from '../contexts/ThemeContext';
import { SMART_DEFAULT, STATUS_LABELS } from '../utils_smart';

const Shell = ({ title, onClose, children, wide }) => {
  const { isDarkMode } = useTheme();
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className={`modal org-modal ${wide ? 'wide' : ''} ${isDarkMode ? 'dark' : 'light'}`} onClick={(e) => e.stopPropagation()}>
        <h2 className="modal-title">{title}</h2>
        {children}
        <div className="modal-buttons"><button onClick={onClose} className="btn btn-secondary">Fermer</button></div>
      </div>
    </div>
  );
};

const download = (name, text, type = 'application/json') => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const duplicatesOf = (tracks) => {
  const seen = new Map(); const dups = [];
  tracks.forEach((t, i) => {
    const k = `${(t.title || '').trim().toLowerCase()}|${(t.artist || '').trim().toLowerCase()}`;
    if (seen.has(t.id) || seen.has(k)) dups.push(i); else { seen.set(t.id, 1); seen.set(k, 1); }
  });
  return dups;
};

// ---------- Options d'une playlist
export const PlaylistOrganizeModal = ({ playlist, onClose, onEdit, onDelete, onExport, onUpdate, toast, selectedPreset }) => {
  const org = useOrganize();
  const o = org.plOpts[playlist.id] || {};
  const dups = duplicatesOf(playlist.tracks);
  const [newFolder, setNewFolder] = useState('');
  const preset = (kind) => {
    if (kind === 'soiree') org.setPlOpt(playlist.id, { fixedOrder: true, mode: 'soiree' });
    if (kind === 'stream') org.setPlOpt(playlist.id, { fixedOrder: true, mode: 'stream' });
    toast(kind === 'soiree' ? 'Mode Soirée : ordre fixe' : 'Mode Stream : ordre fixe + intro/outro', '🎛️');
  };
  const removeDups = () => {
    const keep = playlist.tracks.filter((_, i) => !dups.includes(i));
    const before = playlist;
    onUpdate({ ...playlist, tracks: keep });
    toast(`${dups.length} doublon(s) retiré(s)`, '🧹', { action: { label: 'Annuler', onClick: () => onUpdate(before) } });
  };
  const trackOptions = (val, key) => (
    <select className="form-input" value={val || ''} onChange={(e) => org.setPlOpt(playlist.id, { [key]: e.target.value ? Number(e.target.value) : null })}>
      <option value="">— aucun —</option>
      {selectedPreset.map((t) => <option key={t.id} value={t.id}>{t.title} – {t.artist}</option>)}
    </select>
  );
  return (
    <Shell title={`⚙️ ${playlist.name}`} onClose={onClose}>
      <div className="org-section">
        <label className="org-row"><input type="checkbox" checked={org.pinned.includes(playlist.id)} onChange={() => org.togglePin(playlist.id)} /> 📌 Épingler en haut</label>
        <div className="org-row">
          <span>📁 Dossier</span>
          <select className="form-input" value={org.folderOf[playlist.id] || ''} onChange={(e) => org.setFolder(playlist.id, e.target.value || null)}>
            <option value="">Aucun</option>
            {org.folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
          </select>
        </div>
        <div className="org-row">
          <input className="form-input" placeholder="Nouveau dossier…" value={newFolder} onChange={(e) => setNewFolder(e.target.value)} />
          <button className="btn btn-secondary" disabled={!newFolder.trim()} onClick={() => { org.setFolder(playlist.id, org.createFolder(newFolder)); setNewFolder(''); }}>Créer</button>
        </div>
        <div className="org-row">
          <span>🖼️ Pochette</span>
          <select className="form-input" value={o.mosaic === undefined ? 'auto' : o.mosaic ? 'on' : 'off'} onChange={(e) => org.setPlOpt(playlist.id, { mosaic: e.target.value === 'auto' ? undefined : e.target.value === 'on' })}>
            <option value="auto">Mosaïque auto</option><option value="on">Toujours mosaïque</option><option value="off">Pochette simple</option>
          </select>
        </div>
      </div>
      <div className="org-section">
        <div className="org-label">Lecture</div>
        <label className="org-row"><input type="checkbox" checked={!!o.fixedOrder} onChange={(e) => org.setPlOpt(playlist.id, { fixedOrder: e.target.checked })} /> 🔒 Ordre fixe (jamais mélangé)</label>
        <div className="org-row"><span>🎬 Intro</span>{trackOptions(o.intro, 'intro')}</div>
        <div className="org-row"><span>🏁 Outro</span>{trackOptions(o.outro, 'outro')}</div>
        <div className="org-chips">
          <button className="chip" onClick={() => preset('soiree')}>🌙 Mode Soirée</button>
          <button className="chip" onClick={() => preset('stream')}>📡 Mode Stream</button>
        </div>
      </div>
      <div className="org-section">
        {dups.length > 0
          ? <button className="option-btn" onClick={removeDups}>🧹 Retirer {dups.length} doublon(s)</button>
          : <div className="org-hint">✅ Aucun doublon</div>}
        <button className="option-btn edit-btn" onClick={() => { onClose(); onEdit(playlist); }}>✏️ Éditer nom / pochette</button>
        <button className="option-btn export-btn" onClick={() => onExport(playlist)}>📤 Exporter (fichier)</button>
        {!playlist.isDefault && <button className="option-btn delete-btn" onClick={() => onDelete(playlist.id)}>🗑️ Mettre à la corbeille (30 j)</button>}
      </div>
    </Shell>
  );
};

// ---------- Règles d'une playlist intelligente
export const SmartEditor = ({ smart, genres, tags, onSave, onDelete, onClose }) => {
  const [name, setName] = useState(smart?.name || '');
  const [emoji, setEmoji] = useState(smart?.emoji || '✨');
  const [r, setR] = useState({ ...SMART_DEFAULT, ...(smart?.rules || {}) });
  const up = (k, v) => setR((x) => ({ ...x, [k]: v }));
  const toggleGenre = (g) => up('genres', r.genres.includes(g) ? r.genres.filter((x) => x !== g) : [...r.genres, g]);
  return (
    <Shell title={smart ? 'Modifier la playlist intelligente' : '✨ Nouvelle playlist intelligente'} onClose={onClose} wide>
      <div className="org-row"><input className="form-input emoji-in" value={emoji} maxLength={2} onChange={(e) => setEmoji(e.target.value)} />
        <input className="form-input" placeholder="Nom *" value={name} onChange={(e) => setName(e.target.value)} /></div>
      <div className="org-label">Genres</div>
      <div className="org-chips">{genres.map((g) => <button key={g} className={`chip ${r.genres.includes(g) ? 'active' : ''}`} onClick={() => toggleGenre(g)}>{g}</button>)}</div>
      <div className="org-grid">
        <label>Artiste<input className="form-input" value={r.artist} onChange={(e) => up('artist', e.target.value)} /></label>
        <label>Mot-clé<input className="form-input" value={r.text} onChange={(e) => up('text', e.target.value)} /></label>
        <label>Tag<select className="form-input" value={r.tag} onChange={(e) => up('tag', e.target.value)}><option value="">—</option>{tags.map((t) => <option key={t} value={t}>#{t}</option>)}</select></label>
        <label>Statut<select className="form-input" value={r.status} onChange={(e) => up('status', e.target.value)}>{Object.entries(STATUS_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
        <label>Écoutes min.<input className="form-input" type="number" min="0" value={r.minPlays} onChange={(e) => up('minPlays', e.target.value)} /></label>
        <label>Durée min (min)<input className="form-input" type="number" min="0" step="0.5" value={r.minDur} onChange={(e) => up('minDur', e.target.value)} /></label>
        <label>Durée max (min)<input className="form-input" type="number" min="0" step="0.5" value={r.maxDur} onChange={(e) => up('maxDur', e.target.value)} /></label>
      </div>
      <div className="org-row">
        <button className="btn btn-primary" disabled={!name.trim()} onClick={() => { onSave({ id: smart?.id, name: name.trim(), emoji: emoji || '✨', rules: r }); onClose(); }}>Enregistrer</button>
        {smart && <button className="btn btn-secondary" onClick={() => { onDelete(smart.id); onClose(); }}>🗑️ Supprimer</button>}
      </div>
    </Shell>
  );
};

// ---------- Notes & tags
export const NotesModal = ({ track, onClose }) => {
  const org = useOrganize();
  const m = org.meta[track.id] || { note: '', tags: [] };
  const [note, setNote] = useState(m.note);
  const [tags, setTags] = useState((m.tags || []).join(', '));
  const save = () => { org.setMeta(track.id, { note, tags: tags.split(/[,#\s]+/) }); onClose(); };
  return (
    <Shell title={`📝 ${track.title}`} onClose={onClose}>
      <label className="org-label">Note (privée, utilisée pour « l'histoire du titre »)</label>
      <textarea className="form-textarea" rows="4" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Souvenir, anecdote, contexte…" />
      <label className="org-label">Tags (séparés par des virgules)</label>
      <input className="form-input" value={tags} onChange={(e) => setTags(e.target.value)} placeholder="stream, chill, intro" list="org-tags" />
      <datalist id="org-tags">{org.allTags.map((t) => <option key={t} value={t} />)}</datalist>
      <div className="org-row"><button className="btn btn-primary" onClick={save}>Enregistrer</button></div>
    </Shell>
  );
};

// ---------- Corbeille
export const TrashModal = ({ onRestore, onClose }) => {
  const org = useOrganize();
  const left = (at) => Math.max(0, 30 - Math.floor((Date.now() - at) / 86400000));
  return (
    <Shell title="🗑️ Corbeille" onClose={onClose}>
      {org.trash.length === 0 ? <p className="org-hint">Vide. Les playlists supprimées restent 30 jours ici.</p> : (
        <div className="org-list">
          {org.trash.map((t) => (
            <div key={t.pl.id} className="org-row">
              <span className="grow">{t.pl.name} <small>({t.pl.tracks.length} titres • {left(t.at)} j)</small></span>
              <button className="chip" onClick={() => { onRestore(t.pl, t.index); org.untrash(t.pl.id); }}>Restaurer</button>
              <button className="chip" onClick={() => org.untrash(t.pl.id)}>Supprimer</button>
            </div>
          ))}
          <button className="option-btn delete-btn" onClick={org.emptyTrash}>Vider la corbeille</button>
        </div>
      )}
    </Shell>
  );
};

// ---------- Import / export (fichier ou code à partager)
export const encodeCode = (pl) => 'SPZ1:' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: pl.name, d: pl.description || '', t: pl.tracks.map((t) => t.id) }))));
export const decodeCode = (code) => {
  const raw = code.trim().replace(/^SPZ1:/, '');
  const o = JSON.parse(decodeURIComponent(escape(atob(raw))));
  return { name: o.n, description: o.d, ids: o.t };
};

export const ImportExportModal = ({ playlists, db, onImportPlaylist, onClose, toast }) => {
  const [code, setCode] = useState('');
  const [pick, setPick] = useState(playlists[0]?.id || '');
  const file = useRef(null);
  const pl = playlists.find((p) => p.id === pick);
  const generated = useMemo(() => (pl ? encodeCode(pl) : ''), [pl]);
  const doImportCode = () => {
    try {
      const { name, description, ids } = decodeCode(code);
      const tracks = ids.map((id) => db.find((t) => t.id === id)).filter(Boolean);
      onImportPlaylist({ name, description, tracks, cover: tracks[0]?.cover });
      setCode(''); onClose();
    } catch (e) { toast('Code invalide', '⚠️'); }
  };
  const onFile = (e) => {
    const f = e.target.files[0]; if (!f) return;
    const rd = new FileReader();
    rd.onload = (ev) => {
      try {
        const j = JSON.parse(ev.target.result);
        const list = Array.isArray(j.playlists) ? j.playlists : [j];
        list.forEach((p) => {
          const tracks = (p.tracks || []).map((t) => db.find((x) => x.id === (t.id ?? t))).filter(Boolean);
          onImportPlaylist({ name: p.name || 'Import', description: p.description, tracks, cover: p.cover || tracks[0]?.cover });
        });
        onClose();
      } catch (err) { toast('Fichier invalide', '⚠️'); }
    };
    rd.readAsText(f);
  };
  return (
    <Shell title="📦 Import / Export" onClose={onClose}>
      <div className="org-section">
        <div className="org-label">Exporter une playlist</div>
        <select className="form-input" value={pick} onChange={(e) => setPick(e.target.value)}>{playlists.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select>
        {pl && (
          <div className="org-chips">
            <button className="chip" onClick={() => download(`${pl.name.replace(/[^a-z0-9]/gi, '_')}.spotizer.json`, JSON.stringify({ name: pl.name, description: pl.description, cover: pl.cover, tracks: pl.tracks.map((t) => ({ id: t.id, title: t.title, artist: t.artist })) }, null, 2))}>📄 Fichier</button>
            <button className="chip" onClick={() => { navigator.clipboard?.writeText(generated); toast('Code copié', '📋'); }}>🔗 Copier le code</button>
            <button className="chip" onClick={() => download(`${pl.name}.m3u`, '#EXTM3U\n' + pl.tracks.map((t) => `#EXTINF:-1,${t.artist} - ${t.title}\n${t.audioUrl}`).join('\n'), 'audio/x-mpegurl')}>🎶 M3U</button>
            <button className="chip" onClick={() => download(`${pl.name}.txt`, pl.tracks.map((t, i) => `${i + 1}. ${t.artist} - ${t.title}`).join('\n'), 'text/plain')}>📝 Texte</button>
          </div>
        )}
      </div>
      <div className="org-section">
        <div className="org-label">Importer</div>
        <input ref={file} type="file" accept=".json" hidden onChange={onFile} />
        <button className="option-btn" onClick={() => file.current.click()}>📥 Depuis un fichier (.json)</button>
        <textarea className="form-textarea" rows="2" value={code} onChange={(e) => setCode(e.target.value)} placeholder="Coller un code SPZ1:…" />
        <button className="btn btn-primary" disabled={!code.trim()} onClick={doImportCode}>Importer le code</button>
      </div>
    </Shell>
  );
};

// ---------- Gestion des dossiers
export const FolderManager = ({ onClose }) => {
  const org = useOrganize();
  const [name, setName] = useState('');
  return (
    <Shell title="📁 Dossiers" onClose={onClose}>
      {org.folders.map((f) => (
        <div key={f.id} className="org-row">
          <input className="form-input" defaultValue={f.name} onBlur={(e) => e.target.value.trim() && org.renameFolder(f.id, e.target.value.trim())} />
          <button className="chip" onClick={() => org.deleteFolder(f.id)}>🗑️</button>
        </div>
      ))}
      <div className="org-row">
        <input className="form-input" placeholder="Nouveau dossier…" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) { org.createFolder(name); setName(''); } }} />
        <button className="btn btn-primary" disabled={!name.trim()} onClick={() => { org.createFolder(name); setName(''); }}>Ajouter</button>
      </div>
    </Shell>
  );
};
