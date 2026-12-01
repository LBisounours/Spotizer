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

  const findTrack = useCallback((q) => {
    const n = normalize(q);
    if (!n) return null;
    return db.find((t) => normalize(t.title) === n)
      || db.find((t) => normalize(`${t.title} ${t.artist}`).includes(n))
      || db.find((t) => n.split(' ').every((w) => normalize(`${t.title} ${t.artist}`).includes(w)));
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
      const t = findTrack(m.replace(/^!\S+\s+/, ''));
      if (t) {
        setProposals((p) => (p.some((x) => x.track.id === t.id) ? p : [...p, { id: `${Date.now()}${user}`, user, track: t, at: Date.now() }].slice(-50)));
        say(`@${user} « ${t.title} » proposé ✅`);
      } else say(`@${user} titre introuvable`);
    } else if (/^!vote\s+\d$/.test(low)) castVote(user, Number(low.split(/\s+/)[1]) - 1);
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
