import { verifyCatalogChanges } from './lib/survey/catalog-changes.mjs';
import { verifyLocalStates } from './lib/survey/local-states.mjs';
import { verifyOpening } from './lib/survey/opening.mjs';
import { verifyPressure } from './lib/survey/pressure-states.mjs';
import { verifySessions } from './lib/survey/session-states.mjs';

const catalog = verifyCatalogChanges();
const opening = verifyOpening();
const { totals: local, entries } = verifyLocalStates();
const pressure = verifyPressure(entries);
const sessions = verifySessions();
const results = { catalog, opening, local, pressure, sessions };

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(results));
} else {
  console.log('题库变更验证通过。拒绝 ' + catalog.invalid + ' 种错误改动，保留重排和补充题目后的原有题号。');
  console.log('初答验证通过。' + opening.orders + ' 种首轮选法，' + opening.paths + ' 条议题内路径，' + opening.pairs + ' 种配对结果。');
  console.log('单议题验证通过。' + local.states + ' 种状态，' + local.targets + ' 次未答题检查，其中 ' + local.predictions + ' 次允许推测。');
  console.log('追问验证通过。' + pressure.roots + ' 类入口，' + pressure.paths + ' 条结束路径及其分享摘要，' + pressure.facts + ' 个补充事实。');
  console.log('暂停与恢复验证通过。' + sessions.edits + ' 次改答，' + sessions.reveals + ' 次核对后继续或结束。');
}
