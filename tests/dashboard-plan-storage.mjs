import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const pwRequire = createRequire(process.env.PW_BASE || 'C:/Users/NORA/.workbuddy/binaries/node/workspace/');
const { chromium } = pwRequire('playwright-core');

const PORT = 8812;
const BASE = `http://127.0.0.1:${PORT}`;
const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'finlens-dashboard-storage-'));
const server = spawn(process.execPath, ['server/server.mjs'], {
  cwd: process.cwd(),
  env: {
    ...process.env,
    PORT: String(PORT),
    FINLENS_BACKUP_DIR: path.join(dataRoot, 'backups')
  },
  stdio: 'ignore'
});

let browser;
try {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/api/health`, { signal: AbortSignal.timeout(1000) });
      if (response.ok) break;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 200));
    if (attempt === 59) throw new Error('FinLens dashboard test server did not start');
  }

  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE, { waitUntil: 'networkidle' });

  const planState = await page.evaluate(() => {
    const date = todayStr();
    const article = ARTICLES[0];
    const words = ARTICLES.flatMap(item => item.vocab).slice(0, 3);
    S.learningEvents = [];
    S.studyPlans = {};
    S.words = {};
    addPlanItem(date, article.id, 'read');
    saveDayPlan(date, { readTarget: 2, newWordTarget: 2, wordTarget: 3 });
    recordArticleEvent('article-read', article.id);
    recordWordEvent('word-learned', {
      articleId: article.id,
      wordKey: `${article.id}:${words[0].w}`,
      word: words[0].w
    }, 2, 'test');
    recordWordEvent('word-learned', {
      articleId: article.id,
      wordKey: `${article.id}:${words[1].w}`,
      word: words[1].w
    }, 2, 'test');
    recordWordEvent('word-reviewed', {
      articleId: article.id,
      wordKey: `${article.id}:${words[2].w}`,
      word: words[2].w
    }, 1, 'test');
    renderGoal();
    return {
      readTarget: document.querySelector('#goalReadTarget')?.textContent,
      learned: document.querySelector('#goalLearned')?.textContent,
      learnedTarget: document.querySelector('#goalLearnedTarget')?.textContent,
      reviewed: document.querySelector('#goalWords')?.textContent,
      reviewedTarget: document.querySelector('#goalWordsTarget')?.textContent,
      planReadTarget: dayPlanState(date).plan.readTarget,
      planNewWordTarget: dayPlanState(date).plan.newWordTarget,
      planWordTarget: dayPlanState(date).plan.wordTarget
    };
  });

  await page.locator('.nav-item[data-view="plan"]').click();
  const calendarState = await page.evaluate(() => ({
    readTarget: document.querySelector('[data-plan-target="readTarget"]')?.value,
    newWordTarget: document.querySelector('[data-plan-target="newWordTarget"]')?.value,
    wordTarget: document.querySelector('[data-plan-target="wordTarget"]')?.value,
    learnedText: document.querySelector('#planDayBody')?.textContent || '',
    reviewedText: document.querySelector('#planDayBody')?.textContent || ''
  }));

  const persistence = await page.evaluate(async () => {
    const article = ARTICLES[0];
    const word = article.vocab[1];
    const wordKey = `${article.id}:${word.w}`;
    S.words[wordKey] = {
      box: 0, due: 0, right: 0, wrong: 0, seen: 1,
      added: Date.now(), learnedAt: 0, reviewEligible: false
    };
    S.settings.deck = 'new';
    S.settings.vocabFilter = 'all';
    const originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = function setItem(key, value) {
      if (key === 'finlens.v1') throw new DOMException('Quota exceeded', 'QuotaExceededError');
      return originalSetItem.call(this, key, value);
    };
    rateWord(wordKey, 2);
    Storage.prototype.setItem = originalSetItem;
    if (typeof flushStatePersistence === 'function') await flushStatePersistence();
    return wordKey;
  });

  await page.waitForTimeout(300);
  await page.reload({ waitUntil: 'networkidle' });
  const persisted = await page.evaluate(wordKey => ({
    eventExists: S.learningEvents.some(event => event.wordKey === wordKey),
    wordLearned: Boolean(S.words[wordKey]?.learnedAt),
    newQueueContainsWord: deckEntriesFor('new', 'all')
      .some(entry => entry.id === wordKey || entry.ids.includes(wordKey)),
    wordCount: LearningEvents.summaryForDay(S, todayStr()).learnedWords.length
  }), persistence);

  assert.deepEqual({
    planTargetsMatch: planState.planReadTarget === 2 &&
      planState.planNewWordTarget === 2 &&
      planState.planWordTarget === 3,
    sidebarTargetsSynced: planState.readTarget === '2' &&
      planState.learnedTarget === '2' &&
      planState.reviewedTarget === '3',
    learnedAndReviewedSplit: planState.learned === '2' && planState.reviewed === '1',
    calendarTargetsSynced: calendarState.readTarget === '2' &&
      calendarState.newWordTarget === '2' &&
      calendarState.wordTarget === '3',
    calendarShowsSplit: /新学\s*2\s*\/\s*2/.test(calendarState.learnedText) &&
      /复习\s*1\s*\/\s*3/.test(calendarState.reviewedText),
    quotaFallbackPersisted: persisted.eventExists && persisted.wordCount >= 1,
    learnedWordNotRequeued: persisted.wordLearned && !persisted.newQueueContainsWord
  }, {
    planTargetsMatch: true,
    sidebarTargetsSynced: true,
    learnedAndReviewedSplit: true,
    calendarTargetsSynced: true,
    calendarShowsSplit: true,
    quotaFallbackPersisted: true,
    learnedWordNotRequeued: true
  }, JSON.stringify({ planState, calendarState, persisted }));

  console.log('Dashboard plan sync and quota fallback passed');
} finally {
  if (browser) await browser.close();
  server.kill();
  fs.rmSync(dataRoot, { recursive: true, force: true });
}
