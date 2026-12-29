import { verifyCatalogChanges } from './lib/survey/catalog-changes.mjs';
import { verifyCoverageRegressions } from './lib/survey/coverage-regressions.mjs';
import { verifyDirect } from './lib/survey/direct.mjs';
import { verifyInquiries } from './lib/survey/inquiry-states.mjs';
import { verifyInquiryRevisions } from './lib/survey/inquiry-revisions.mjs';
import { verifyInquirySessions } from './lib/survey/inquiry-sessions.mjs';
import { verifyLocalStates } from './lib/survey/local-states.mjs';
import { verifyOpening } from './lib/survey/opening.mjs';
import { verifyPressure } from './lib/survey/pressure-states.mjs';
import { verifySessions } from './lib/survey/session-states.mjs';

const catalog = verifyCatalogChanges();
const direct = verifyDirect();
const coverage = verifyCoverageRegressions();
const opening = verifyOpening();
const { totals: local, entries } = verifyLocalStates();
const pressure = verifyPressure(entries);
const inquiries = verifyInquiries();
const inquirySessions = verifyInquirySessions();
const revisions = verifyInquiryRevisions();
const sessions = verifySessions();
const results = { catalog, direct, coverage, opening, local, pressure, inquiries, inquirySessions, revisions, sessions };

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(results));
} else {
  console.log('题库变更验证通过。拒绝 ' + catalog.invalid + ' 种错误改动，保留重排和补充题目后的原有题号。');
  console.log('报告回归验证通过。已检查中途补答、改答、撤回依据、不同版本的记录和 ' + coverage.comparisons + ' 组情境对照。');
  console.log('三选项初答验证通过。' + direct.topics + ' 个议题，' + direct.kinds + ' 类追问，' + direct.paths + ' 条结束路径均可导入访谈，' + direct.supplements + ' 道补答保留初答。');
  console.log('原情境初答验证通过。' + opening.orders + ' 种首轮选法，' + opening.paths + ' 条议题内路径，' + opening.pairs + ' 种配对结果。');
  console.log('单议题验证通过。' + local.states + ' 种状态，' + local.targets + ' 次未答题检查，其中 ' + local.predictions + ' 次允许推测。');
  console.log('追问验证通过。' + pressure.roots + ' 类入口，' + pressure.paths + ' 条结束路径及其分享摘要，' + pressure.facts + ' 个补充事实。');
  console.log('情境验证通过。' + inquiries.starts + ' 类入口，' + inquiries.paths + ' 条结束路径，' + inquiries.scenes + ' 个情境，' + inquiries.reasons + ' 条解释，' + inquiries.imports + ' 种访谈记录。');
  console.log('情境会话验证通过。' + inquirySessions.assumptions + ' 种条件核对，' + inquirySessions.changes + ' 种补答与改答，' + inquirySessions.covered + ' 道题可检索，拒绝 ' + inquirySessions.invalid + ' 种题库错误。');
  console.log('情境改答验证通过。' + revisions + ' 条改答与恢复路径均可继续完成。');
  const { samples, steps, topics, grids } = inquirySessions.selection;
  console.log('选题抽样通过。' + samples + ' 份答卷共完成 ' + steps + ' 步追问，涉及 ' + topics + ' 个议题、' + grids + ' 组交叉对照。');
  console.log('暂停与恢复验证通过。' + sessions.edits + ' 次改答，' + sessions.reveals + ' 次核对后继续或结束。');
}
