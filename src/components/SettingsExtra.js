import React, { useState } from 'react';
import { useLibrary } from '../contexts/LibraryContext';
import { useOrganize } from '../contexts/OrganizeContext';
import { SHORTCUT_ACTIONS, eventToCombo, prettyCombo } from '../hooks/useCustomShortcuts';

const Switch = ({ checked, onChange, label, hint }) => (
  <label className="setting-row">
    <span className="setting-text"><strong>{label}</strong>{hint && <small>{hint}</small>}</span>
    <span className="switch"><input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} /><span className="switch-slider" /></span>
  </label>
);

const COLS = [['genre', 'Genre'], ['plays', 'Nb d\'écoutes'], ['duration', 'Durée']];

// Réglages ajoutés en v4 (affichage, stream, sauvegarde, raccourcis…)
const SettingsExtra = () => {
  const { settings, updateSetting } = useLibrary();
  const org = useOrganize();
  const [capturing, setCapturing] = useState(null);
  const hide = settings.hideCols || [];
  const setShortcut = (id, combo) => updateSetting('shortcuts', { ...(settings.shortcuts || {}), [id]: combo });
  let lastIso = null; try { lastIso = localStorage.getItem('spotizer-last-backup'); } catch (e) {}
  const last = lastIso ? new Date(lastIso).toLocaleDateString('fr-FR') : 'jamais';
  return (
    <>
      <div className="settings-section">
        <h2 className="section-title">🖥️ Affichage</h2>
        <div className="setting-row"><span className="setting-text"><strong>Taille d'affichage</strong><small>{settings.textScale} %</small></span>
          <input type="range" min="80" max="140" step="5" value={settings.textScale} onChange={(e) => updateSetting('textScale', Number(e.target.value))} aria-label="Taille d'affichage" /></div>
        <div className="setting-row"><span className="setting-text"><strong>Taille des cartes</strong></span>
          <select className="form-input" value={settings.cardSize} onChange={(e) => updateSetting('cardSize', e.target.value)}><option value="s">Petites</option><option value="m">Moyennes</option><option value="l">Grandes</option></select></div>
        <div className="setting-row"><span className="setting-text"><strong>Colonnes affichées (listes)</strong><small>Décoche pour masquer</small></span>
          <span className="org-chips">{COLS.map(([k, l]) => <label key={k} className="chip"><input type="checkbox" checked={!hide.includes(k)} onChange={(e) => updateSetting('hideCols', e.target.checked ? hide.filter((x) => x !== k) : [...hide, k])} /> {l}</label>)}</span></div>
        <Switch checked={settings.seasonalTheme} onChange={(v) => updateSetting('seasonalTheme', v)} label="Thème saisonnier automatique" hint="Noël, Halloween, Saint-Valentin, été… selon la date" />
        <Switch checked={settings.hoverPreview} onChange={(v) => updateSetting('hoverPreview', v)} label="Aperçu de 15 s au survol (PC)" hint="Survole un titre ~1 s pour l'écouter sans lancer la lecture" />
        <Switch checked={settings.swipeGestures} onChange={(v) => updateSetting('swipeGestures', v)} label="Gestes sur mobile" hint="Glisser un titre → droite : liker • gauche : file d'attente" />
        <Switch checked={settings.spectrum} onChange={(v) => updateSetting('spectrum', v)} label="Spectre audio (plein écran)" hint="Visualiseur animé (titres téléchargés ou sur le même site)" />
      </div>

      <div className="settings-section">
        <h2 className="section-title">🛡️ Stream</h2>
        <Switch checked={settings.dmcaSafe} onChange={(v) => updateSetting('dmcaSafe', v)} label="Mode DMCA-safe" hint={`Les titres marqués 🚫 (${org.dmca.length}) sont ignorés à la lecture`} />
        <p className="muted small">Marque un titre via le menu ⋯ → « Marquer DMCA ». Le chat, les votes et l'overlay se règlent dans la page 📡 Stream.</p>
      </div>

      <div className="settings-section">
        <h2 className="section-title">💾 Sauvegarde & hors-ligne</h2>
        <Switch checked={settings.backupReminder} onChange={(v) => updateSetting('backupReminder', v)} label="Rappel de sauvegarde" hint={`Dernière sauvegarde : ${last}. Rappel après 14 jours.`} />
        <Switch checked={settings.autoBackup} onChange={(v) => updateSetting('autoBackup', v)} label="Sauvegarde automatique hebdomadaire" hint="Télécharge un fichier de sauvegarde une fois par semaine à l'ouverture du site" />
        <Switch checked={settings.smartOffline} onChange={(v) => updateSetting('smartOffline', v)} label="Hors-ligne intelligent" hint="En Wi-Fi, télécharge tes titres les plus écoutés / likés" />
        {settings.smartOffline && <div className="setting-row"><span className="setting-text"><strong>Nombre de titres</strong><small>{settings.smartOfflineCount}</small></span>
          <input type="range" min="5" max="80" step="5" value={settings.smartOfflineCount} onChange={(e) => updateSetting('smartOfflineCount', Number(e.target.value))} /></div>}
      </div>

      <div className="settings-section">
        <h2 className="section-title">⌨️ Raccourcis personnalisés</h2>
        <p className="muted small">Clique sur un raccourci puis appuie sur la combinaison voulue (Échap = annuler, Retour arrière = effacer). Les raccourcis de base restent actifs.</p>
        {SHORTCUT_ACTIONS.map((a) => {
          const cur = (settings.shortcuts || {})[a.id] ?? a.def;
          return (
            <div className="setting-row" key={a.id}>
              <span className="setting-text"><strong>{a.label}</strong></span>
              <button className="btn btn-secondary" data-capture="1"
                onClick={() => setCapturing(a.id)}
                onKeyDown={(e) => {
                  if (capturing !== a.id) return;
                  e.preventDefault(); e.stopPropagation();
                  if (e.code === 'Escape') { setCapturing(null); return; }
                  if (e.code === 'Backspace') { setShortcut(a.id, ''); setCapturing(null); return; }
                  const c = eventToCombo(e); if (c) { setShortcut(a.id, c); setCapturing(null); }
                }}
                onBlur={() => setCapturing((c) => (c === a.id ? null : c))}>
                {capturing === a.id ? 'Appuie sur une touche…' : prettyCombo(cur)}
              </button>
            </div>
          );
        })}
        <button className="btn btn-secondary" onClick={() => updateSetting('shortcuts', {})}>↺ Rétablir par défaut</button>
      </div>
    </>
  );
};
export default SettingsExtra;
