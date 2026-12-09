import React from 'react';
import {SessionReview} from './LearningInsights';
import countries from '../countries.json';
import {quizResult,readGameResults,bestResult} from '../engine/game-results';

export function Completion({session,epoch,limit,onRetry,onShare,onRestart,onLeave,onPair}){
  const {settings,kind,sessionResults:totals,examResults:results,visited,opponentScore}=session;
  const exam=settings.practice==='exam', challenge=kind==='challenge';
  const result=quizResult(session),previous=result?bestResult(readGameResults(epoch,countries),'quiz',result.group):null;
  if(settings.clue==='study')return <section className="answer-card completion-card"><h2>Study complete</h2><p>{visited.length} of {limit} countries viewed. No quiz scores were recorded.</p><button className="submit" onClick={onRestart}>Start again</button></section>;
  return <section className="answer-card completion-card">
    <h2>{challenge?'Challenge results':kind==='retry'?'Retry results':kind==='pair'?'Pair practice results':kind==='focus'?'Focused practice results':exam?'Exam results':kind==='daily'?'Daily practice complete':'Session finished'}</h2>
    <p>{visited.length} of {limit} countries attempted. {totals.correct} answered correctly, {totals.skip} skipped{exam||['locate','worldlocate','progressive'].includes(settings.clue)?', '+totals.wrong+' incorrect':''}{!exam?', '+totals.reveal+' revealed':''}.</p>
    {result&&<div className="result-summary"><span>Unassisted answers <strong>{result.correct}/{result.total}</strong></span><span>Personal best <strong>{Math.max(result.correct,previous?.correct??0)}/{result.total}</strong></span><span>Needs review <strong>{result.mistakes}</strong></span></div>}
    {exam&&<><strong className="exam-score">{challenge?totals.correct+'/10':Math.round(100*totals.correct/limit)+'%'}</strong>
      {challenge&&opponentScore!=null&&<p>You scored {totals.correct}/10. Your challenger scored {opponentScore}/10. {totals.correct===opponentScore?'It’s a tie.':totals.correct>opponentScore?'You beat their score.':'They won this round.'}</p>}
      <ul className="stats-list">{results.map(r=><li key={r.id}><span>{r.name}<small>{r.answer}</small></span><span>{r.outcome==='correct'?'Correct':r.outcome==='skip'?'Skipped':'Incorrect'}</span></li>)}</ul></>}
    <SessionReview results={results} clue={settings.clue} onReview={onRetry} onPair={onPair}/>
    <div className="challenge-actions"><button className="submit" onClick={onRestart}>Start again</button>
      {!['pair','focus'].includes(kind)&&<button className="hint-button" onClick={onShare}>Challenge someone</button>}
      {kind&&<button className="hint-button" onClick={onLeave}>Back to regular practice</button>}
    </div>
  </section>;
}
