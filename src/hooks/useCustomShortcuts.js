import { useEffect, useRef } from 'react';

export const SHORTCUT_ACTIONS = [
  { id: 'panic', label: '🚨 Bouton panique', def: 'Ctrl+Shift+KeyP' },
  { id: 'palette', label: '🔎 Palette de commandes', def: 'Ctrl+KeyP' },
  { id: 'playpause', label: '⏯️ Lecture / pause', def: '' },
  { id: 'next', label: '⏭️ Suivant', def: '' },
  { id: 'prev', label: '⏮️ Précédent', def: '' },
  { id: 'like', label: '💜 Liker', def: '' },
  { id: 'mute', label: '🔇 Muet', def: '' },
  { id: 'fullscreen', label: '⛶ Plein écran', def: '' },
  { id: 'queue', label: '📋 File d\'attente', def: '' },
  { id: 'stream', label: '📡 Page Stream', def: '' },
  { id: 'mini', label: '🪟 Mini-lecteur', def: '' }
];

export const eventToCombo = (e) => {
  if (['ControlLeft', 'ControlRight', 'ShiftLeft', 'ShiftRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'].includes(e.code)) return null;
  return [(e.ctrlKey || e.metaKey) && 'Ctrl', e.shiftKey && 'Shift', e.altKey && 'Alt', e.code].filter(Boolean).join('+');
};
export const prettyCombo = (c) => (c || '—').replace('Key', '').replace('Digit', '').replace('Arrow', '→ ').replace('Ctrl', 'Ctrl');

// Raccourcis personnalisés (en plus des raccourcis de base, qui restent actifs)
export default function useCustomShortcuts(custom, actions) {
  const ref = useRef({ custom, actions });
  ref.current = { custom, actions };
  useEffect(() => {
    const onKey = (e) => {
      if (e.target.dataset?.capture) return; // en train de choisir un raccourci
      const combo = eventToCombo(e); if (!combo) return;
      const { custom: c, actions: a } = ref.current;
      const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName) || e.target.isContentEditable;
      const hit = SHORTCUT_ACTIONS.find((s) => (c?.[s.id] ?? s.def) === combo);
      if (!hit || !a[hit.id]) return;
      if (typing && !combo.includes('Ctrl')) return;
      e.preventDefault(); e.stopImmediatePropagation();
      a[hit.id]();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);
}
