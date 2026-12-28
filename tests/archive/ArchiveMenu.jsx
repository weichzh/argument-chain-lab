import React, { useState } from 'react';
import { ListChecks, RotateCcw } from 'lucide-react';
import { readStanceTest } from '../../src/lib/stanceTest.js';

export default function ArchiveMenu({ test, dispatch, controls, onSkill }) {
  const [resetArmed, setResetArmed] = useState(false);
  const finished = test && !readStanceTest(test).next;
  const started = test?.answers.length > 0;
  const send = type => () => dispatch({ type });
  return <main className="survey-article">
    <h1>政治立场测试</h1>
    <div className="button-row">
      <button className="button secondary" type="button" onClick={send(finished ? 'SHOW_STANCE_REPORT' : 'OPEN_STANCE')}>
        {finished ? '查看立场测试结果' : started ? '继续立场测试' : '开始立场测试'}
      </button>
      {started && !finished && <button className="button quiet" type="button" onClick={send('SHOW_STANCE_REPORT')}>先看结果</button>}
    </div>
    <h2>逐题论证</h2>
    <div className="button-row">
      <button className="button secondary" type="button" onClick={send('START')}>{controls.hasSavedProgress ? '继续答题' : '开始答题'}</button>
      <button className="button quiet" type="button" onClick={send('OPEN_OVERVIEW')}><ListChecks size={17} />题目列表</button>
      {controls.hasSavedProgress && <button className="button quiet" type="button" onClick={resetArmed ? controls.resetPolicies : () => setResetArmed(true)}>
        <RotateCcw size={16} />{resetArmed ? '确认重新开始' : '重新开始'}
      </button>}
      {resetArmed && <button className="button quiet" type="button" onClick={() => setResetArmed(false)}>取消</button>}
    </div>
    {resetArmed && <p role="alert">确认后清除逐题论证的进度和草稿，保留两版立场测试。</p>}
    <button type="button" onClick={onSkill}>访谈 Skill</button>
  </main>;
}
