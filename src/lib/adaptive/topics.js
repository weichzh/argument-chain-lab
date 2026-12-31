import { offer } from './ballot.js';
import { details } from './details.js';
import { proposals, examples } from './proposals.js';
import { byTopic } from '../surveyBank.js';
import { applicable } from './prerequisites.js';

const transit = {
  public: '城市公交主要由公共机构经营。',
  private: '城市公交主要由民营企业经营。',
  cooperative: '城市公交由乘客和工作人员共同管理。',
};

const directMayor = {
  options: { b: '市长必须由市民直接选出。' },
  situation: '市长任期过半时辞职，现在要选继任者。',
};
const direct = {
  options: { a: '本地重大公共项目必须交给居民直接投票决定。' },
  situation: '这次要把公共活动场地改成卫生站。',
};
const independent = {
  options: { b: '国家间发生争端时，由本国保留决定权，不交国际机构仲裁。' },
  situation: '两国对渔场边界有争议，都认可仲裁机构的公正性。',
};

function issue(id, state) {
  if (id === 'executive' && state.gates.city !== 'yes') return [directMayor, '/direct'];
  if (id === 'referendum' && state.gates.city !== 'yes') return [direct, '/direct'];
  if (id === 'world' && state.gates.arbitration === 'no') return [independent, '/independent'];
  return [proposals[id], ''];
}

export function direction(choice) {
  if (choice === 'floor') return 'a';
  return ['a', 'b'].includes(choice) ? choice : null;
}

export function questionsFor(ask, state, id) {
  const reason = applicable(ask, state, id);
  if (reason) state.skipped.push({ id, title: byTopic.get(id).title, why: reason });
  if (reason !== '') return;
  propose(ask, state, id);
  if (id === 'market') {
    state.institutions.transit = offer(ask, {
      id, key: 'market/transit', kind: 'detail', group: 'transit',
    }, transit);
  }
}

function propose(ask, state, id) {
  const [item, variant] = issue(id, state);
  const key = id + variant;
  const scene = id === 'aid' ? '国内外两家诊所同样急需设备。' : '';
  const side = offer(ask, { id, kind: 'position', key: key + '/position', scene }, item.options);
  if (!side) return;
  if (side === 'none' && details[id] && item !== independent) {
    const extra = ask({ id, kind: 'alternative', key: key + '/alternative', statement: details[id].none });
    if (!extra) return;
    state.positions[id] = { yes: 'alternative', no: 'none', unsure: 'unsure' }[extra];
    return;
  }
  state.positions[id] = side;
  if (!direction(side)) return;
  const example = examples[id]?.[side];
  const check = ask({ id, kind: 'check', key: key + '/check/' + side,
    scene: id === 'speech' ? '这里只问能否禁止发言，职务处分另议。' : example ? '' : item.situation,
    statement: example || item.options[side] });
  if (!check) return;
  state.checks[id] = check;
  const detail = details[id]?.[side];
  if (detail && item !== independent) {
    ask({ id, kind: 'detail', key: key + '/detail/' + side, statement: detail });
  }
}
