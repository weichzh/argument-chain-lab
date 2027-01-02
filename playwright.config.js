import { defineConfig } from 'playwright/test';

const production = Boolean(process.env.E2E_PRODUCTION);
const archiveTests = /\/(app|final-judgment|reader-contracts|reason-continuation|result-visuals|stance-test|ux-integrity)\.spec\.js$/;
const config = '--config tests/archive/vite.config.js';
const site = 'http://127.0.0.1:4173';
const archive = 'http://127.0.0.1:4174';

function server(url, command) {
  return {
    url,
    command: command + ' --host 127.0.0.1 --port ' + new URL(url).port + ' --strictPort',
    reuseExistingServer: !process.env.CI && !production,
  };
}

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  use: {
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'site', testIgnore: archiveTests, use: { baseURL: site } },
    { name: 'archive', testMatch: archiveTests, use: { baseURL: archive } },
  ],
  webServer: [
    ...(process.env.VITE_RESEARCH_ORIGIN === 'http://127.0.0.1:8793' ? [{
      port: 8793,
      command: 'npx wrangler dev --local -c research/wrangler.json --port 8793',
    }] : []),
    server(site, production ? 'npm run preview --' : 'npm run dev --'),
    server(archive, production ? 'npx vite build ' + config + ' && npx vite preview ' + config : 'npx vite ' + config),
  ],
});
