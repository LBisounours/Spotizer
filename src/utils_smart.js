import { normalize, parseDuration } from './utils';

export const SMART_DEFAULT = { genres: [], artist: '', text: '', tag: '', status: 'any', minDur: '', maxDur: '', minPlays: '' };

export const STATUS_LABELS = {
  any: 'Peu importe', never: 'Jamais écouté', played: 'Déjà écouté', liked: 'Liké',
  notliked: 'Pas liké', downloaded: 'Téléchargé', notdownloaded: 'Pas téléchargé', unsorted: 'Dans aucune playlist'
};

// Évalue les règles d'une playlist intelligente : toujours à jour (recalculée à chaque affichage)
export function evaluateSmart(rules, db, ctx) {
  const r = { ...SMART_DEFAULT, ...rules };
  const art = normalize(r.artist || '');
  const txt = normalize(r.text || '');
  const tag = (r.tag || '').toLowerCase();
  const minD = r.minDur === '' ? null : Number(r.minDur) * 60;
  const maxD = r.maxDur === '' ? null : Number(r.maxDur) * 60;
  const minP = r.minPlays === '' ? null : Number(r.minPlays);
  return db.filter((t) => {
    if (r.genres.length && !r.genres.some((g) => normalize(t.genre) === normalize(g))) return false;
    if (art && !normalize(t.artist).includes(art)) return false;
    if (txt && !normalize(`${t.title} ${t.artist} ${t.genre}`).includes(txt)) return false;
    if (tag && !((ctx.meta[t.id]?.tags) || []).includes(tag)) return false;
    const plays = ctx.playStats[t.id] || 0;
    if (r.status === 'never' && plays > 0) return false;
    if (r.status === 'played' && plays === 0) return false;
    if (r.status === 'liked' && !ctx.likedIds.includes(t.id)) return false;
    if (r.status === 'notliked' && ctx.likedIds.includes(t.id)) return false;
    if (r.status === 'downloaded' && !ctx.downloaded[t.id]) return false;
    if (r.status === 'notdownloaded' && ctx.downloaded[t.id]) return false;
    if (r.status === 'unsorted' && ctx.inPlaylists.has(t.id)) return false;
    if (minP !== null && plays < minP) return false;
    const d = parseDuration(t.duration);
    if (minD !== null && d < minD) return false;
    if (maxD !== null && d > maxD) return false;
    return true;
  });
}

export const describeRules = (rules) => {
  const r = { ...SMART_DEFAULT, ...rules };
  const parts = [];
  if (r.genres.length) parts.push(r.genres.join(' / '));
  if (r.artist) parts.push(`artiste « ${r.artist} »`);
  if (r.text) parts.push(`« ${r.text} »`);
  if (r.tag) parts.push(`tag #${r.tag}`);
  if (r.status !== 'any') parts.push(STATUS_LABELS[r.status].toLowerCase());
  if (r.minPlays !== '') parts.push(`≥ ${r.minPlays} écoutes`);
  if (r.minDur !== '') parts.push(`≥ ${r.minDur} min`);
  if (r.maxDur !== '') parts.push(`≤ ${r.maxDur} min`);
  return parts.join(' • ') || 'Tous les titres';
};
