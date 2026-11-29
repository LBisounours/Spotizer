import React from 'react';
import { useLibrary } from '../contexts/LibraryContext';

// Bascule liste / vignettes — le choix est mémorisé (réglage partagé par toutes les listes)
const ViewToggle = () => {
  const { settings, updateSetting } = useLibrary();
  const mode = settings.viewMode === 'grid' ? 'grid' : 'list';
  return (
    <div className="view-toggle" role="group" aria-label="Affichage">
      <button className={mode === 'list' ? 'active' : ''} onClick={() => updateSetting('viewMode', 'list')} title="Affichage en liste" aria-label="Affichage en liste">☰</button>
      <button className={mode === 'grid' ? 'active' : ''} onClick={() => updateSetting('viewMode', 'grid')} title="Affichage en vignettes" aria-label="Affichage en vignettes">▦</button>
    </div>
  );
};

export default ViewToggle;
