import { normalize, parseDuration } from './utils';

// ---- Saisons / événements (calendrier saisonnier)
export const SEASONS = [
  { id: 'noel', label: 'Noël', emoji: '🎄', theme: 'noel', from: [12, 1], to: [12, 31], words: ['noel', 'christmas', 'xmas', 'santa', 'winter', 'snow', 'jingle'] },
  { id: 'nouvelan', label: 'Nouvel An', emoji: '🎆', theme: 'noel', from: [1, 1], to: [1, 7], words: ['new year', 'midnight', 'countdown', 'party'] },
  { id: 'valentin', label: 'Saint-Valentin', emoji: '💘', theme: 'saintvalentin', from: [2, 7], to: [2, 15], words: ['love', 'heart', 'amour', 'kiss', 'baby', 'romance'] },
  { id: 'printemps', label: 'Printemps', emoji: '🌸', theme: 'printemps', from: [3, 20], to: [6, 20], words: ['spring', 'flower', 'sun', 'bloom', 'rain'] },
  { id: 'ete', label: 'Été', emoji: '☀️', theme: 'ete', from: [6, 21], to: [9, 22], words: ['summer', 'sun', 'beach', 'ete', 'holiday', 'vacation', 'sea'] },
  { id: 'halloween', label: 'Halloween', emoji: '🎃', theme: 'halloween', from: [10, 15], to: [11, 1], words: ['halloween', 'ghost', 'monster', 'dark', 'night', 'spooky', 'dead', 'skeleton', 'witch'] },
  { id: 'automne', label: 'Automne', emoji: '🍂', theme: 'automne', from: [9, 23], to: [12, 0], words: ['autumn', 'fall', 'leaves', 'rain'] }
];
const inRange = (d, [m1, d1], [m2, d2]) => {
  const v = (d.getMonth() + 1) * 100 + d.getDate();
  const a = m1 * 100 + d1; const b = m2 * 100 + (d2 || 31);
  return a <= b ? v >= a && v <= b : v >= a || v <= b;
};
export const currentSeason = (d = new Date()) => {
  // priorité aux fêtes (plages courtes) sur les saisons longues
  const events = SEASONS.filter((s) => inRange(d, s.from, s.to)).sort((a, b) => (a.to[0] * 100 + a.to[1]) - (b.to[0] * 100 + b.to[1]));
  return [...events].sort((a, b) => ['printemps', 'ete', 'automne'].includes(a.id) - ['printemps', 'ete', 'automne'].includes(b.id))[0] || null;
};
export const seasonTracks = (season, db, meta = {}) => {
  if (!season) return [];
  const words = season.words.map(normalize);
  return db.filter((t) => {
    const hay = normalize(`${t.title} ${t.album || ''} ${(meta[t.id]?.tags || []).join(' ')}`);
    return words.some((w) => hay.includes(w)) || (meta[t.id]?.tags || []).includes(season.id);
  });
};

// ---- Titre du jour (déterministe selon la date)
const hash = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return Math.abs(h); };
export const dateKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
export const trackOfDay = (db, d = new Date()) => (db.length ? db[hash(dateKey(d)) % db.length] : null);
export const trackStory = (t, ctx) => {
  const note = ctx.meta[t.id]?.note;
  if (note) return note;
  const plays = ctx.playStats[t.id] || 0;
  const mins = Math.round(parseDuration(t.duration) / 6) / 10;
  const bits = [`« ${t.title} » de ${t.artist.trim()}${t.album ? `, extrait de ${t.album}` : ''}.`, `Genre : ${t.genre}, ${t.duration} (${mins} min).`];
  bits.push(plays ? `Tu l'as écouté ${plays} fois.` : 'Tu ne l\'as encore jamais écouté : bonne occasion !');
  return bits.join(' ');
};

