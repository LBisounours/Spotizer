import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useOffline } from '../contexts/OfflineContext';
import { useToast } from '../contexts/ToastContext';
import { getBlobUrl } from '../offline';
import { loadJSON, saveJSON } from '../utils_storage';
import { useOrganize } from '../contexts/OrganizeContext';
import { useTwitch } from '../contexts/TwitchContext';
import { normalize, parseDuration } from '../utils';
import { weekKey } from '../utils_discover';

const clean = (t) => normalize(String(t).replace(/\(.*?\)|\[.*?\]/g, '')).replace(/[^a-z0-9 ]/g, '').trim();
const hintsFor = (t) => [
  `Genre : ${t.genre}`,
  `L'artiste commence par « ${t.artist.trim()[0].toUpperCase()} »`,
  `Le titre fait ${t.title.trim().split(/\s+/).length} mot(s) et ${t.title.replace(/\s/g, '').length} lettres`,
  `Durée : ${t.duration} — commence par « ${t.title.trim().slice(0, 2)}… »`
];

const ROUNDS = 10;
const CLIP = 12; // secondes d'extrait
const shuffle = (a) => { const r = [...a]; for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };

// Blind test : un extrait au hasard, 4 choix, score + meilleur score
const BlindTest = ({ musicDatabase, currentTheme, onPausePlayer }) => {
  const off = useOffline();
  const org = useOrganize();
  const tw = useTwitch();
  const [vol, setVol] = useState(() => { try { const v = parseFloat(localStorage.getItem('spotizer-blind-vol')); return Number.isFinite(v) ? v : 0.25; } catch (e) { return 0.25; } });
  const volRef = useRef(vol);
  useEffect(() => { volRef.current = vol; if (audioRef.current) audioRef.current.volume = vol; try { localStorage.setItem('spotizer-blind-vol', String(vol)); } catch (e) { /* ignore */ } }, [vol]);
  const [mode, setMode] = useState('qcm');
  const [names, setNames] = useState(['']);
  const [scores, setScores] = useState([0]);
  const [chat, setChat] = useState(false);
  const [chatScores, setChatScores] = useState({});
  const [guess, setGuess] = useState('');
  const [hint, setHint] = useState(0);
  const [solved, setSolved] = useState(false);
  const { toast } = useToast();
  const audioRef = useRef(null);
  const [round, setRound] = useState(-1);
  const [questions, setQuestions] = useState([]);
  const [picked, setPicked] = useState(null);
  const [score, setScore] = useState(0);
  const [best, setBest] = useState(() => loadJSON('spotizer-blind-best', 0) || 0);
  const [clipLeft, setClipLeft] = useState(CLIP);
  const [loading, setLoading] = useState(false);

  const pool = useMemo(() => musicDatabase.filter((t) => off.canPlay(t)), [musicDatabase, off]);

  const stop = useCallback(() => { const a = audioRef.current; if (a) { a.pause(); if (a.dataset.blob) URL.revokeObjectURL(a.dataset.blob); a.removeAttribute('src'); } }, []);
  useEffect(() => () => stop(), [stop]);

  const playClip = useCallback(async (track) => {
    stop();
    setLoading(true);
    let src = track.audioUrl;
    let blob = null;
    if (off.isDownloaded(track.id)) { try { blob = await getBlobUrl(track); } catch (e) { blob = null; } if (blob) src = blob; }
    const a = audioRef.current || (audioRef.current = new Audio());
    a.volume = volRef.current;
    a.dataset.blob = blob || '';
    a.src = src;
    a.onloadedmetadata = () => {
      const d = a.duration || 60;
      a.currentTime = Math.max(0, Math.random() * Math.max(0, d - CLIP - 5) + 3);
    };
    a.oncanplay = () => { setLoading(false); a.play().catch(() => {}); a.oncanplay = null; };
    a.onerror = () => { setLoading(false); toast('Extrait indisponible, titre suivant', '⚠️'); };
    setClipLeft(CLIP);
    setHint(0); setGuess(''); setSolved(false);
  }, [off, stop, toast]);

  useEffect(() => {
    if (round < 0 || round >= questions.length) return undefined;
    playClip(questions[round].answer);
    return undefined;
  }, [round, questions, playClip]);

  useEffect(() => {
    if (round < 0 || picked !== null || loading) return undefined;
    const id = setInterval(() => setClipLeft((n) => {
      if (n <= 1) { const a = audioRef.current; if (a) a.pause(); return 0; }
      return n - 1;
    }), 1000);
    return () => clearInterval(id);
  }, [round, picked, loading]);

  useEffect(() => {
    if (mode !== 'quiz' || round < 0 || picked !== null || loading) return undefined;
    const id = setInterval(() => setHint((h) => Math.min(3, h + 1)), 4000);
    return () => clearInterval(id);
  }, [mode, round, picked, loading]);
  useEffect(() => {
    if (!chat || mode !== 'qcm' || round < 0 || round >= questions.length || loading || picked !== null) return;
    tw.startVote(questions[round].choices, 120, { quiet: true });
  }, [chat, mode, round, questions, loading]); // eslint-disable-line

  const addPoint = (pts) => {
    setScore((s) => s + pts);
    setScores((arr) => arr.map((v, i) => (i === round % arr.length ? v + pts : v)));
    org.setProgress((p) => ({ ...p, quizWins: (p.quizWins || 0) + 1, quizWeek: { ...(p.quizWeek || {}), [weekKey()]: ((p.quizWeek || {})[weekKey()] || 0) + 1 } }));
  };
  const scoreChat = (answerIdx) => {
    try {
      tw.endVote();
      const add = {};
      tw.votersRef.current.forEach((idx, user) => { if (idx === answerIdx) add[user] = 1; });
      setChatScores((c) => { const n = { ...c }; Object.entries(add).forEach(([u, v]) => { n[u] = (n[u] || 0) + v; }); return n; });
    } catch (e) { /* ignore */ }
  };
  const submitGuess = () => {
    if (picked !== null || !guess.trim()) return;
    const q0 = questions[round].answer;
    if (clean(guess) && (clean(guess) === clean(q0.title) || (clean(guess).length > 3 && clean(q0.title).includes(clean(guess))))) {
      setSolved(true); setPicked(q0.id); addPoint(Math.max(1, 4 - hint));
      const a = audioRef.current; if (a) a.play().catch(() => {});
    } else { toast('Ce n\'est pas ça…', '❌'); setGuess(''); }
  };

  const start = () => {
    if (pool.length < 4) { toast('Pas assez de titres lisibles pour jouer', '⚠️'); return; }
    if (onPausePlayer) onPausePlayer();
    const answers = shuffle(pool).slice(0, Math.min(ROUNDS, pool.length));
    const qs = answers.map((answer) => {
      const wrong = shuffle(pool.filter((t) => t.id !== answer.id && t.title !== answer.title)).slice(0, 3);
      return { answer, choices: shuffle([answer, ...wrong]) };
    });
    const list = names.map((n) => n.trim()).filter(Boolean);
    setScores(new Array(Math.max(1, list.length)).fill(0)); setChatScores({});
    setScore(0); setPicked(null); setQuestions(qs); setRound(0);
  };

  const choose = (t) => {
    if (picked !== null) return;
    setPicked(t.id);
    const good = t.id === questions[round].answer.id;
    if (good) addPoint(1);
    if (chat) scoreChat(questions[round].choices.findIndex((c) => c.id === questions[round].answer.id));
    try { navigator.vibrate && navigator.vibrate(good ? 10 : [30, 40, 30]); } catch (e) { /* ignore */ }
    const a = audioRef.current; if (a) { a.currentTime = Math.max(0, a.currentTime); a.play().catch(() => {}); }
  };

  const next = () => {
    setPicked(null);
    if (round + 1 >= questions.length) {
      stop();
      setRound(questions.length);
      if (score > best) { setBest(score); saveJSON('spotizer-blind-best', score); }
    } else setRound(round + 1);
  };

  const finished = round >= 0 && round >= questions.length && questions.length > 0;
  const q = round >= 0 && round < questions.length ? questions[round] : null;

  return (
    <div className="page-container blind-page">
      <h1 className="page-title">🎯 Blind test</h1>
      <p className="page-subtitle">Devine le titre à partir d'un extrait de {CLIP} secondes • Meilleur score : {best}/{ROUNDS}</p>

      {!q && !finished && (
        <div className="blind-card">
          <p>{pool.length} titres disponibles{!off.online ? ' (hors-ligne : seulement les téléchargés)' : ''}.</p>
          <div className="blind-vol"><span>🔉</span><input type="range" min="0" max="1" step="0.05" value={vol} onChange={(e) => setVol(Number(e.target.value))} aria-label="Volume" /><small>{Math.round(vol * 100)}%</small></div>
          <div className="org-chips">
            <button className={`chip ${mode === 'qcm' ? 'active' : ''}`} onClick={() => setMode('qcm')}>🔤 4 choix</button>
            <button className={`chip ${mode === 'quiz' ? 'active' : ''}`} onClick={() => setMode('quiz')}>💡 Quiz avec indices</button>
          </div>
          <div className="org-label">Joueurs (laisser vide = solo)</div>
          <div className="org-chips">
            {names.map((n, i) => <input key={i} className="form-input" style={{ maxWidth: 140 }} placeholder={`Joueur ${i + 1}`} value={n} onChange={(e) => setNames(names.map((x, j) => (j === i ? e.target.value : x)))} />)}
            {names.length < 6 && <button className="chip" onClick={() => setNames([...names, ''])}>＋</button>}
          </div>
          {tw.status === 'on' && mode === 'qcm' && <label className="org-row"><input type="checkbox" checked={chat} onChange={(e) => setChat(e.target.checked)} /> 📡 Le chat joue aussi (!1 à !4)</label>}
          <button className="blind-start" style={{ background: currentTheme.gradient }} onClick={start}>▶️ Commencer ({Math.min(ROUNDS, pool.length)} manches)</button>
        </div>
      )}

      {q && (
        <div className="blind-card">
          <div className="blind-vol"><span>{vol === 0 ? '🔇' : '🔉'}</span><input type="range" min="0" max="1" step="0.05" value={vol} onChange={(e) => setVol(Number(e.target.value))} aria-label="Volume du blind test" /><small>{Math.round(vol * 100)}%</small></div>
          <div className="blind-top"><span>Manche {round + 1}/{questions.length}{names.filter((n) => n.trim()).length > 1 ? ` • 🎤 ${names.filter((n) => n.trim())[round % names.filter((n) => n.trim()).length]}` : ''}</span><span>Score : {score}</span></div>
          <div className={`blind-disc ${picked === null && !loading ? 'spin' : ''}`}>
            {picked !== null ? <img src={q.answer.cover} alt="" /> : <span>{loading ? '…' : clipLeft}</span>}
          </div>
          {mode === 'quiz' && (
            <div className="quiz-box">
              <ul className="quiz-hints">{hintsFor(q.answer).slice(0, hint + 1).map((h) => <li key={h}>💡 {h}</li>)}</ul>
              {picked === null ? (
                <div className="org-row"><input className="form-input" autoFocus value={guess} placeholder="Titre de la musique…" onChange={(e) => setGuess(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') submitGuess(); }} />
                  <button className="btn btn-primary" onClick={submitGuess}>OK</button></div>
              ) : <p><b>{q.answer.title}</b> — {q.answer.artist} {solved ? `(+${Math.max(1, 4 - hint)} pt)` : ''}</p>}
            </div>
          )}
          <div className="blind-choices" style={mode === 'quiz' ? { display: 'none' } : undefined}>
            {q.choices.map((t) => {
              const state = picked === null ? '' : t.id === q.answer.id ? 'good' : t.id === picked ? 'bad' : 'dim';
              return (
                <button key={t.id} className={`blind-choice ${state}`} onClick={() => choose(t)} disabled={picked !== null}>
                  <strong>{t.title}</strong><small>{t.artist}</small>
                </button>
              );
            })}
          </div>
          {(picked !== null || clipLeft === 0) && (
            <button className="blind-start" style={{ background: currentTheme.gradient }} onClick={() => { if (picked === null) { setPicked(-1); if (chat && mode === 'qcm') scoreChat(q.choices.findIndex((c) => c.id === q.answer.id)); } else next(); }}>
              {picked === null ? 'Révéler la réponse' : round + 1 >= questions.length ? 'Voir le résultat' : 'Suivant ➜'}
            </button>
          )}
        </div>
      )}

      {finished && (
        <div className="blind-card">
          <h2>{score >= 8 ? '🏆 Impressionnant !' : score >= 5 ? '👏 Pas mal !' : '🎧 Continue d\'écouter !'}</h2>
          <p className="blind-score">{score} / {questions.length}</p>
          {names.filter((n) => n.trim()).length > 1 && (
            <ol className="quiz-board">{names.filter((n) => n.trim()).map((n, i) => ({ n, v: scores[i] || 0 })).sort((a, b) => b.v - a.v).map((r, i) => <li key={r.n}>{i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : ''} {r.n} — {r.v}</li>)}</ol>
          )}
          {Object.keys(chatScores).length > 0 && (
            <div><div className="org-label">📡 Classement du chat</div>
              <ol className="quiz-board">{Object.entries(chatScores).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([u, v]) => <li key={u}>{u} — {v}</li>)}</ol></div>
          )}
          <button className="blind-start" style={{ background: currentTheme.gradient }} onClick={start}>🔁 Rejouer</button>
        </div>
      )}
    </div>
  );
};

export default BlindTest;
