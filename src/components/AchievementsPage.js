import React, { useEffect, useMemo } from 'react';
import { useMusic } from '../contexts/MusicContext';
import { useLibrary } from '../contexts/LibraryContext';
import { useOrganize } from '../contexts/OrganizeContext';
import { useOffline } from '../contexts/OfflineContext';
import { useToast } from '../contexts/ToastContext';
import { loadJSON } from '../utils_storage';
import { BADGES, challengesOfWeek, weekKey, SEASONS, currentSeason, seasonTracks } from '../utils_discover';

const dayKey = (ts) => { const d = new Date(ts); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

export const useAchievementStats = (db, playlists) => {
  const { playStats, listeningTime } = useMusic();
  const { likedIds } = useLibrary();
  const org = useOrganize();
  const off = useOffline();
  const log = loadJSON('spotizer-playlog', []) || [];
  return useMemo(() => {
    const byId = new Map(db.map((t) => [t.id, t]));
    const totalPlays = Object.values(playStats).reduce((a, b) => a + b, 0);
    const genreCount = {};
    Object.entries(playStats).forEach(([id, n]) => { const g = byId.get(Number(id))?.genre; if (g) genreCount[g] = (genreCount[g] || 0) + n; });
    const days = new Set(log.map((l) => dayKey(l.at)));
    let streak = 0; const d = new Date();
    if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
    while (days.has(dayKey(d))) { streak++; d.setDate(d.getDate() - 1); }
    const wk = weekKey();
    const monday = new Date(); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
    const weekLog = log.filter((l) => l.at >= monday.getTime());
    const first = {}; log.forEach((l) => { if (!(l.id in first)) first[l.id] = l.at; });
    const prog = org.progress || {};
    const hours = (typeof listeningTime === 'object' ? (listeningTime.total || 0) : Number(listeningTime) || 0) / 3600;
    return {
      totalPlays, genreCount, streak, wk, hours,
      likes: likedIds.length, playlists: playlists.length, downloads: Object.keys(off.downloaded || {}).length,
      genres: Object.keys(genreCount).length, notes: Object.values(org.meta).filter((m) => m.note).length,
      quizWins: prog.quizWins || 0,
      week: {
        plays: weekLog.length,
        newTracks: Object.values(first).filter((t) => t >= monday.getTime()).length,
        genres: new Set(weekLog.map((l) => byId.get(l.id)?.genre).filter(Boolean)).size,
        likes: (prog.likesWeek || {})[wk] || 0,
        quiz: (prog.quizWeek || {})[wk] || 0
      }
    };
  }, [db, playStats, likedIds, playlists, off.downloaded, org.meta, org.progress, listeningTime]); // eslint-disable-line
};

const AchievementsPage = ({ db, playlists, onOpenGenre, onPlayList }) => {
  const stats = useAchievementStats(db, playlists);
  const org = useOrganize();
  const { toast } = useToast();
  const season = currentSeason();

  // déblocage automatique des succès
  useEffect(() => {
    BADGES.forEach((b) => { if (!org.badges[b.id] && b.test(stats)) { org.unlockBadge(b.id); toast(`Succès débloqué : ${b.name} ${b.emoji}`, '🏅'); } });
  }, [stats]); // eslint-disable-line

  const challenges = challengesOfWeek(stats.wk);
  const maxG = Math.max(1, ...Object.values(stats.genreCount));
  const genres = Object.entries(stats.genreCount).sort((a, b) => b[1] - a[1]);
  const seasonList = seasonTracks(season, db, org.meta);

  return (
    <div className="page-container achievements">
      <h1 className="page-title">🏅 Succès & défis</h1>

      <div className="section">
        <h2 className="section-title">🎯 Défis de la semaine <small className="muted">({stats.wk})</small></h2>
        <div className="challenge-list">
          {challenges.map((c) => {
            const v = Math.min(c.goal, stats.week[c.metric] || 0);
            return (
              <div key={c.id} className={`challenge ${v >= c.goal ? 'done' : ''}`}>
                <span className="ch-emoji">{c.emoji}</span>
                <div className="ch-body"><strong>{c.name}</strong>
                  <div className="ch-bar"><i style={{ width: `${(v / c.goal) * 100}%` }} /></div></div>
                <span className="ch-n">{v >= c.goal ? '✅' : `${v}/${c.goal}`}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div className="section">
        <h2 className="section-title">🏆 Succès ({Object.keys(org.badges).length}/{BADGES.length})</h2>
        <div className="badge-grid">
          {BADGES.map((b) => (
            <div key={b.id} className={`badge ${org.badges[b.id] ? 'got' : ''}`} title={org.badges[b.id] ? `Obtenu le ${new Date(org.badges[b.id]).toLocaleDateString()}` : b.desc}>
              <span className="b-emoji">{org.badges[b.id] ? b.emoji : '🔒'}</span><strong>{b.name}</strong><small>{b.desc}</small>
            </div>
          ))}
        </div>
        <p className="muted">Série en cours : {stats.streak} jour{stats.streak > 1 ? 's' : ''} 🔥</p>
      </div>

      <div className="section">
        <h2 className="section-title">🗺️ Carte des genres</h2>
        {genres.length === 0 ? <p className="muted">Écoute de la musique pour voir ta carte.</p> : (
          <div className="genre-map">
            {genres.map(([g, n]) => {
              const size = 64 + Math.round((n / maxG) * 90);
              const hue = (g.split('').reduce((a, c) => a + c.charCodeAt(0), 0) * 37) % 360;
              return (
                <button key={g} className="genre-bubble" onClick={() => onOpenGenre(g)} title={`${n} écoutes`}
                  style={{ width: size, height: size, background: `radial-gradient(circle at 30% 30%, hsl(${hue} 80% 65%), hsl(${hue} 70% 35%))` }}>
                  <span>{g}</span><small>{n}</small>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="section">
        <h2 className="section-title">📅 Calendrier saisonnier</h2>
        <div className="season-row">
          {SEASONS.map((s) => (
            <div key={s.id} className={`season-chip ${season?.id === s.id ? 'now' : ''}`}>{s.emoji} {s.label}<small>{String(s.from[1]).padStart(2, '0')}/{String(s.from[0]).padStart(2, '0')}</small></div>
          ))}
        </div>
        {season && (
          <div className="season-now">
            <strong>{season.emoji} En ce moment : {season.label}</strong>
            {seasonList.length ? <button className="btn btn-primary" onClick={() => onPlayList(seasonList)}>▶️ Lire {seasonList.length} titre(s)</button> : <small className="muted"> Aucun titre trouvé : ajoute le tag « {season.id} » à tes musiques (Note / tags).</small>}
          </div>
        )}
      </div>
    </div>
  );
};
export default AchievementsPage;
