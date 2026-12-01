import React, { useEffect, useRef } from 'react';
import { getAnalyser } from '../audioGraph';

// Visualiseur de spectre (barres) dessiné sur un canvas
const Spectrum = ({ audio, color, playing }) => {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return undefined;
    const c = cv.getContext('2d');
    let raf; let an = null; let t0 = 0;
    const draw = (t) => {
      raf = requestAnimationFrame(draw);
      const w = cv.width; const h = cv.height;
      c.clearRect(0, 0, w, h);
      if (!an && audio) an = getAnalyser(audio);
      const n = 40; const bw = w / n;
      let data = null;
      if (an) { data = new Uint8Array(an.frequencyBinCount); an.getByteFrequencyData(data); }
      c.fillStyle = color;
      for (let i = 0; i < n; i++) {
        // sans analyseur : animation décorative douce
        const v = data ? data[Math.floor((i / n) * data.length * 0.8)] / 255 : (playing ? (0.25 + 0.2 * Math.sin(t / 260 + i * 0.7) + 0.15 * Math.sin(t / 140 + i * 1.3)) : 0.05);
        const bh = Math.max(3, v * h);
        c.globalAlpha = 0.35 + v * 0.65;
        c.fillRect(i * bw + 2, h - bh, bw - 4, bh);
      }
      t0 = t;
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [audio, color, playing]);
  return <canvas ref={ref} className="np-spectrum" width="640" height="90" />;
};
export default Spectrum;
