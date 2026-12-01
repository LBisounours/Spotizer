import React, { useEffect, useMemo, useState } from 'react';
import { useTwitch } from '../contexts/TwitchContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useTheme } from '../contexts/ThemeContext';
import { useMusic } from '../contexts/MusicContext';
import { copyText } from '../utils';

const download = (name, text, type = 'text/plain') => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const hex = (c) => String(c).replace('#', '');
const STATUS = { off: '⚪ Déconnecté', connecting: '🟡 Connexion…', on: '🟢 Connecté', error: '🔴 Erreur (vérifie le nom / le jeton)' };

const StreamPage = ({ relayStatus, db, playlists, onPlay, onQueue, onPlayNext, toast, pause, onStartPause, onStopPause, onPanic, sessionStart }) => {
  const tw = useTwitch();
  const { settings, updateSetting } = useLibrary();
  const { currentTheme } = useTheme();
  const { listeningHistory } = useMusic();
  const [secs, setSecs] = useState(60);
  const [voteQ, setVoteQ] = useState('');
  const [picked, setPicked] = useState([]);
  const [pMin, setPMin] = useState(5);
  const [pLabel, setPLabel] = useState('☕ Pause');
  const [pPl, setPPl] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id); }, []);

  const left = pause ? Math.max(0, Math.ceil((pause.until - Date.now()) / 1000)) : 0;
  const voteLeft = tw.vote ? Math.max(0, Math.ceil((tw.vote.endsAt - Date.now()) / 1000)) : 0;
  const total = tw.vote ? tw.vote.options.reduce((a, o) => a + o.votes, 0) : 0;
  const results = useMemo(() => (voteQ.trim().length < 2 ? [] : db.filter((t) => `${t.title} ${t.artist}`.toLowerCase().includes(voteQ.toLowerCase())).slice(0, 6)), [voteQ, db]);

  const live = useMemo(() => listeningHistory.filter((h) => h.playedAt >= (sessionStart || 0)).reverse(), [listeningHistory, sessionStart]);
  const fmtT = (ts) => new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const exportTxt = () => download(`musiques-live-${new Date().toISOString().slice(0, 10)}.txt`, live.map((h) => `${fmtT(h.playedAt)} ${h.artist.trim()} - ${h.title}`).join('\n'));
  const exportCsv = () => download(`musiques-live-${new Date().toISOString().slice(0, 10)}.csv`, 'heure,titre,artiste,genre\n' + live.map((h) => [fmtT(h.playedAt), h.title, h.artist.trim(), h.genre].map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');

  const base = `${window.location.origin}${window.location.pathname}`;
  const room = settings.relayRoom;
  const colors = `p=${hex(currentTheme.primary)}&s=${hex(currentTheme.secondary)}&a=${hex(currentTheme.accent)}`;
  const overlayUrl = `${base}?overlay=1&room=${room}&${colors}&style=${settings.overlayStyle}${settings.overlayNext ? '&next=1' : ''}`;
  const pollUrl = `${base}?overlay=poll&room=${room}&${colors}`;
  const relayTxt = relayStatus.startsWith('on') ? `🟢 Liaison active${relayStatus.includes(':') ? ` (${relayStatus.split(':')[1]} overlay connecté${relayStatus.split(':')[1] > 1 ? 's' : ''})` : ''}` : relayStatus === 'error' ? '🔴 Liaison indisponible (nouvel essai…)' : '🟡 Liaison en cours…';

  return (
    <div className="page-container stream-page">
      <h1 className="page-title">📡 Stream</h1>
      <p className="page-subtitle">Commandes du chat, votes, pause, overlay et panique.</p>

      <div className="stream-grid">
        <div className="stream-card">
          <h3>💬 Chat Twitch <small>{STATUS[tw.status]}</small></h3>
          <div className="org-row">
            <input className="form-input" value={settings.twitchChannel} onChange={(e) => updateSetting('twitchChannel', e.target.value)} placeholder="chaîne (ex: le_bisounours_)" />
            {tw.status === 'on' || tw.status === 'connecting' ? <button className="btn btn-secondary" onClick={tw.disconnect}>Couper</button> : <button className="btn btn-primary" onClick={tw.connect}>Connecter</button>}
          </div>
          <p className="muted small">{tw.canSay ? '🔒 Jeton configuré : !song répond dans le chat.' : '⚠️ Pas de jeton : !song ne peut pas répondre.'} Configure la clé dans Réglages → Twitch (elle y reste masquée).</p>
          {tw.error && <p className="small" style={{ color: '#ff7b7b' }}>{tw.error}</p>}
          <p className="muted small">Commandes : <b>!song</b> • <b>!sr titre</b> • <b>!1…!4</b> (votes)</p>
        </div>

        <div className="stream-card">
          <h3>🙋 Propositions du chat ({tw.proposals.length})</h3>
          {tw.proposals.length === 0 && <p className="muted small">Rien pour l'instant. Les !sr apparaissent ici pour validation.</p>}
          {tw.proposals.map((p) => (
            <div key={p.id} className="org-row">
              <img src={p.track.cover} alt="" className="mini-cover" />
              <span className="grow"><b>{p.track.title}</b><br /><small>{p.track.artist} • par {p.user}</small></span>
              <button className="chip" title="Ajouter à la file" onClick={() => { onQueue(p.track); tw.removeProposal(p.id); }}>✅</button>
              <button className="chip" title="Lire ensuite" onClick={() => { onPlayNext(p.track); tw.removeProposal(p.id); }}>⏭️</button>
              <button className="chip" onClick={() => tw.removeProposal(p.id)}>✕</button>
            </div>
          ))}
          {tw.proposals.length > 0 && <button className="chip" onClick={tw.clearProposals}>Tout effacer</button>}
        </div>

        <div className="stream-card">
          <h3>🗳️ Vote du chat</h3>
          {tw.vote ? (
            <>
              <p>Fin dans <b>{voteLeft}s</b> • {total} vote(s)</p>
              {tw.vote.options.map((o, i) => (
                <div key={o.track.id} className="vote-row"><span>!{i + 1} {o.track.title}</span>
                  <div className="ch-bar"><i style={{ width: `${total ? (o.votes / total) * 100 : 0}%` }} /></div><b>{o.votes}</b></div>
              ))}
              <button className="btn btn-secondary" onClick={tw.endVote}>Terminer maintenant</button>
            </>
          ) : (
            <>
              <input className="form-input" value={voteQ} onChange={(e) => setVoteQ(e.target.value)} placeholder="Chercher un titre à proposer (2 à 4)" />
              {results.map((t) => <button key={t.id} className="option-btn" disabled={picked.length >= 4 || picked.some((x) => x.id === t.id)} onClick={() => { setPicked([...picked, t]); setVoteQ(''); }}>+ {t.title} – {t.artist}</button>)}
              <div className="org-chips">{picked.map((t, i) => <button key={t.id} className="chip" onClick={() => setPicked(picked.filter((x) => x.id !== t.id))}>!{i + 1} {t.title} ✕</button>)}</div>
              <div className="org-row"><span>Durée</span><input type="number" min="15" max="600" className="form-input" value={secs} onChange={(e) => setSecs(Number(e.target.value) || 60)} /><span>s</span>
                <button className="btn btn-primary" disabled={picked.length < 2} onClick={() => { tw.startVote(picked, secs); setPicked([]); }}>Lancer</button></div>
              {tw.lastResult && <p>🏆 Dernier gagnant : <b>{tw.lastResult.track.title}</b> ({tw.lastResult.votes})</p>}
            </>
          )}
        </div>

        <div className="stream-card">
          <h3>☕ Minuteur de pause</h3>
          {pause && left > 0 ? (
            <><p className="big-count">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p><button className="btn btn-secondary" onClick={onStopPause}>Annuler la pause</button></>
          ) : (
            <>
              <div className="org-row"><input type="number" min="1" max="120" className="form-input" value={pMin} onChange={(e) => setPMin(Number(e.target.value) || 5)} /><span>min</span><input className="form-input" value={pLabel} onChange={(e) => setPLabel(e.target.value)} /></div>
              <div className="org-row"><span>Playlist d'attente</span>
                <select className="form-input" value={pPl} onChange={(e) => setPPl(e.target.value)}><option value="">Aucune</option>{playlists.filter((p) => p.tracks.length).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
              <button className="btn btn-primary" onClick={() => onStartPause(pMin, pLabel, pPl)}>Lancer la pause</button>
              <p className="muted small">Le compte à rebours s'affiche dans l'overlay.</p>
            </>
          )}
        </div>

        <div className="stream-card">
          <h3>🎬 Overlays OBS <small>{relayTxt}</small></h3>
          <p className="muted small">Joue la musique dans ton navigateur (Opera…) et ajoute ces adresses dans OBS comme <b>Source Navigateur</b> : la liaison fonctionne entre navigateurs différents. Garde l'onglet Spotizer ouvert.</p>
          <div className="org-label">① Titre en cours (680×128 conseillé)</div>
          <div className="org-row"><span>Style</span>
            <select className="form-input" value={settings.overlayStyle} onChange={(e) => updateSetting('overlayStyle', e.target.value)}>
              <option value="classic">Classique</option><option value="compact">Compact</option><option value="minimal">Minimal (titre seul)</option></select></div>
          <label className="org-row"><input type="checkbox" checked={settings.overlayNext} onChange={(e) => updateSetting('overlayNext', e.target.checked)} /> Afficher « Prochain titre »</label>
          <input className="form-input" readOnly value={overlayUrl} onFocus={(e) => e.target.select()} />
          <div className="org-chips"><button className="chip" onClick={async () => { await copyText(overlayUrl); toast('Adresse overlay copiée', '📋'); }}>Copier</button><a className="chip" href={overlayUrl} target="_blank" rel="noopener noreferrer">Aperçu</a></div>
          <div className="org-label">② Sondage / vote (560×400 conseillé)</div>
          <input className="form-input" readOnly value={pollUrl} onFocus={(e) => e.target.select()} />
          <div className="org-chips"><button className="chip" onClick={async () => { await copyText(pollUrl); toast('Adresse sondage copiée', '📋'); }}>Copier</button><a className="chip" href={pollUrl} target="_blank" rel="noopener noreferrer">Aperçu</a></div>
          <p className="muted small">⚠️ Ces adresses contiennent ton identifiant privé de liaison : ne les montre pas à l'écran. Le jeton Twitch n'y figure jamais. Un Dock OBS n'envoie pas le son au stream : le son reste dans Opera (ou capture-le avec « Capture audio d'application »).</p>
        </div>

        <div className="stream-card">
          <h3>📜 Musiques du live ({live.length})</h3>
          <div className="stream-live">{live.slice(0, 8).map((h) => <div key={h.playId || h.playedAt} className="small">{fmtT(h.playedAt)} — {h.title} <span className="muted">{h.artist.trim()}</span></div>)}</div>
          <div className="org-chips"><button className="chip" disabled={!live.length} onClick={exportTxt}>📝 TXT</button><button className="chip" disabled={!live.length} onClick={exportCsv}>📊 CSV</button>
            <button className="chip" disabled={!live.length} onClick={async () => { await copyText(live.map((h) => `${fmtT(h.playedAt)} ${h.artist.trim()} - ${h.title}`).join('\n')); toast('Liste copiée', '📋'); }}>📋 Copier</button></div>
          <p className="muted small">Depuis l'ouverture de cette session de stream.</p>
        </div>
      </div>

      <button className="panic-btn" onClick={onPanic}>🚨 PANIQUE — couper tout (fondu 2 s)</button>
    </div>
  );
};
export default StreamPage;
