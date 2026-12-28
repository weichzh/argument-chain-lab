import { build } from 'vite';
import react from '@vitejs/plugin-react';

export async function standalonePage(input, title, plugins) {
  const bundle = await build({
    configFile: false,
    base: './',
    plugins: [...plugins, react()],
    publicDir: false,
    logLevel: 'error',
    build: {
      write: false, cssCodeSplit: false, modulePreload: false, assetsInlineLimit: Infinity,
      rolldownOptions: { input, output: { codeSplitting: false, format: 'es' } },
    },
  });
  const scripts = bundle.output.filter(file => file.type === 'chunk');
  const styles = bundle.output.filter(file => file.fileName.endsWith('.css'));
  if (scripts.length !== 1 || styles.length !== 1 || bundle.output.length !== 2) throw Error('离线版需要单一脚本和样式。');

  const script = scripts[0].code.replace(/<\/script/gi, '<\\/script');
  return `<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"><title>${title}</title><style>${styles[0].source}</style></head><body><div id="root"></div><script type="module">${script}</script></body></html>`;
}
