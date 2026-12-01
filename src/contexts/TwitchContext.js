import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { normalize } from '../utils';
import { useLibrary } from './LibraryContext';

// Lecture du chat Twitch (anonyme) + commandes : !song, !sr <titre>, !vote N / !N
// Répondre dans le chat nécessite un jeton OAuth (facultatif, stocké localement).
const Ctx = createContext(null);
export const useTwitch = () => useContext(Ctx);

export const TwitchProvider = ({ db, children }) => {
  const { settings } = useLibrary();
  const [status, setStatus] = useState('off'); // off | connecting | on | error
  const [proposals, setProposals] = useState([]);
  const [vote, setVote] = useState(null); // { options:[{track,votes}], endsAt, seconds }
  const [lastResult, setLastResult] = useState(null);
  const [chatLog, setChatLog] = useState([]);
  const [error, setError] = useState('');
  const wantRef = useRef(false);
  const retryRef = useRef(null);
  const ws = useRef(null);
  const handlers = useRef({ getNow: () => null, onWinner: () => {}, onSong: () => {} });
  const voters = useRef(new Map());
  const voteRef = useRef(null); voteRef.current = vote;
  const settingsRef = useRef(settings); settingsRef.current = settings;

  const say = useCallback((text) => {
    const s = settingsRef.current;
    if (ws.current && ws.current.readyState === 1 && s.twitchToken) {
      try { ws.current.send(`PRIVMSG #${s.twitchChannel.replace('#', '').toLowerCase()} :${text.slice(0, 450)}`); return true; } catch (e) { return false; }
    }
    return false;
  }, []);

  // Recherche tolérante aux fautes : meilleure ressemblance sur le titre (et « titre artiste »)
  const findTrack = useCallback((q) => {
    const n = normalize(q).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    if (!n) return null;
    const lev = (a, b) => {
      const m = a.length; const k = b.length; if (!m) return k; if (!k) return m;
      let prev = Array.from({ length: k + 1 }, (_, i) => i);
      for (let i = 1; i <= m; i++) { const cur = [i]; for (let j = 1; j <= k; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = cur; }
      return prev[k];
    };
    const sim = (a, b) => 1 - lev(a, b) / Math.max(a.length, b.length, 1);
    const clean = (x) => normalize(x).replace(/\([^)]*\)|\[[^\]]*\]/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    let best = null; let bestScore = 0;
    db.forEach((t) => {
      const title = clean(t.title); const full = clean(`${t.title} ${t.artist}`); const rev = clean(`${t.artist} ${t.title}`);
      let sc = Math.max(sim(n, title), sim(n, full), sim(n, rev));
      if (title === n) sc = 1;
      else if (title.includes(n) && n.length >= 3) sc = Math.max(sc, 0.8 + 0.15 * (n.length / title.length));
      else if (full.includes(n) && n.length >= 3) sc = Math.max(sc, 0.75);
      // mots proches (fautes dans un seul mot)
      const words = n.split(' ');
      const tw2 = full.split(' ');
      const hit = words.filter((w) => tw2.some((x) => x === w || (w.length > 3 && sim(w, x) >= 0.75))).length;
      if (words.length > 1 && hit === words.length) sc = Math.max(sc, 0.7);
      if (sc > bestScore) { bestScore = sc; best = t; }
    });
    return bestScore >= 0.5 ? { track: best, score: bestScore } : null;
  }, [db]);

  const castVote = useCallback((user, idx) => {
    const v = voteRef.current;
    if (!v || idx < 0 || idx >= v.options.length || voters.current.has(user)) return;
    voters.current.set(user, idx);
    setVote((cur) => cur && ({ ...cur, options: cur.options.map((o, i) => (i === idx ? { ...o, votes: o.votes + 1 } : o)) }));
  }, []);

  const onMessage = useCallback((user, msg) => {
    setChatLog((l) => [...l.slice(-30), { user, msg, at: Date.now() }]);
    const m = msg.trim();
    const low = m.toLowerCase();
    if (low === '!song' || low === '!musique') {
      const t = handlers.current.getNow();
      const text = t ? `🎵 ${t.title} – ${t.artist.trim()}` : 'Aucune musique en cours';
      if (!say(text)) handlers.current.onSong(text);
    } else if (low.startsWith('!sr ') || low.startsWith('!request ')) {
      const query = m.replace(/^!\S+\s+/, '');
      const found = findTrack(query);
      const t = found && found.track;
      if (t) {
        setProposals((p) => (p.some((x) => x.track.id === t.id) ? p : [...p, { id: `${Date.now()}${user}`, user, track: t, query, at: Date.now() }].slice(-50)));
        say(`@${user} « ${t.title} » proposé ✅${found.score < 0.95 ? ' (titre le plus proche)' : ''}`);
      } else say(`@${user} titre introuvable`);
    } else if (/^!vote\s+[1-9]$/.test(low)) castVote(user, Number(low.split(/\s+/)[1]) - 1);
    else if (/^!\d$/.test(low)) castVote(user, Number(low[1]) - 1);
  }, [say, findTrack, castVote]);

  const disconnect = useCallback(() => { wantRef.current = false; clearTimeout(retryRef.current); try { ws.current?.close(); } catch (e) {} ws.current = null; setStatus('off'); }, []);
  const connect = useCallback(() => {
    disconnect();
    wantRef.current = true; setError('');
    const s = settingsRef.current;
    const chan = (s.twitchChannel || '').replace('#', '').toLowerCase();
    if (!chan) { setStatus('error'); return; }
    setStatus('connecting');
    try {
      const sock = new WebSocket('wss://irc-ws.chat.twitch.tv:443');
      ws.current = sock;
      sock.onopen = () => {
        const token = s.twitchToken ? (s.twitchToken.startsWith('oauth:') ? s.twitchToken : `oauth:${s.twitchToken}`) : 'SCHMOOPIIE';
        const nick = s.twitchToken ? ((s.twitchLogin || chan).replace('#', '').toLowerCase()) : `justinfan${Math.floor(Math.random() * 80000 + 1000)}`;
        sock.send(`PASS ${token}`); sock.send(`NICK ${nick}`); sock.send(`JOIN #${chan}`);
      };
      sock.onmessage = (ev) => {
        String(ev.data).split('\r\n').forEach((line) => {
          if (!line) return;
          if (line.startsWith('PING')) { sock.send('PONG :tmi.twitch.tv'); return; }
          if (line.includes(' 366 ') || line.includes(' 001 ')) setStatus('on');
          if (line.includes('Login authentication failed') || line.includes('Improperly formatted auth')) { wantRef.current = false; setError('Jeton refusé : vérifie le jeton et le pseudo du compte.'); setStatus('error'); }
          const m = line.match(/^:([^!]+)![^ ]+ PRIVMSG #[^ ]+ :(.*)$/);
          if (m) onMessage(m[1], m[2]);
        });
      };
      sock.onerror = () => setStatus('error');
      sock.onclose = () => { setStatus((c) => (c === 'error' ? c : 'off')); if (wantRef.current) { clearTimeout(retryRef.current); retryRef.current = setTimeout(() => { if (wantRef.current) connect(); }, 4000); } };
    } catch (e) { setStatus('error'); }
  }, [disconnect, onMessage]); // eslint-disable-line

  useEffect(() => () => { wantRef.current = false; clearTimeout(retryRef.current); try { ws.current?.close(); } catch (e) {} }, []);
  // connexion automatique au démarrage
  useEffect(() => {
    if (settingsRef.current.twitchAuto && settingsRef.current.twitchChannel) { const t = setTimeout(connect, 1500); return () => clearTimeout(t); }
    return undefined;
  }, []); // eslint-disable-line

  // ---- votes du chat
  const startVote = useCallback((tracks, seconds = 60, opts = {}) => {
    voters.current = new Map();
    setLastResult(null);
    setVote({ quiet: !!opts.quiet, options: tracks.map((track) => ({ track, votes: 0 })), endsAt: Date.now() + seconds * 1000, seconds });
    if (!opts.quiet) say(`🗳️ Vote ! ${tracks.map((t, i) => `!${i + 1} ${t.title}`).join(' | ')} (${seconds}s)`);
  }, [say]);
  const endVote = useCallback(() => {
    const v = voteRef.current; if (!v) return;
    const best = [...v.options].sort((a, b) => b.votes - a.votes)[0];
    setVote(null);
    if (best && v.quiet) return;
    if (best) { setLastResult(best); handlers.current.onWinner(best.track, best.votes); say(`🏆 Gagnant : ${best.track.title} (${best.votes} vote${best.votes > 1 ? 's' : ''})`); }
  }, [say]);
  useEffect(() => {
    if (!vote) return undefined;
    const id = setInterval(() => { if (Date.now() >= voteRef.current?.endsAt) endVote(); }, 500);
    return () => clearInterval(id);
  }, [vote, endVote]);

  const value = useMemo(() => ({
    status, connect, disconnect, proposals, removeProposal: (id) => setProposals((p) => p.filter((x) => x.id !== id)),
    clearProposals: () => setProposals([]), votersRef: voters, vote, startVote, endVote, lastResult, chatLog, handlers, say, canSay: !!settings.twitchToken,
    simulate: onMessage, error
  }), [status, connect, disconnect, proposals, vote, startVote, endVote, lastResult, chatLog, say, settings.twitchToken, onMessage]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};
