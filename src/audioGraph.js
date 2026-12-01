// Analyseur audio pour le spectre : créé une seule fois par élément <audio>.
// Seulement pour les sources de même origine ou blob: (sinon le son serait coupé par le navigateur).
const cache = new WeakMap();
let ctx = null;

export const canAnalyse = (audio) => {
  try {
    if (!audio || !audio.src) return false;
    if (audio.src.startsWith('blob:')) return true;
    return new URL(audio.src, window.location.href).origin === window.location.origin;
  } catch (e) { return false; }
};

export const getAnalyser = (audio) => {
  if (!canAnalyse(audio)) return null;
  if (cache.has(audio)) { if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {}); return cache.get(audio); }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) ctx = new AC();
    const src = ctx.createMediaElementSource(audio);
    const an = ctx.createAnalyser();
    an.fftSize = 128; an.smoothingTimeConstant = 0.8;
    src.connect(an); an.connect(ctx.destination);
    cache.set(audio, an);
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return an;
  } catch (e) { return null; }
};
