import { getBlobUrl } from './offline';

// Aperçu de 15 s au survol (PC) : un seul lecteur partagé
let audio = null; let timer = null; let stopT = null; let token = 0;
export const stopPreview = () => {
  clearTimeout(timer); clearTimeout(stopT); token++;
  if (audio) { try { audio.pause(); } catch (e) {} audio.src = ''; }
};
export const startPreview = (track, downloaded) => {
  stopPreview();
  const my = token;
  timer = setTimeout(async () => {
    try {
      let src = track.audioUrl;
      if (downloaded) { const b = await getBlobUrl(track); if (b) src = b; }
      if (my !== token) return;
      if (!audio) audio = new Audio();
      audio.src = src; audio.volume = 0.4;
      audio.onloadedmetadata = () => { try { audio.currentTime = Math.max(0, audio.duration * 0.3); } catch (e) {} };
      await audio.play();
      stopT = setTimeout(stopPreview, 15000);
    } catch (e) {}
  }, 700);
};
