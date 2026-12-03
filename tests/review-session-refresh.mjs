import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const pwRequire = createRequire(process.env.PW_BASE || 'C:/Users/NORA/.workbuddy/binaries/node/workspace/');
const { chromium } = pwRequire('playwright-core');

const PORT = 8811;
const BASE = `http://127.0.0.1:${PORT}`;
const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'finlens-review-session-'));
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
  throw new Error('FinLens review-session test server did not start');
};

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.locator('.nav-item[data-view="cards"]').click();

  const newRound = await page.evaluate(() => {
    const article = ARTICLES[0];
    const nextArticle = ARTICLES.find(candidate =>
      candidate.vocab.some(item => item.w !== article.vocab[0].w));
    const newVocab = nextArticle.vocab.find(item => item.w !== article.vocab[0].w);
    const oldId = wordKey(article.id, article.vocab[0].w);
    const newId = wordKey(nextArticle.id, newVocab.w);
    S.words = {
      [oldId]: {
        box: 0, due: 0, right: 0, wrong: 0, seen: 1,
        added: Date.now(), learnedAt: 0, reviewEligible: false
      }
    };
    S.reviewSessions = {};
    S.settings.deck = 'new';
    S.settings.vocabFilter = 'all';
    S.settings.cmode = 'flip';
    save();
    resetCardRuntime();
    renderCards();

    const completedAt = Date.now();
    Object.assign(S.words[oldId], {
      box: 1,
      due: completedAt + DAY_MS,
      right: 1,
      learnedAt: completedAt,
      lastReviewedAt: completedAt,
      lastScore: 2,
      reviewEligible: true
    });
    cardPos = cardQueue.length;
    saveReviewSession('flip');
    renderCards();
    const completedText = document.querySelector('#cardsStage')?.textContent || '';

    S.words[newId] = {
      box: 0, due: 0, right: 0, wrong: 0, seen: 1,
      added: Date.now(), learnedAt: 0, reviewEligible: false
    };
    save();
    resetCardRuntime();
    renderCards();

    return {
      completedText,
      newWord: newVocab.w,
      cardWord: document.querySelector('#cardsStage .fc-word')?.textContent || '',
      stageText: document.querySelector('#cardsStage')?.textContent || '',
      newCount: document.querySelector('#deckSeg button[data-deck="new"]')?.dataset.count
    };
  });

  const dueRound = await page.evaluate(() => {
    const [oldArticle, firstArticle, secondArticle] = ARTICLES.slice(2, 5);
    const oldId = wordKey(oldArticle.id, oldArticle.vocab[0].w);
    const firstId = wordKey(firstArticle.id, firstArticle.vocab[0].w);
    const secondId = wordKey(secondArticle.id, secondArticle.vocab[0].w);
    const learned = (due, reviewedAt) => ({
      box: 2, due, right: 2, wrong: 0, seen: 3,
      added: reviewedAt - DAY_MS,
      learnedAt: reviewedAt - DAY_MS,
      lastReviewedAt: reviewedAt,
      lastScore: 2,
      reviewEligible: true
    });

    S.words = { [oldId]: learned(Date.now() - DAY_MS, Date.now() - DAY_MS) };
    S.reviewSessions = {};
    S.settings.deck = 'due';
    S.settings.vocabFilter = 'all';
    S.settings.cmode = 'flip';
    save();
    resetCardRuntime();
    renderCards();
    S.words[oldId].due = Date.now() + DAY_MS;
    save();
    cardPos = cardQueue.length;
    saveReviewSession('flip');
    renderCards();
    const completedText = document.querySelector('#cardsStage')?.textContent || '';

    S.words[firstId] = learned(Date.now() - 60000, Date.now() - DAY_MS);
    S.words[secondId] = learned(Date.now() - 120000, Date.now() - 2 * DAY_MS);
    save();
    resetCardRuntime();
    renderCards();

    return {
      completedText,
      expectedWords: [firstArticle.vocab[0].w, secondArticle.vocab[0].w],
      cardWord: document.querySelector('#cardsStage .fc-word')?.textContent || '',
      stageText: document.querySelector('#cardsStage')?.textContent || '',
      dueCount: document.querySelector('#deckSeg button[data-deck="due"]')?.dataset.count
    };
  });

  const repeatedDueRound = await page.evaluate(() => {
    const article = ARTICLES[2];
    const id = wordKey(article.id, article.vocab[0].w);
    const state = {
      box: 2,
      due: Date.now() - DAY_MS,
      right: 2,
      wrong: 0,
      seen: 3,
      added: Date.now() - 2 * DAY_MS,
      learnedAt: Date.now() - 2 * DAY_MS,
      lastReviewedAt: Date.now() - DAY_MS,
      lastScore: 2,
      reviewEligible: true
    };
    S.words = { [id]: state };
    S.reviewSessions = {};
    S.settings.deck = 'due';
    S.settings.vocabFilter = 'all';
    S.settings.cmode = 'flip';
    save();
    resetCardRuntime();
    renderCards();
    S.words[id].due = Date.now() + DAY_MS;
    save();
    cardPos = cardQueue.length;
    saveReviewSession('flip');
    renderCards();
    S.words[id].due = Date.now() - 1000;
    save();
    resetCardRuntime();
    renderCards();
    return {
      expectedWord: article.vocab[0].w,
      cardWord: document.querySelector('#cardsStage .fc-word')?.textContent || '',
      dueCount: document.querySelector('#deckSeg button[data-deck="due"]')?.dataset.count
    };
  });

  const midRoundAddition = await page.evaluate(() => {
    const oldArticle = ARTICLES[0];
    const oldVocab = oldArticle.vocab[0];
    const newArticle = ARTICLES.find(article =>
      article.vocab.some(item =>
        normalizeVocabularyWord(item.w) !== normalizeVocabularyWord(oldVocab.w)));
    const newVocab = newArticle.vocab.find(item =>
      normalizeVocabularyWord(item.w) !== normalizeVocabularyWord(oldVocab.w));
    const oldId = wordKey(oldArticle.id, oldVocab.w);
    const newId = wordKey(newArticle.id, newVocab.w);
    const now = Date.now();

    S.words = {
      [oldId]: {
        box: 1,
        due: now + DAY_MS,
        right: 1,
        wrong: 0,
        seen: 2,
        added: now - DAY_MS,
        learnedAt: now - DAY_MS,
        lastReviewedAt: now - DAY_MS,
        lastScore: 2,
        reviewEligible: true
      }
    };
    S.reviewSessions = {};
    S.settings.deck = 'all';
    S.settings.vocabFilter = 'all';
    S.settings.cmode = 'flip';
    save();
    resetCardRuntime();
    renderCards();
    const beforeAddition = document.querySelector('#cardsStage .fc-word')?.textContent || '';

    S.words[newId] = {
      box: 0,
      due: 0,
      right: 0,
      wrong: 0,
      seen: 1,
      added: now,
      learnedAt: 0,
      reviewEligible: false
    };
    save();
    resetCardRuntime();
    renderCards();
    const storedSession = S.reviewSessions[reviewSessionKey('flip')];

    return {
      oldWord: oldVocab.w,
      newWord: newVocab.w,
      beforeAddition,
      cardAfterAddition: document.querySelector('#cardsStage .fc-word')?.textContent || '',
      storedQueueKeys: storedSession?.keys || [],
      storedDeckKeys: storedSession?.deckKeys || [],
      currentDeckKeys: deckList().map(entry => entry.key),
      newWordState: S.words[newId]
    };
  });
  await page.locator('#cardModeSeg button[data-cmode="quiz"]').click();
  const quizAfterAddition = await page.locator('.fc-word').innerText();
  await page.locator('#cardModeSeg button[data-cmode="flip"]').click();
  const cardAfterModeSwitch = await page.locator('.fc-word').innerText();

  assert.deepEqual({
    newCompleted: /本轮完成/.test(newRound.completedText),
    newCount: newRound.newCount,
    newCardMatches: newRound.cardWord === newRound.newWord,
    dueCompleted: /本轮完成/.test(dueRound.completedText),
    dueCount: dueRound.dueCount,
    dueCardMatches: dueRound.expectedWords.includes(dueRound.cardWord),
    repeatedDueCount: repeatedDueRound.dueCount,
    repeatedDueCardMatches: repeatedDueRound.cardWord === repeatedDueRound.expectedWord,
    initialLearnedCard: midRoundAddition.beforeAddition === midRoundAddition.oldWord,
    quizShowsAddedWord: quizAfterAddition === midRoundAddition.newWord,
    cardRefreshesAfterAddition: midRoundAddition.cardAfterAddition === midRoundAddition.newWord,
    cardStillRefreshesAfterModeSwitch: cardAfterModeSwitch === midRoundAddition.newWord
  }, {
    newCompleted: true,
    newCount: '1',
    newCardMatches: true,
    dueCompleted: true,
    dueCount: '2',
    dueCardMatches: true,
    repeatedDueCount: '1',
    repeatedDueCardMatches: true,
    initialLearnedCard: true,
    quizShowsAddedWord: true,
    cardRefreshesAfterAddition: true,
    cardStillRefreshesAfterModeSwitch: true
  }, JSON.stringify({ newRound, dueRound, repeatedDueRound, midRoundAddition, quizAfterAddition, cardAfterModeSwitch }));
  console.log('Review session refresh passed');
} finally {
  if (browser) await browser.close();
  server.kill();
  fs.rmSync(dataRoot, { recursive: true, force: true });
}
