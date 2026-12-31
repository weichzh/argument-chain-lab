import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { edition } from '../src/lib/adaptive/engine.js';

const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));
const commit = execFileSync('git', ['rev-parse', '--verify', 'HEAD'], { encoding: 'utf8' }).trim();
if (!/^[a-f0-9]{40}$/.test(commit)) throw new Error('Cannot identify the built source revision.');
const dirty = Boolean(execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim());
const assets = readdirSync('dist/client/assets');
function bankAsset(pattern) {
  const matches = assets.filter(file => pattern.test(file));
  if (matches.length !== 1) throw Error('题库文件缺失或重复 ' + pattern);
  const file = 'assets/' + matches[0];
  const sha256 = createHash('sha256').update(readFileSync('dist/client/' + file)).digest('hex');
  return { file, sha256 };
}

const main = bankAsset(/^survey-bank-[\w-]+\.js$/);
const adaptive = bankAsset(/^adaptive-[\w-]+\.js$/);
const release = {
  schema: 'argument-chain-release',
  applicationVersion: readJson('package.json').version,
  modelVersion: readJson('src/data/survey.json').version,
  modelFile: main.file,
  modelSha256: main.sha256,
  adaptiveEdition: edition,
  adaptiveFile: adaptive.file,
  adaptiveSha256: adaptive.sha256,
  sourceCommit: commit,
  sourceDirty: dirty,
  builtAt: new Date().toISOString(),
};
writeFileSync('dist/client/release.json', `${JSON.stringify(release, null, 2)}\n`);
console.log(`Release metadata: application ${release.applicationVersion}, model ${release.modelVersion}, clean source=${!dirty}`);
