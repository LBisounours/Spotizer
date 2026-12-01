// Titres likés, recherches récentes, réglages, sauvegarde complète
import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { loadJSON, saveJSON } from '../utils_storage';

const LibraryContext = createContext(null);

export const DEFAULT_SETTINGS = {
  autoplaySimilar: true, // enchaîne des titres similaires quand la file est terminée
  ducking: true,         // baisse la musique pendant un son du soundboard
  duckLevel: 0.3,        // volume de la musique pendant un son (30 %)
  compact: false,        // listes plus denses
  reduceMotion: false,   // coupe les animations
  playerBackdrop: true,  // pochette floue en fond du lecteur
  viewMode: 'list',      // 'list' | 'grid' dans les collections
  sidebarHidden: false,  // menu de gauche replié (PC)
  sortMode: 'default',   // dernier tri choisi dans les listes
  oled: false,           // noir pur (économise la batterie sur écran OLED)
  dynamicColor: true,    // les couleurs du lecteur suivent la pochette
  vinyl: true,           // pochette « vinyle » qui tourne en plein écran
  wakeLock: true,        // garde l'écran allumé pendant la lecture (mobile)
  haptics: true,         // petites vibrations au toucher (mobile)
  autoDownloadLikes: false, // télécharge automatiquement les titres likés
  dmcaSafe: true,        // mode sans droits : ignore les titres marqués 🚫
  shortcuts: {},         // raccourcis clavier personnalisés { action: 'Ctrl+KeyM' }
  hoverPreview: true,    // aperçu de 15 s au survol (PC)
  textScale: 100,        // taille d'affichage en %
  cardSize: 'm',         // taille des cartes : s | m | l
  hideCols: [],          // colonnes masquées en liste : genre, plays, duration, album
  seasonalTheme: true,   // thème automatique selon la saison
  smartOffline: false,   // télécharge les favoris en Wi-Fi
  smartOfflineCount: 20, // nombre de titres téléchargés automatiquement
  autoBackup: false,     // télécharge une sauvegarde chaque semaine
  backupReminder: true,  // rappel de sauvegarde
  spectrum: true,        // spectre audio en plein écran
  swipeGestures: true,   // balayer une ligne : like / file d'attente
  overlayStyle: 'classic',
  overlayNext: false,
  twitchChannel: 'le_bisounours_',
  twitchLogin: '',        // pseudo du compte qui envoie les messages (vide = identique à la chaîne)
  twitchToken: '',        // jeton OAuth (jamais inclus dans les sauvegardes)
  twitchAuto: true,       // connexion automatique au chat
  relayRoom: ''           // identifiant privé de liaison OBS
};

const BACKUP_EXCLUDED = ['spotizer-session', 'spotizer-now-playing'];
const isBackupKey = (k) =>
  (k.startsWith('spotizer-') || k === 'deezer-playlists') && !BACKUP_EXCLUDED.includes(k);

export const LibraryProvider = ({ children }) => {
  const [likedIds, setLikedIds] = useState(() => {
    const saved = loadJSON('spotizer-likes', []);
    return Array.isArray(saved) ? saved : [];
  });
  const [recentSearches, setRecentSearches] = useState(() => {
    const saved = loadJSON('spotizer-recent-searches', []);
    return Array.isArray(saved) ? saved : [];
  });
  const [settings, setSettings] = useState(() => ({
    ...DEFAULT_SETTINGS,
    ...(loadJSON('spotizer-settings', {}) || {})
  }));

  useEffect(() => { saveJSON('spotizer-likes', likedIds); }, [likedIds]);
  useEffect(() => { saveJSON('spotizer-recent-searches', recentSearches); }, [recentSearches]);
  useEffect(() => { saveJSON('spotizer-settings', settings); }, [settings]);

  const isLiked = useCallback((id) => likedIds.includes(id), [likedIds]);

  const toggleLike = useCallback((id) => {
    setLikedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [id, ...prev]));
  }, []);

  const addRecentSearch = useCallback((query) => {
    const q = (query || '').trim();
    if (q.length < 2) return;
    setRecentSearches((prev) => [q, ...prev.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 8));
  }, []);

  const removeRecentSearch = useCallback((query) => {
    setRecentSearches((prev) => prev.filter((x) => x !== query));
  }, []);

  const clearRecentSearches = useCallback(() => setRecentSearches([]), []);

  const updateSetting = useCallback((key, value) => {
    setSettings((prev) => ({ ...prev, [key]: value }));
  }, []);

  // Sauvegarde complète (playlists, likes, stats, soundboards, réglages...) en un fichier JSON
  const exportAll = useCallback(() => {
    const data = {};
    Object.keys(localStorage).filter(isBackupKey).forEach((k) => { data[k] = localStorage.getItem(k); });
    try { // secrets exclus de la sauvegarde
      const st = JSON.parse(data['spotizer-settings'] || '{}'); delete st.twitchToken; delete st.relayRoom;
      data['spotizer-settings'] = JSON.stringify(st);
    } catch (e) { /* ignore */ }
    const payload = { app: 'spotizer', version: 1, exportedAt: new Date().toISOString(), data };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `spotizer-sauvegarde-${new Date().toISOString().split('T')[0]}.json`;
    link.click();
    URL.revokeObjectURL(url);
    try { localStorage.setItem('spotizer-last-backup', new Date().toISOString()); } catch (e) {}
    return Object.keys(data).length;
  }, []);

  // Restaure une sauvegarde. Retourne le nombre d'éléments restaurés (lance une erreur si le fichier est invalide)
  const importAll = useCallback((text) => {
    const parsed = JSON.parse(text);
    if (!parsed || parsed.app !== 'spotizer' || typeof parsed.data !== 'object') {
      throw new Error('Format invalide');
    }
    let keep = {};
    try { const cur = JSON.parse(localStorage.getItem('spotizer-settings') || '{}'); keep = { twitchToken: cur.twitchToken, relayRoom: cur.relayRoom }; } catch (e) { /* ignore */ }
    let count = 0;
    Object.entries(parsed.data).forEach(([k, v]) => {
      if (isBackupKey(k) && typeof v === 'string') {
        let val = v;
        if (k === 'spotizer-settings') { try { val = JSON.stringify({ ...JSON.parse(v), ...Object.fromEntries(Object.entries(keep).filter(([, x]) => x)) }); } catch (e) { /* ignore */ } }
        localStorage.setItem(k, val);
        count += 1;
      }
    });
    return count;
  }, []);

  const value = useMemo(() => ({
    likedIds, isLiked, toggleLike,
    recentSearches, addRecentSearch, removeRecentSearch, clearRecentSearches,
    settings, updateSetting,
    exportAll, importAll
  }), [likedIds, isLiked, toggleLike, recentSearches, addRecentSearch, removeRecentSearch,
    clearRecentSearches, settings, updateSetting, exportAll, importAll]);

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
};

export const useLibrary = () => {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used within a LibraryProvider');
  return ctx;
};
