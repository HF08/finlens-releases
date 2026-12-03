import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const pwRequire = createRequire(process.env.PW_BASE || 'C:/Users/NORA/.workbuddy/binaries/node/workspace/');
const { chromium } = pwRequire('playwright-core');

const PORT = 8813;
const BASE = `http://127.0.0.1:${PORT}`;
const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'finlens-quiz-options-'));
const server = spawn(process.execPath, ['server/server.mjs'], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    PORT: String(PORT),
    FINLENS_BACKUP_DIR: path.join(dataRoot, 'backups')
  },
  stdio: 'ignore'
});

const waitForServer = async () => {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) return;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('FinLens quiz-option test server did not start');
};

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.goto(BASE, { waitUntil: 'networkidle' });

  const quiz = await page.evaluate(() => {
    const articleSnapshot = ARTICLES.slice();
    const originalRandom = Math.random;
    const correct = { w: 'accelerate', zh: '加速', en: 'to move faster' };
    const close = { w: 'speed up', zh: '加速；加快', en: 'to go faster' };
    const unrelated = [
      { w: 'liability', zh: '负债', en: 'an obligation' },
      { w: 'uncertainty', zh: '不确定性', en: 'a state of doubt' },
      { w: 'dividend', zh: '股息', en: 'a distribution to shareholders' },
      { w: 'regulation', zh: '监管规定', en: 'an official rule' }
    ];

    ARTICLES.splice(0, ARTICLES.length, {
      id: 'quiz-options-fixture',
      vocab: [correct, close, ...unrelated]
    });
    Math.random = () => 1;

    try {
      const result = makeQuiz({ id: 'quiz-options-fixture:accelerate', v: correct });
      return {
        optionCount: result.opts.length,
        meanings: result.opts.map(option => option.zh),
        containsCorrectMeaning: result.opts.some(option => option.ok && option.zh === correct.zh),
        containsCloseMeaning: result.opts.some(option => option.zh === close.zh)
      };
    } finally {
      Math.random = originalRandom;
      ARTICLES.splice(0, ARTICLES.length, ...articleSnapshot);
    }
  });

  assert.equal(quiz.optionCount, 4);
  assert.equal(quiz.containsCorrectMeaning, true);
  assert.equal(quiz.containsCloseMeaning, false);
  assert.equal(new Set(quiz.meanings).size, 4);
  console.log('Quiz option similarity filter passed');
} finally {
  if (browser) await browser.close();
  server.kill();
  fs.rmSync(dataRoot, { recursive: true, force: true });
}
