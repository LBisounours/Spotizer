import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';

const Ctx = createContext(null);
export const useSelection = () => useContext(Ctx);

// Sélection multiple de titres (cases à cocher + barre d'actions groupées)
export const SelectionProvider = ({ children }) => {
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState(() => new Map());
  const toggle = useCallback((track) => setSelected((m) => {
    const n = new Map(m);
    if (n.has(track.id)) n.delete(track.id); else n.set(track.id, track);
    return n;
  }), []);
  const addMany = useCallback((list) => setSelected((m) => { const n = new Map(m); list.forEach((t) => n.set(t.id, t)); return n; }), []);
  const clear = useCallback(() => { setSelected(new Map()); setSelecting(false); }, []);
  const value = useMemo(() => ({ selecting, setSelecting, selected, toggle, addMany, clear, list: [...selected.values()] }), [selecting, selected, toggle, addMany, clear]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
};
