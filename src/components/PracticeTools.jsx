import React from 'react';
import {Icon} from '../Icons';
export function PracticeTools({onSettings, onNewGame, onStats, onExplorer, count, exam}) {
  return <div className="practice-tools">
    <span className="country-count"><Icon name="globe" size={18}/>{count} countries</span>
    <div className="utility-actions">
      <button type="button" className="new-game-nav" aria-label="New game" title="New game" onClick={onNewGame}><Icon name="game" size={18}/><span>New Game</span></button>
      <button type="button" aria-label="Statistics" title="Statistics" disabled={exam} onClick={onStats}><Icon name="stats" size={18}/></button>
      <button type="button" aria-label="Country explorer" title="Country explorer" disabled={exam} onClick={onExplorer}><Icon name="book" size={18}/></button>
      <button type="button" aria-label="Settings" title="Settings" onClick={onSettings}><Icon name="settings" size={18}/></button>
    </div>
  </div>;
}

