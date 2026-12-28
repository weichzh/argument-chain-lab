import React, { useState } from 'react';
import { fieldReferences } from '../data/fieldReferences.js';
import { referenceReadings } from '../data/referenceReadings.js';
import { referenceKinds, schools } from '../data/surveySchools.js';
import { byCase, byTopic } from '../lib/surveyBank.js';
import { probes } from '../lib/surveyProbes.js';

const references = [...schools, ...fieldReferences].sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
const describe = core => Object.entries(core).map(([id, side]) => byTopic.get(id).poles[side === 'a' ? 0 : 1]).join(' · ');
const probeAnswer = ([key, choice]) => probes[key][choice];

function conditions(school) {
  const lines = [];
  if (school.core.power === 'b') {
    lines.push('支持「' + byCase.get('power.1').short + '」，不支持「' + byCase.get('power.2').short + '」。');
  }
  for (const id of [school.requires, school.prerequisite].filter(Boolean)) lines.push('支持「' + byCase.get(id).short + '」。');
  if (school.probe) lines.push('追问时的判断是“' + probeAnswer(school.probe) + '”。');
  if (school.excludes) lines.push('如果追问时明确表示“' + probeAnswer(school.excludes) + '”，就排除这一参照。');
  if (school.reason) {
    const { topic, choice, test, answer } = school.reason;
    const { action, stress } = byTopic.get(topic);
    const situation = stress[school.core[topic]];
    const reason = choice === 'principle' ? situation.principle : situation.effect;
    const change = test === 'cost' ? situation.costCondition : situation.effectCondition;
    lines.push('理由包括“' + reason + '”。当' + change + '时，' + (answer === 'yes' ? '支持' : '不支持') + '「' + action + '」。');
  }
  if (school.confirmation === 'required') lines.push('确认条件相同时都应按同一原则处理。');
  if (school.confirmation === 'condition') lines.push('确认这项条件解释了自己的选择。');
  if (school.confirmation === 'nonviolence') lines.push('即使用武力更可能阻止强迁，仍坚持非暴力。');
  return lines;
}

export default function ReferenceGuide() {
  const [name, choose] = useState('混合经济');
  const school = references.find(row => row.name === name);
  const detail = conditions(school);
  const reading = referenceReadings.get(name);
  return <figure className="method-example reference-guide">
    <figcaption>
      <label htmlFor="reference-name">查阅参照</label>
      <select id="reference-name" value={name} onChange={event => choose(event.target.value)}>
        {Object.entries(referenceKinds).map(([kind, label]) => <optgroup key={kind} label={label}>
          {references.filter(row => row.kind === kind).map(row => <option key={row.name}>{row.name}</option>)}
        </optgroup>)}
      </select>
    </figcaption>
    <div aria-live="polite" aria-atomic="true">
      <p className="method-note">{referenceKinds[school.kind]}{school.scope && ' · ' + school.scope}</p>
      <p>{school.idea}</p>
      <dl className="method-argument">
        <div><dt>核心主张</dt><dd>{describe(school.core)}</dd></div>
        {school.otherBasis && <div><dt>另一组依据</dt><dd>{describe(school.otherBasis.core)}</dd></div>}
        {!!detail.length && <div><dt>区分条件</dt><dd>{detail.join('')}</dd></div>}
        {school.alternative && <div><dt>另一种情形</dt><dd>{school.alternative.idea}需要确认职工合作社控股适用于同类情形，还要核对是否同时反对公共基金控股、私人投资者控股和家族独资。</dd></div>}
        {!!Object.keys(school.related).length && <div><dt>相关主张</dt><dd>{describe(school.related)}</dd></div>}
      </dl>
      <p className="method-note">延伸阅读　<a className="method-source" href={reading.href} target="_blank" rel="noreferrer">{reading.title}</a></p>
    </div>
  </figure>;
}
