import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const commit = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { encoding: 'utf8' }).trim();
if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('Cannot identify the built source revision.');
const dirty = Boolean(execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim());
const bank = readdirSync('dist/client/assets').filter(file => /^survey-bank-[\w-]+\.js$/.test(file));
if (bank.length !== 1) throw Error('需要一个独立的问卷题库文件。');
const release = {
  schema: 'argument-chain-release',
  applicationVersion: readJson('package.json').version,
  modelVersion: readJson('src/data/survey.json').version,
  modelFile: 'assets/' + bank[0],
  sourceCommit: commit,
  sourceDirty: dirty,
  modelSha256: createHash('sha256').update(readFileSync(`dist/client/assets/${bank[0]}`)).digest('hex'),
  builtAt: new Date().toISOString(),
};
writeFileSync('dist/client/release.json', `${JSON.stringify(release, null, 2)}\n`);
console.log(`Release metadata: application ${release.applicationVersion}, model ${release.modelVersion}, clean source=${!dirty}`);
