import React from 'react';
import { dialoguePaths } from '../lib/dialogueMark.js';
import { ArrowRight, Download, FolderOpen } from 'lucide-react';

export function DialogueMark() {
  return <svg className="dialogue-mark" viewBox="0 0 124 90" aria-hidden="true">
    <path fill="currentColor" d={dialoguePaths[0]}/>
    <path fill="var(--accent)" d={dialoguePaths[1]}/>
    <circle cx="37" cy="39" r="3.4" fill="var(--sheet)"/><circle cx="87" cy="51" r="3.4" fill="var(--sheet)"/>
  </svg>;
}

export function SurveyHeader({ home, local, children }) {
  return <header className="survey-header">
    <button type="button" className="survey-home" onClick={home} aria-label="回到首页" title="回到首页"><DialogueMark /></button>
    <nav aria-label="测试操作">{children}
      {local && <button type="button" title="本地数据" aria-label="本地数据" className="survey-data" onClick={local}><FolderOpen size={18} aria-hidden="true"/></button>}
    </nav>
  </header>;
}

export default function Landing({ survey, adaptive, onAdaptive, onTest, onSkill, onMethod }) {
  const report = survey && !survey.edit && ['initial', 'result'].includes(survey.phase);
  const started = survey && Object.keys(survey.answers).length;
  return <main className="survey-homepage">
    <div className="home-center">
      <DialogueMark />
      <h1>政治立场测试</h1>
      <button className="survey-main" type="button" onClick={onTest}>
        {report ? '查看报告' : started ? '继续测试' : '开始测试'}<ArrowRight aria-hidden="true" size={21} />
      </button>
      <button className="survey-link adaptive-entry" type="button" onClick={onAdaptive}>
        {adaptive ? '回到分支问卷' : '分支问卷'}<ArrowRight aria-hidden="true" size={17} />
      </button>
      <nav aria-label="更多入口">
        <button type="button" onClick={onSkill}>访谈 Skill</button>
        <button type="button" onClick={onMethod}>完整方法论</button>
      </nav>
    </div>
  </main>;
}

export function DownloadSkill() {
  return <a className="survey-main" href="./skills/stance-interview.zip" download="stance-interview.zip"><Download size={17} aria-hidden="true" />下载访谈 Skill</a>;
}

export function SkillPage({ onTest, started }) {
  return <main className="survey-article">
    <h1>访谈 Skill</h1>
    <p className="survey-lead">挑一件让你犹豫的事，和对话助手慢慢谈。你可以从自己的经历开始。</p>
    <DownloadSkill />
    <h2>可以这样开头</h2>
    <blockquote>我觉得陌生人和朋友享有同样的权利。但如果两个人同时向我求助，我一定先帮朋友。能陪我想一想吗？</blockquote>
    <p>解压下载包，把整个 <code>stance-interview</code> 文件夹交给支持 Skill、能运行 Python 3.10 或更高版本的助手。请它使用这个 Skill，然后说出你的想法。</p>
    <p>如果已在网页答题，在报告中选择一个议题，下载单题记录交给助手。一个文件只包含这组讨论涉及的回答和原话。</p>
    <h2>一次谈一个问题</h2>
    <p>脚本把你的原话、情境、理由和停下的位置分开保存。它会检查已经谈过什么，决定下一步该换个情形、追问依据，还是转到别的主题。助手负责把这一步问得自然。</p>
    <p>你可以说“这两件事我没法比较”“这件事先到这里”，也可以明确修改原来的判断。下载包不含你的网页记录。访谈记录保存在运行脚本的设备上，发送给助手的内容由你选择。</p>
    <button className="survey-link" type="button" onClick={onTest}>{started ? '回到测试' : '试试网页测试'}<ArrowRight size={16} /></button>
  </main>;
}
