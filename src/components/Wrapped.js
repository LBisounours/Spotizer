import React, { useState } from 'react';

const loadImg = (src) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); };
const fit = (c, text, max) => { let t = text; while (c.measureText(t).width > max && t.length > 3) t = t.slice(0, -2); return t === text ? t : `${t}…`; };

// « Wrapped » : image 1080×1920 à partager, générée localement
export const makeWrapped = async ({ theme, topTracks, topArtist, topGenre, hours, plays, label }) => {
  const W = 1080; const H = 1920;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, W, H); g.addColorStop(0, theme.primary); g.addColorStop(1, theme.secondary);
  c.fillStyle = '#0d0a18'; c.fillRect(0, 0, W, H);
  c.globalAlpha = 0.9; c.fillStyle = g; c.fillRect(0, 0, W, H); c.globalAlpha = 1;
  c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#fff'; c.textAlign = 'center';
  c.font = '800 84px Segoe UI, Arial'; c.fillText('Mon Spotizer', W / 2, 150);
  c.font = '600 38px Segoe UI, Arial'; c.globalAlpha = .85; c.fillText(label, W / 2, 205); c.globalAlpha = 1;

  c.font = '800 150px Segoe UI, Arial'; c.fillText(`${Math.round(hours)} h`, W / 2, 400);
  c.font = '600 40px Segoe UI, Arial'; c.fillText(`d'écoute • ${plays} lectures`, W / 2, 460);

  c.textAlign = 'left'; c.font = '800 48px Segoe UI, Arial'; c.fillText('Top titres', 90, 590);
  const imgs = await Promise.all(topTracks.slice(0, 5).map((t) => loadImg(t.cover)));
  topTracks.slice(0, 5).forEach((t, i) => {
    const y = 630 + i * 150;
    c.fillStyle = 'rgba(255,255,255,.14)'; rr(c, 80, y, 920, 130, 22); c.fill();
    c.save(); rr(c, 95, y + 15, 100, 100, 14); c.clip();
    if (imgs[i]) c.drawImage(imgs[i], 95, y + 15, 100, 100); else { c.fillStyle = '#333'; c.fillRect(95, y + 15, 100, 100); }
    c.restore();
    c.fillStyle = '#fff'; c.font = '800 44px Segoe UI, Arial'; c.fillText(`${i + 1}`, 215, y + 80);
    c.font = '700 36px Segoe UI, Arial'; c.fillText(fit(c, t.title, 600), 270, y + 58);
    c.font = '500 28px Segoe UI, Arial'; c.globalAlpha = .8; c.fillText(fit(c, t.artist.trim(), 600), 270, y + 100); c.globalAlpha = 1;
    c.textAlign = 'right'; c.font = '700 30px Segoe UI, Arial'; c.fillText(`${t.playCount}×`, 975, y + 78); c.textAlign = 'left';
  });
  c.textAlign = 'center';
  c.font = '600 38px Segoe UI, Arial'; c.fillText('Artiste n°1', W / 2 - 250, 1500);
  c.fillText('Genre n°1', W / 2 + 250, 1500);
  c.font = '800 54px Segoe UI, Arial';
  c.fillText(fit(c, topArtist || '—', 440), W / 2 - 250, 1570);
  c.fillText(fit(c, topGenre || '—', 440), W / 2 + 250, 1570);
  c.font = '600 34px Segoe UI, Arial'; c.globalAlpha = .75; c.fillText('twitch.tv/le_bisounours_', W / 2, 1820); c.globalAlpha = 1;
  return new Promise((res) => cv.toBlob(res, 'image/png'));
};

export const WrappedButton = ({ getData, toast }) => {
  const [busy, setBusy] = useState(false);
  return (
    <button className="btn btn-primary" disabled={busy} onClick={async () => {
      setBusy(true);
      try {
        const blob = await makeWrapped(getData());
        const file = new File([blob], 'spotizer-wrapped.png', { type: 'image/png' });
        if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'Mon Spotizer' }); setBusy(false); return; } catch (e) { /* annulé : téléchargement */ } }
        const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'spotizer-wrapped.png'; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
        toast('Image Wrapped téléchargée', '🖼️');
      } catch (e) { toast('Impossible de créer l\'image', '⚠️'); }
      setBusy(false);
    }}>{busy ? '…' : '🖼️ Mon Wrapped (image)'}</button>
  );
};
