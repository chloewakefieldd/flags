import React from 'react';
import {Icon} from '../Icons';
export function PracticeTools({onHelp, onSettings, onStats, onExplorer, count, exam}) {
  return <div className="practice-tools">
    <span className="country-count"><Icon name="globe" size={18}/>{count} countries</span>
    <div className="utility-actions">
      <button type="button" onClick={onHelp} disabled={exam} aria-label="How to play" title="How to play">
        <Icon name="help" size={18}/><span>How to play</span>
      </button>
      <button type="button" aria-label="Practice settings" title="Practice settings" onClick={onSettings}><Icon name="settings" size={18}/></button>
      <button type="button" aria-label="Statistics" title="Statistics" disabled={exam} onClick={onStats}><Icon name="stats" size={18}/></button>
      <button type="button" aria-label="Country explorer" title="Country explorer" disabled={exam} onClick={onExplorer}><Icon name="book" size={18}/></button>
    </div>
  </div>;
}

