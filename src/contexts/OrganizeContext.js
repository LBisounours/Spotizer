// Organisation : dossiers, épingles, options de playlist, corbeille, playlists intelligentes,
// notes/tags des titres, titres « DMCA », progression (défis, succès), sauvegarde.
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { loadJSON, saveJSON } from '../utils_storage';

const KEY = 'spotizer-organize';
const TRASH_DAYS = 30;
const DAY = 86400000;

const EMPTY = {
  folders: [], folderOf: {}, pinned: [], plOpts: {}, trash: [], smart: [],
  meta: {}, dmca: [], badges: {}, backup: { last: null }, progress: {}
};

const OrganizeContext = createContext(null);
export const useOrganize = () => useContext(OrganizeContext);

const uid = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const OrganizeProvider = ({ children }) => {
  const [data, setData] = useState(() => {
    const saved = loadJSON(KEY, null) || {};
    const d = { ...EMPTY, ...saved };
    d.trash = (d.trash || []).filter((t) => Date.now() - t.at < TRASH_DAYS * DAY); // purge > 30 jours
    return d;
  });
  const timer = useRef(null);
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => saveJSON(KEY, data), 250);
    return () => clearTimeout(timer.current);
  }, [data]);

  const patch = useCallback((fn) => setData((d) => ({ ...d, ...fn(d) })), []);

  // ---- Dossiers
  const createFolder = useCallback((name) => {
    const id = uid();
    patch((d) => ({ folders: [...d.folders, { id, name: name.trim() || 'Dossier', open: true }] }));
    return id;
  }, [patch]);
  const renameFolder = useCallback((id, name) => patch((d) => ({ folders: d.folders.map((f) => (f.id === id ? { ...f, name } : f)) })), [patch]);
  const toggleFolder = useCallback((id) => patch((d) => ({ folders: d.folders.map((f) => (f.id === id ? { ...f, open: !f.open } : f)) })), [patch]);
  const deleteFolder = useCallback((id) => patch((d) => {
    const folderOf = { ...d.folderOf };
    Object.keys(folderOf).forEach((k) => { if (folderOf[k] === id) delete folderOf[k]; });
    return { folders: d.folders.filter((f) => f.id !== id), folderOf };
  }), [patch]);
  const setFolder = useCallback((plId, folderId) => patch((d) => {
    const folderOf = { ...d.folderOf };
    if (folderId) folderOf[plId] = folderId; else delete folderOf[plId];
    return { folderOf };
  }), [patch]);

  // ---- Épingles
  const togglePin = useCallback((plId) => patch((d) => ({
    pinned: d.pinned.includes(plId) ? d.pinned.filter((x) => x !== plId) : [...d.pinned, plId]
  })), [patch]);

  // ---- Options de playlist (mosaïque, ordre fixe, intro / outro)
  const setPlOpt = useCallback((plId, opt) => patch((d) => ({ plOpts: { ...d.plOpts, [plId]: { ...(d.plOpts[plId] || {}), ...opt } } })), [patch]);

  // ---- Corbeille (30 jours)
  const trashPlaylist = useCallback((pl, index) => patch((d) => ({ trash: [{ pl, at: Date.now(), index }, ...d.trash.filter((t) => t.pl.id !== pl.id)] })), [patch]);
  const untrash = useCallback((plId) => patch((d) => ({ trash: d.trash.filter((t) => t.pl.id !== plId) })), [patch]);
  const emptyTrash = useCallback(() => patch(() => ({ trash: [] })), [patch]);

  // ---- Playlists intelligentes
  const saveSmart = useCallback((sp) => {
    const id = sp.id || uid();
    patch((d) => ({ smart: d.smart.some((s) => s.id === id) ? d.smart.map((s) => (s.id === id ? { ...s, ...sp, id } : s)) : [...d.smart, { ...sp, id }] }));
    return id;
  }, [patch]);
  const deleteSmart = useCallback((id) => patch((d) => ({ smart: d.smart.filter((s) => s.id !== id) })), [patch]);

  // ---- Notes et tags
  const setMeta = useCallback((trackId, m) => patch((d) => {
    const meta = { ...d.meta };
    const note = (m.note || '').trim();
    const tags = [...new Set((m.tags || []).map((t) => t.trim().toLowerCase()).filter(Boolean))];
    if (!note && !tags.length) delete meta[trackId]; else meta[trackId] = { note, tags };
    return { meta };
  }), [patch]);
  const allTags = useMemo(() => {
    const c = {};
    Object.values(data.meta).forEach((m) => (m.tags || []).forEach((t) => { c[t] = (c[t] || 0) + 1; }));
    return Object.entries(c).sort((a, b) => b[1] - a[1]).map(([t]) => t);
  }, [data.meta]);

  // ---- DMCA
  const dmcaSet = useMemo(() => new Set(data.dmca), [data.dmca]);
  const setDmca = useCallback((ids, flag) => patch((d) => {
    const s = new Set(d.dmca);
    ids.forEach((id) => (flag ? s.add(id) : s.delete(id)));
    return { dmca: [...s] };
  }), [patch]);

  // ---- Succès / progression / sauvegarde
  const unlockBadge = useCallback((id) => patch((d) => (d.badges[id] ? {} : { badges: { ...d.badges, [id]: new Date().toISOString() } })), [patch]);
  const setProgress = useCallback((fn) => patch((d) => ({ progress: fn(d.progress || {}) })), [patch]);
  const markBackup = useCallback(() => patch(() => ({ backup: { last: new Date().toISOString() } })), [patch]);

  const value = useMemo(() => ({
    ...data, dmcaSet, allTags,
    createFolder, renameFolder, toggleFolder, deleteFolder, setFolder,
    togglePin, setPlOpt, trashPlaylist, untrash, emptyTrash,
    saveSmart, deleteSmart, setMeta, setDmca, isDmca: (id) => dmcaSet.has(id),
    unlockBadge, setProgress, markBackup
  }), [data, dmcaSet, allTags, createFolder, renameFolder, toggleFolder, deleteFolder, setFolder,
    togglePin, setPlOpt, trashPlaylist, untrash, emptyTrash, saveSmart, deleteSmart, setMeta, setDmca,
    unlockBadge, setProgress, markBackup]);

  return <OrganizeContext.Provider value={value}>{children}</OrganizeContext.Provider>;
};
