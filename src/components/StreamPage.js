import React, { useEffect, useMemo, useState } from 'react';
import { useTwitch } from '../contexts/TwitchContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useTheme } from '../contexts/ThemeContext';
import { useMusic } from '../contexts/MusicContext';
import { copyText } from '../utils';
import { loadJSON, saveJSON } from '../utils_storage';

const MAX_OPTIONS = 9;
const download = (name, text, type = 'text/plain') => {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a'); a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
const hex = (c) => String(c).replace('#', '');
const STATUS = { off: ['⚪', 'Chat déconnecté'], connecting: ['🟡', 'Connexion…'], on: ['🟢', 'Chat connecté'], error: ['🔴', 'Chat : erreur'] };

const Card = ({ icon, title, badge, children, wide }) => (
  <section className={`sc ${wide ? 'sc-wide' : ''}`}>
    <header className="sc-head"><span className="sc-ico">{icon}</span><h3>{title}</h3>{badge && <span className="sc-badge">{badge}</span>}</header>
    <div className="sc-body">{children}</div>
  </section>
);

const UrlBox = ({ label, url, size, toast }) => (
  <div className="url-box">
    <div className="url-label"><b>{label}</b>{size && <small>{size}</small>}</div>
    <input className="form-input" readOnly value={url} onFocus={(e) => e.target.select()} />
    <div className="org-chips">
      <button className="chip" onClick={async () => { await copyText(url); toast('Adresse copiée', '📋'); }}>📋 Copier</button>
      <a className="chip" href={url} target="_blank" rel="noopener noreferrer">👁️ Aperçu</a>
    </div>
  </div>
);

const StreamPage = ({ relayStatus, db, playlists, onPlay, onQueue, onPlayNext, toast, pause, onStartPause, onStopPause, onPanic, sessionStart }) => {
  const tw = useTwitch();
  const { settings, updateSetting } = useLibrary();
  const { currentTheme } = useTheme();
  const { listeningHistory } = useMusic();
  const [secs, setSecs] = useState(60);
  const [voteQ, setVoteQ] = useState('');
  const [picked, setPicked] = useState([]);
  const [last, setLast] = useState(() => loadJSON('spotizer-last-vote', null));
  const [pMin, setPMin] = useState(5);
  const [pLabel, setPLabel] = useState('☕ Pause');
  const [pPl, setPPl] = useState('');
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(id); }, []);

  const left = pause ? Math.max(0, Math.ceil((pause.until - Date.now()) / 1000)) : 0;
  const voteLeft = tw.vote ? Math.max(0, Math.ceil((tw.vote.endsAt - Date.now()) / 1000)) : 0;
  const total = tw.vote ? tw.vote.options.reduce((a, o) => a + o.votes, 0) : 0;
  const results = useMemo(() => (voteQ.trim().length < 2 ? [] : db.filter((t) => !picked.some((x) => x.id === t.id) && `${t.title} ${t.artist}`.toLowerCase().includes(voteQ.toLowerCase())).slice(0, 6)), [voteQ, db, picked]);
  const lastTracks = useMemo(() => (last ? last.ids.map((id) => db.find((t) => t.id === id)).filter(Boolean) : []), [last, db]);

  const launch = (tracks, s) => {
    if (tracks.length < 2) return;
    saveJSON('spotizer-last-vote', { ids: tracks.map((t) => t.id), secs: s });
    setLast({ ids: tracks.map((t) => t.id), secs: s });
    tw.startVote(tracks, s);
  };
  const move = (i, d) => setPicked((p) => { const n = [...p]; const j = i + d; if (j < 0 || j >= n.length) return p; [n[i], n[j]] = [n[j], n[i]]; return n; });

  const live = useMemo(() => listeningHistory.filter((h) => h.playedAt >= (sessionStart || 0)).reverse(), [listeningHistory, sessionStart]);
  const fmtT = (ts) => new Date(ts).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const exportTxt = () => download(`musiques-live-${new Date().toISOString().slice(0, 10)}.txt`, live.map((h) => `${fmtT(h.playedAt)} ${h.artist.trim()} - ${h.title}`).join('\n'));
  const exportCsv = () => download(`musiques-live-${new Date().toISOString().slice(0, 10)}.csv`, 'heure,titre,artiste,genre\n' + live.map((h) => [fmtT(h.playedAt), h.title, h.artist.trim(), h.genre].map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n'), 'text/csv');

  const base = `${window.location.origin}${window.location.pathname}`;
  const room = settings.relayRoom;
  const colors = `p=${hex(currentTheme.primary)}&s=${hex(currentTheme.secondary)}&a=${hex(currentTheme.accent)}`;
  const overlayUrl = `${base}?overlay=1&room=${room}&${colors}&style=${settings.overlayStyle}${settings.overlayNext ? '&next=1' : ''}`;
  const pollUrl = `${base}?overlay=poll&room=${room}&${colors}`;
  const pauseUrl = `${base}?overlay=pause&room=${room}&${colors}`;
  const relayOn = relayStatus.startsWith('on');
  const nOv = relayStatus.includes(':') ? Number(relayStatus.split(':')[1]) : 0;
  const [ci, ct] = STATUS[tw.status];

  return (
    <div className="page-container stream-page">
      <div className="stream-top">
        <div>
          <h1 className="page-title">📡 Stream</h1>
          <p className="page-subtitle">Chat, votes, pause et overlays OBS au même endroit.</p>
        </div>
        <button className="panic-btn" onClick={onPanic}>🚨 PANIQUE<small>fondu 2 s + coupe tout</small></button>
      </div>

      <div className="status-pills">
        <span className={`pill ${tw.status === 'on' ? 'ok' : tw.status === 'error' ? 'bad' : ''}`}>{ci} {ct}</span>
        <span className={`pill ${tw.canSay ? 'ok' : ''}`}>{tw.canSay ? '🔒 Réponses dans le chat activées' : '👀 Lecture seule (pas de jeton)'}</span>
        <span className={`pill ${relayOn ? 'ok' : relayStatus === 'error' ? 'bad' : ''}`}>{relayOn ? `🔗 Liaison OBS active${nOv ? ` • ${nOv} overlay${nOv > 1 ? 's' : ''}` : ''}` : '🔗 Liaison OBS…'}</span>
        {pause && left > 0 && <span className="pill warn">☕ Pause {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</span>}
        {tw.vote && <span className="pill warn">🗳️ Vote en cours • {voteLeft}s</span>}
      </div>

      <div className="stream-grid">
        <Card icon="💬" title="Chat Twitch" badge={tw.status === 'on' ? 'LIVE' : null}>
          <div className="org-row">
            <input className="form-input" value={settings.twitchChannel} onChange={(e) => updateSetting('twitchChannel', e.target.value)} placeholder="chaîne (ex: le_bisounours_)" />
            {tw.status === 'on' || tw.status === 'connecting' ? <button className="btn btn-secondary" onClick={tw.disconnect}>Couper</button> : <button className="btn btn-primary" onClick={tw.connect}>Connecter</button>}
          </div>
          {tw.error && <p className="small bad-txt">{tw.error}</p>}
          <p className="muted small">Jeton et compte : <b>Réglages → Twitch</b> (la clé y reste masquée).</p>
          <div className="cmd-list">
            <code>!song</code><span>titre en cours</span>
            <code>!sr titre</code><span>proposer (fautes tolérées)</span>
            <code>!1 … !9</code><span>voter</span>
          </div>
        </Card>

        <Card icon="🙋" title="Propositions du chat" badge={tw.proposals.length || null}>
          {tw.proposals.length === 0 && <p className="muted small">Rien pour l'instant. Les <b>!sr</b> apparaissent ici pour validation.</p>}
          {tw.proposals.map((p) => (
            <div key={p.id} className="prop-row">
              <img src={p.track.cover} alt="" className="mini-cover" />
              <span className="grow"><b>{p.track.title}</b><small>{p.track.artist.trim()} • {p.user}{p.query && p.query.toLowerCase() !== p.track.title.toLowerCase() ? ` • « ${p.query} »` : ''}</small></span>
              <button className="chip" title="Ajouter à la file" onClick={() => { onQueue(p.track); tw.removeProposal(p.id); }}>✅</button>
              <button className="chip" title="Lire ensuite" onClick={() => { onPlayNext(p.track); tw.removeProposal(p.id); }}>⏭️</button>
              <button className="chip" title="Ignorer" onClick={() => tw.removeProposal(p.id)}>✕</button>
            </div>
          ))}
          {tw.proposals.length > 0 && <button className="chip" onClick={tw.clearProposals}>Tout effacer</button>}
        </Card>

        <Card icon="🗳️" title="Vote du chat" badge={tw.vote ? `${voteLeft}s` : null} wide>
          {tw.vote ? (
            <>
              <p className="muted small">{total} vote(s) — le chat tape <b>!1</b> à <b>!{tw.vote.options.length}</b></p>
              {tw.vote.options.map((o, i) => (
                <div key={o.track.id} className="vote-row"><span className="vote-n">!{i + 1}</span><span className="vote-t">{o.track.title}</span>
                  <div className="ch-bar"><i style={{ width: `${total ? (o.votes / total) * 100 : 0}%` }} /></div><b>{o.votes}</b></div>
              ))}
              <div className="org-chips"><button className="btn btn-primary" onClick={tw.endVote}>🏁 Terminer maintenant</button></div>
            </>
          ) : (
            <>
              {last && lastTracks.length > 1 && (
                <div className="last-vote">
                  <span>🕘 Dernier vote : {lastTracks.map((t) => t.title).join(' • ')}</span>
                  <div className="org-chips">
                    <button className="chip" onClick={() => launch(lastTracks, last.secs || secs)}>🔁 Relancer</button>
                    <button className="chip" onClick={() => { setPicked(lastTracks); setSecs(last.secs || 60); }}>✏️ Modifier</button>
                  </div>
                </div>
              )}
              <input className="form-input" value={voteQ} onChange={(e) => setVoteQ(e.target.value)} placeholder={`Chercher un titre à ajouter (${picked.length}/${MAX_OPTIONS})`} />
              {results.map((t) => <button key={t.id} className="option-btn" disabled={picked.length >= MAX_OPTIONS || picked.some((x) => x.id === t.id)} onClick={() => { setPicked([...picked, t]); setVoteQ(''); }}>＋ {t.title} — {t.artist.trim()}</button>)}
              {picked.length > 0 && (
                <div className="pick-list">
                  {picked.map((t, i) => (
                    <div key={t.id} className="pick-row"><span className="vote-n">!{i + 1}</span><img className="mini-cover" src={t.cover} alt="" /><span className="grow">{t.title}<small>{t.artist.trim()}</small></span>
                      <button className="chip" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Monter">↑</button>
                      <button className="chip" onClick={() => move(i, 1)} disabled={i === picked.length - 1} aria-label="Descendre">↓</button>
                      <button className="chip" onClick={() => setPicked(picked.filter((x) => x.id !== t.id))} aria-label="Retirer">✕</button></div>
                  ))}
                </div>
              )}
              <div className="org-row">
                <span>Durée</span><input type="number" min="15" max="900" className="form-input num" value={secs} onChange={(e) => setSecs(Number(e.target.value) || 60)} /><span>s</span>
                <button className="btn btn-primary" disabled={picked.length < 2} onClick={() => launch(picked, secs)}>🚀 Lancer ({picked.length})</button>
                {picked.length > 0 && <button className="btn btn-secondary" onClick={() => setPicked([])}>Vider</button>}
              </div>
              {tw.lastResult && <p className="small">🏆 Dernier gagnant : <b>{tw.lastResult.track.title}</b> ({tw.lastResult.votes})</p>}
            </>
          )}
        </Card>

        <Card icon="☕" title="Minuteur de pause" badge={pause && left > 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : null}>
          {pause && left > 0 ? (
            <><p className="big-count">{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</p><button className="btn btn-secondary" onClick={onStopPause}>Annuler la pause</button></>
          ) : (
            <>
              <div className="org-row"><input type="number" min="1" max="120" className="form-input num" value={pMin} onChange={(e) => setPMin(Number(e.target.value) || 5)} /><span>min</span><input className="form-input" value={pLabel} onChange={(e) => setPLabel(e.target.value)} /></div>
              <div className="org-row"><span>Musique d'attente</span>
                <select className="form-input" value={pPl} onChange={(e) => setPPl(e.target.value)}><option value="">Aucune</option>{playlists.filter((p) => p.tracks.length).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
              <button className="btn btn-primary" onClick={() => onStartPause(pMin, pLabel, pPl)}>▶️ Lancer la pause</button>
              <p className="muted small">Le compte à rebours s'affiche dans l'overlay « Pause ».</p>
            </>
          )}
        </Card>

        <Card icon="📜" title="Musiques du live" badge={live.length || null}>
          <div className="stream-live">{live.length === 0 && <p className="muted small">Rien encore dans cette session.</p>}{live.slice(0, 8).map((h) => <div key={h.playId || h.playedAt} className="small live-line"><span>{fmtT(h.playedAt)}</span> {h.title} <span className="muted">{h.artist.trim()}</span></div>)}</div>
          <div className="org-chips"><button className="chip" disabled={!live.length} onClick={exportTxt}>📝 TXT</button><button className="chip" disabled={!live.length} onClick={exportCsv}>📊 CSV</button>
            <button className="chip" disabled={!live.length} onClick={async () => { await copyText(live.map((h) => `${fmtT(h.playedAt)} ${h.artist.trim()} - ${h.title}`).join('\n')); toast('Liste copiée', '📋'); }}>📋 Copier</button></div>
        </Card>

        <Card icon="🎬" title="Overlays OBS" badge={relayOn ? 'liés' : null} wide>
          <p className="muted small">Joue la musique dans ton navigateur (Opera…) puis ajoute chaque adresse dans OBS comme <b>Source Navigateur</b>. Garde l'onglet Spotizer ouvert. Le son reste dans Opera (un Dock OBS n'envoie pas le son au stream).</p>
          <div className="overlay-grid">
            <div>
              <UrlBox label="① Titre en cours" size="680×128" url={overlayUrl} toast={toast} />
              <div className="org-row"><span>Style</span>
                <select className="form-input" value={settings.overlayStyle} onChange={(e) => updateSetting('overlayStyle', e.target.value)}>
                  <option value="classic">Classique</option><option value="compact">Compact</option><option value="minimal">Minimal</option></select></div>
              <label className="org-row"><input type="checkbox" checked={settings.overlayNext} onChange={(e) => updateSetting('overlayNext', e.target.checked)} /> Afficher « Prochain titre »</label>
            </div>
            <UrlBox label="② Sondage / vote" size="560×560" url={pollUrl} toast={toast} />
            <UrlBox label="③ Pause" size="640×300" url={pauseUrl} toast={toast} />
          </div>
          <p className="muted small">⚠️ Ces adresses contiennent ton identifiant privé de liaison : ne les montre pas à l'écran. Le jeton Twitch n'y figure jamais.</p>
        </Card>
      </div>
    </div>
  );
};
export default StreamPage;