// ---- Artistes proches (co-occurrence dans les playlists, likes, historique)
export const similarArtists = (artist, db, ctx, limit = 8) => {
  const a = normalize(artist);
  const score = {};
  const groups = [...ctx.playlists.map((p) => p.tracks), ctx.likedTracks, ctx.recentTracks];
  groups.forEach((g) => {
    if (!g.some((t) => normalize(t.artist).includes(a))) return;
    g.forEach((t) => { const n = t.artist.trim(); if (!normalize(n).includes(a)) score[n] = (score[n] || 0) + 2; });
  });
  const genres = new Set(db.filter((t) => normalize(t.artist).includes(a)).map((t) => t.genre));
  db.forEach((t) => { const n = t.artist.trim(); if (!normalize(n).includes(a) && genres.has(t.genre)) score[n] = (score[n] || 0) + 1; });
  return Object.entries(score).sort((x, y) => y[1] - x[1]).slice(0, limit).map(([n]) => n);
};

// ---- Radio infinie : titres proches d'un titre, mélangés
export const radioQueue = (track, db, ctx, size = 40) => {
  const art = similarArtists(track.artist, db, ctx, 6).map(normalize);
  const scored = db.filter((t) => t.id !== track.id).map((t) => {
    let sc = Math.random() * 1.5;
    if (t.genre === track.genre) sc += 3;
    if (art.includes(normalize(t.artist.trim()))) sc += 2;
    if (normalize(t.artist) === normalize(track.artist)) sc += 1.5;
    return { t, sc };
  }).sort((a, b) => b.sc - a.sc).slice(0, size).map((x) => x.t);
  return [track, ...scored];
};

// ---- Succès
export const BADGES = [
  { id: 'first', emoji: '🎧', name: 'Première écoute', desc: 'Écouter un titre', test: (s) => s.totalPlays >= 1 },
  { id: 'p50', emoji: '🔥', name: 'Mélomane', desc: '50 écoutes', test: (s) => s.totalPlays >= 50 },
  { id: 'p500', emoji: '🏆', name: 'Juke-box', desc: '500 écoutes', test: (s) => s.totalPlays >= 500 },
  { id: 'l10', emoji: '💜', name: 'Cœur d\'artichaut', desc: '10 titres likés', test: (s) => s.likes >= 10 },
  { id: 'l50', emoji: '💞', name: 'Collectionneur', desc: '50 titres likés', test: (s) => s.likes >= 50 },
  { id: 'pl5', emoji: '📚', name: 'Archiviste', desc: '5 playlists', test: (s) => s.playlists >= 5 },
  { id: 'dl10', emoji: '📥', name: 'Hors-ligne', desc: '10 titres téléchargés', test: (s) => s.downloads >= 10 },
  { id: 'gen5', emoji: '🌈', name: 'Curieux', desc: '5 genres écoutés', test: (s) => s.genres >= 5 },
  { id: 'hour10', emoji: '⏱️', name: 'Marathon', desc: '10 h d\'écoute', test: (s) => s.hours >= 10 },
  { id: 'note', emoji: '📝', name: 'Chroniqueur', desc: '5 notes écrites', test: (s) => s.notes >= 5 },
  { id: 'streak7', emoji: '📆', name: 'Assidu', desc: '7 jours de suite', test: (s) => s.streak >= 7 },
  { id: 'quiz', emoji: '🧠', name: 'Oreille d\'or', desc: '10 bonnes réponses au quiz', test: (s) => s.quizWins >= 10 }
];

// ---- Défis hebdomadaires
export const weekKey = (d = new Date()) => {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day);
  const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return `${t.getUTCFullYear()}-W${Math.ceil(((t - y0) / 86400000 + 1) / 7)}`;
};
export const CHALLENGES = [
  { id: 'plays20', emoji: '🎶', name: 'Écoute 20 titres', goal: 20, metric: 'plays' },
  { id: 'new5', emoji: '🆕', name: 'Découvre 5 nouveaux titres', goal: 5, metric: 'newTracks' },
  { id: 'like5', emoji: '💜', name: 'Like 5 titres', goal: 5, metric: 'likes' },
  { id: 'genres4', emoji: '🌈', name: 'Écoute 4 genres différents', goal: 4, metric: 'genres' },
  { id: 'quiz3', emoji: '🧠', name: 'Réussis 3 questions de quiz', goal: 3, metric: 'quiz' }
];
export const challengesOfWeek = (wk = weekKey()) => { const base = hash(wk); return [0, 1, 2].map((i) => CHALLENGES[(base + i * 2) % CHALLENGES.length]).filter((c, i, a) => a.findIndex((x) => x.id === c.id) === i); };
