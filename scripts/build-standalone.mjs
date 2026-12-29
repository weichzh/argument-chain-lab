import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { standalonePage } from './standalone-page.mjs';
import { interviewArchive } from './interview-package.mjs';

const { version } = JSON.parse(await readFile('package.json', 'utf8'));
const skill = await interviewArchive();
const output = '.tmp';
const inlineSkill = {
  name: 'standalone-skill',
  enforce: 'pre',
  transform(source, id) {
    if (id.endsWith('/src/components/Landing.jsx')) {
      return source.replace('./skills/stance-interview.zip', 'data:application/zip;base64,' + Buffer.from(skill).toString('base64'));
    }
  },
};
const html = await standalonePage('src/main.jsx', '政治立场测试 · 论证链实验室', [inlineSkill]);
await mkdir(output, { recursive: true });
await writeFile(`${output}/stance-interview-${version}.zip`, skill);
await writeFile(`${output}/argument-chain-lab-${version}.html`, html);
console.log(`离线版 ${version}，共 ${Buffer.byteLength(html)} 字节`);
