import { copyFile, mkdir, rm } from 'node:fs/promises';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { interviewPackage } from './scripts/interview-package.mjs';

export default defineConfig({
  plugins: [
    react(),
    interviewPackage(),
    {
      name: 'sites-static-output',
      apply: 'build',
      async buildStart() {
        await rm(resolve('dist'), { recursive: true, force: true });
      },
      async closeBundle() {
        await mkdir(resolve('dist/server'), { recursive: true });
        await copyFile(resolve('public/server/index.js'), resolve('dist/server/index.js'));
      },
    },
  ],
  base: './',
  publicDir: 'public/site',
  build: {
    outDir: 'dist/client',
    chunkSizeWarningLimit: 600,
    rolldownOptions: {
      output: { codeSplitting: { groups: [
        { name: 'survey-bank', test: /src\/data\/survey(?:\/[^/]+)?\.json$/ },
        { name: 'adaptive', test: /src\/(?:lib\/adaptive\/|data\/adaptive\.json$)/ },
      ] } },
    },
  },
});
