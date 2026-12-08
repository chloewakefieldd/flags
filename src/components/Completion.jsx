import React from 'react';
import {SessionReview} from './LearningInsights';

export function Completion({session,limit,onRetry,onShare,onRestart,onLeave}){
  const {settings,kind,sessionResults:totals,examResults:results,visited,opponentScore}=session;
  const exam=settings.practice==='exam', challenge=kind==='challenge';
  return <section className="answer-card completion-card">
    <h2>{challenge?'Challenge results':kind==='retry'?'Retry results':exam?'Exam results':kind==='daily'?'Daily practice complete':'Session finished'}</h2>
    <p>{visited.length} of {limit} countries attempted. {totals.correct} answered correctly, {totals.skip} skipped{exam||settings.clue==='locate'?', '+totals.wrong+' incorrect':''}{!exam?', '+totals.reveal+' revealed':''}.</p>
    {exam&&<><strong className="exam-score">{challenge?totals.correct+'/10':Math.round(100*totals.correct/limit)+'%'}</strong>
      {challenge&&opponentScore!=null&&<p>You scored {totals.correct}/10. Your challenger scored {opponentScore}/10. {totals.correct===opponentScore?'It’s a tie.':totals.correct>opponentScore?'You beat their score.':'They won this round.'}</p>}
      <ul className="stats-list">{results.map(r=><li key={r.id}><span>{r.name}<small>{r.answer}</small></span><span>{r.outcome==='correct'?'Correct':r.outcome==='skip'?'Skipped':'Incorrect'}</span></li>)}</ul></>}
    <SessionReview results={results} clue={settings.clue} onReview={onRetry}/>
    <div className="challenge-actions"><button className="submit" onClick={onRestart}>Start again</button>
      <button className="hint-button" onClick={onShare}>Challenge someone</button>
      {kind&&<button className="hint-button" onClick={onLeave}>Back to regular practice</button>}
    </div>
  </section>;
}
