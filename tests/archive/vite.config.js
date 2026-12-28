import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { interviewPackage } from '../../scripts/interview-package.mjs';

export default defineConfig({
  root: resolve('tests/archive'),
  publicDir: resolve('public'),
  plugins: [react(), interviewPackage()],
  server: { fs: { allow: [resolve('.')] } },
  build: { outDir: resolve('.tmp/archive-e2e'), emptyOutDir: true },
});
