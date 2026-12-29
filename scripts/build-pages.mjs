import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { strToU8, zipSync } from 'fflate';

const repository = process.env.GITHUB_REPOSITORY || 'weichzh/argument-chain-lab';
const [owner, name] = repository.split('/');
const host = owner.toLowerCase() + '.github.io';
const projectUrl = 'https://' + host + '/' + (name.toLowerCase() === host ? '' : name + '/');
const site = new URL(process.env.PAGES_URL || projectUrl);
if (site.protocol !== 'https:' || site.search || site.hash || site.username || site.password) {
  throw Error('PAGES_URL 需要填写 HTTPS 站点的根地址。');
}
if (!site.pathname.endsWith('/')) site.pathname += '/';

const source = 'dist/client/';
const destination = 'dist/pages/';
const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const files = [
  'report-cover.png', 'release.json', 'skills/stance-interview.zip',
  ...(await readdir(source + 'assets')).map(file => 'assets/' + file),
];
const content = await readFile(source + 'index.html', 'utf8');
const index = content.replace(/(<meta (?:property="og:(url|image)"|name="twitter:image") content=")[^"]+"/g,
  (_, start, key) => start + (key === 'url' ? site.href : new URL('report-cover.png', site).href) + '"');
if (/(?:src|href)="\//.test(index) || !index.includes('content="' + site.href + '"')) {
  throw Error('请检查静态页面的资源路径和预览地址。');
}
const archive = { 'index.html': strToU8(index), '.nojekyll': new Uint8Array() };
for (const file of files) archive[file] = new Uint8Array(await readFile(source + file));
for (const [file, data] of Object.entries(archive)) {
  await mkdir(dirname(destination + file), { recursive: true });
  await writeFile(destination + file, data);
}
await mkdir('.tmp', { recursive: true });
const output = '.tmp/argument-chain-lab-' + version + '-pages.zip';
await writeFile(output, zipSync(archive));
console.log('静态站点', destination, '部署包', output, '分享预览地址', site.href);
