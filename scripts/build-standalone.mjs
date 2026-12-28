import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { build } from 'vite';
import react from '@vitejs/plugin-react';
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
const bundle = await build({
  configFile: false,
  base: './',
  plugins: [inlineSkill, react()],
  publicDir: false,
  logLevel: 'error',
  build: {
    write: false, cssCodeSplit: false, modulePreload: false, assetsInlineLimit: Infinity,
    rolldownOptions: { input: 'src/main.jsx', output: { codeSplitting: false, format: 'es' } },
  },
});
const scripts = bundle.output.filter(file => file.type === 'chunk');
const styles = bundle.output.filter(file => file.fileName.endsWith('.css'));
if (scripts.length !== 1 || styles.length !== 1 || bundle.output.length !== 2) throw Error('离线版需要单一脚本和样式。');

const script = scripts[0].code.replace(/<\/script/gi, '<\\/script');
const html = `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>政治立场测试 · 论证链实验室</title><style>${styles[0].source}</style></head><body><div id="root"></div><script type="module">${script}</script></body></html>`;
await mkdir(output, { recursive: true });
await writeFile(`${output}/stance-interview-${version}.zip`, skill);
await writeFile(`${output}/argument-chain-lab-${version}.html`, html);
console.log(`离线版 ${version}，共 ${Buffer.byteLength(html)} 字节`);
