import { readFile } from 'node:fs/promises';
import { zipSync } from 'fflate';

const source = new URL('../public/skills/stance-interview/', import.meta.url);
const files = [
  'SKILL.md',
  'agents/openai.yaml',
  'assets/protocol.json',
  'references/operations.md',
  'scripts/interview.py',
  'scripts/routing.py',
  'scripts/web_record.py',
];
const fileName = 'skills/stance-interview.zip';

export async function interviewArchive() {
  const contents = await Promise.all(files.map(async file => [
    `stance-interview/${file}`, await readFile(new URL(file, source)),
  ]));
  return zipSync(Object.fromEntries(contents), { level: 9, mtime: new Date(2000, 0, 1) });
}

export function interviewPackage() {
  return {
    name: 'stance-interview-package',
    configureServer(server) {
      server.middlewares.use('/' + fileName, async (request, response, next) => {
        if (request.method !== 'GET' && request.method !== 'HEAD') return next();
        try {
          const bytes = await interviewArchive();
          response.setHeader('Content-Type', 'application/zip');
          response.setHeader('Content-Length', bytes.length);
          response.end(request.method === 'HEAD' ? undefined : bytes);
        } catch (error) {
          next(error);
        }
      });
    },
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName, source: await interviewArchive() });
    },
  };
}
