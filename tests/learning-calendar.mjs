import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const pwRequire = createRequire(process.env.PW_BASE || 'C:/Users/NORA/.workbuddy/binaries/node/workspace/');
const { chromium } = pwRequire('playwright-core');
const BASE = process.env.FINLENS_TEST_BASE || 'http://127.0.0.1:8787';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => {
  errors.push(error.message);
  console.error('PAGEERROR', error.message);
});

try {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForFunction(
    () => document.querySelectorAll('#articleList .acard').length >= 5,
    null,
    { timeout: 10000 }
  );
  const created = await page.evaluate(() => {
    const date = FinLensLearningEvents.dateKey();
    const article = ARTICLES[0];
    addPlanItem(date, article.id, 'read');
    saveDayPlan(date, { readTarget: 1, newWordTarget: 1, wordTarget: 1, note: 'Calendar fixture' });
    recordArticleEvent('article-read', article.id);
    recordWordEvent('word-learned', {
      articleId: article.id,
      wordKey: `${article.id}:${article.vocab[0].w}`,
      word: article.vocab[0].w,
      score: 2,
      source: 'test'
    });
    recordWordEvent('word-reviewed', {
      articleId: article.id,
      wordKey: `${article.id}:${article.vocab[0].w}`,
      word: article.vocab[0].w,
      score: 1,
      source: 'test'
    });
    return { date, articleId: article.id, day: dayPlanState(date) };
  });

  assert.equal(created.day.plan.items.length, 1);
  assert.equal(created.day.plan.items[0].articleId, created.articleId);
  assert.equal(created.day.summary.readCount, 1);
  assert.equal(created.day.summary.words.length, 1);
  assert.equal(created.day.summary.targets.readCompleted, true);
  assert.equal(created.day.summary.targets.wordsCompleted, true);

  await page.locator('.nav-item[data-view="plan"]').click();
  await page.locator('#view-plan').waitFor({ state: 'visible' });
  assert.match(await page.locator('#planMonthLabel').innerText(), /年/);
  assert.ok(await page.locator('#planCalendarGrid [data-plan-date]').count() >= 28);
  assert.equal(await page.locator('[data-plan-note]').inputValue(), 'Calendar fixture');
  const targetLimits = await page.evaluate(() => ({
    settingsReadMax: document.querySelector('#setReadTarget')?.max,
    settingsNewWordMax: document.querySelector('#setNewWordTarget')?.max,
    settingsWordMax: document.querySelector('#setWordTarget')?.max,
    planReadMax: document.querySelector('[data-plan-target="readTarget"]')?.max,
    planNewWordMax: document.querySelector('[data-plan-target="newWordTarget"]')?.max,
    planWordMax: document.querySelector('[data-plan-target="wordTarget"]')?.max
  }));
  assert.deepEqual(targetLimits, {
    settingsReadMax: '10',
    settingsNewWordMax: '200',
    settingsWordMax: '200',
    planReadMax: '10',
    planNewWordMax: '200',
    planWordMax: '200'
  });
  const initialPlan = await page.evaluate(date => dayPlanState(date).items, created.date);
  const nextArticleId = await page.evaluate(date => {
    const planned = new Set(dayPlanState(date).items.map(item => item.articleId));
    return ARTICLES.find(article => !planned.has(article.id))?.id || '';
  }, created.date);
  assert.ok(nextArticleId);
  await page.selectOption('#planArticleSelect', nextArticleId);
  await page.locator('#btnAddPlanItem').click();
  await page.waitForFunction(
    ({ date, count }) => dayPlanState(date).items.length === count + 1,
    { date: created.date, count: initialPlan.length }
  );
  assert.match(await page.locator('#toast').innerText(), /已加入/);
  await page.locator(`[data-remove-plan-item="${nextArticleId}"]`).click();
  await page.waitForFunction(
    ({ date, count }) => dayPlanState(date).items.length === count,
    { date: created.date, count: initialPlan.length }
  );
  await page.locator('[data-open-learning]').click();
  await page.locator('#settingsModal').waitFor({ state: 'visible' });
  const previousTargets = await page.evaluate(() => ({
    readTarget: S.settings.readTarget,
    newWordTarget: S.settings.newWordTarget,
    wordTarget: S.settings.wordTarget
  }));
  await page.fill('#setReadTarget', '11');
  await page.locator('#setReadTarget').press('Tab');
  await page.locator('#learningTargetError').waitFor({ state: 'visible' });
  assert.match(await page.locator('#learningTargetError').innerText(), /1-10|1 到 10/);
  assert.equal(await page.evaluate(() => S.settings.readTarget), previousTargets.readTarget);
  await page.fill('#setNewWordTarget', '201');
  await page.locator('#setNewWordTarget').press('Tab');
  assert.match(await page.locator('#learningTargetError').innerText(), /1-200|1 到 200/);
  assert.equal(await page.evaluate(() => S.settings.newWordTarget), previousTargets.newWordTarget);
  await page.fill('#setWordTarget', '201');
  await page.locator('#setWordTarget').press('Tab');
  assert.match(await page.locator('#learningTargetError').innerText(), /5-200|5 到 200/);
  assert.equal(await page.evaluate(() => S.settings.wordTarget), previousTargets.wordTarget);
  await page.fill('#setReadTarget', String(previousTargets.readTarget));
  await page.fill('#setNewWordTarget', String(previousTargets.newWordTarget));
  await page.fill('#setWordTarget', String(previousTargets.wordTarget));
  await page.locator('#settingsModal .modal-head [data-close]').click();
  assert.ok(await page.locator('#learningHeatmap .heatmap-cell').count() >= 100);
  const heatmapCellSize = await page.locator('#learningHeatmap .heatmap-cell').first()
    .evaluate(cell => {
      const box = cell.getBoundingClientRect();
      return { width: box.width, height: box.height };
    });
  assert.ok(heatmapCellSize.width >= 15 && heatmapCellSize.height >= 15,
    JSON.stringify(heatmapCellSize));
  assert.equal(await page.locator('#learningActivityBars [data-activity-panel]').count(), 4);
  const weeklyBarCounts = await page.locator('#learningActivityBars [data-activity-panel]')
    .evaluateAll(panels => panels.map(panel => panel.querySelectorAll('.activity-bar').length));
  assert.deepEqual(weeklyBarCounts, [12, 12, 12, 12]);
  assert.equal(await page.locator('#learningActiveRateChart svg').count(), 1);
  assert.equal(await page.locator('#learningActiveRateChart .active-rate-point').count(), 30);
  assert.ok(await page.locator('#learningActiveRateChart .active-rate-target').count() >= 1);
  const lastActivityBar = page.locator('#learningActivityBars .activity-bar').last();
  await lastActivityBar.scrollIntoViewIfNeeded();
  await page.waitForTimeout(120);
  await lastActivityBar.hover();
  await page.locator('#chartHoverTip').waitFor({ state: 'visible' });
  const barTip = await page.locator('#chartHoverTip').innerText();
  assert.match(barTip, /文章精读|文章复习|新学单词|复习单词/);
  assert.match(barTip, /学习日/);
  const barTipCard = await page.locator('#chartHoverTip').evaluate(tip => ({
    role: tip.getAttribute('role'),
    title: tip.querySelector('.chart-tip-title')?.textContent || '',
    value: tip.querySelector('.chart-tip-value')?.textContent || '',
    metaCount: tip.querySelectorAll('.chart-tip-meta').length,
    background: getComputedStyle(tip).backgroundColor
  }));
  assert.equal(barTipCard.role, 'tooltip');
  assert.match(barTipCard.title, /月|日/);
  assert.match(barTipCard.value, /\d+/);
  assert.ok(barTipCard.metaCount >= 1);
  assert.ok(!/rgba\([^)]*,\s*0?\.\d+\)/.test(barTipCard.background), barTipCard.background);
  await page.screenshot({ path: 'tests/shots/feedback-final/learning-chart-tooltip-v64.png' });
  await page.locator('#learningActiveRateChart .active-rate-point').last().hover();
  const pointTip = await page.locator('#chartHoverTip').innerText();
  assert.match(pointTip, /7 日窗口/);
  assert.match(pointTip, /文章 \d+ · 单词 \d+/);
  const pointTipCard = await page.locator('#chartHoverTip').evaluate(tip => ({
    value: tip.querySelector('.chart-tip-value')?.textContent || '',
    meta: [...tip.querySelectorAll('.chart-tip-meta')].map(item => item.textContent).join(' ')
  }));
  assert.match(pointTipCard.value, /\d+%/);
  assert.match(pointTipCard.meta, /7 日窗口/);
  await page.locator('#learningActivityBand').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'tests/shots/feedback-final/learning-analytics-v57.png' });
  await page.locator('#learningActiveRateBand').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'tests/shots/feedback-final/learning-active-rate-v57.png' });

  await page.reload({ waitUntil: 'networkidle' });
  const persisted = await page.evaluate(date => {
    const day = dayPlanState(date);
    return {
      plan: day.plan,
      summary: {
        readCount: day.summary.readCount,
        wordCount: day.summary.words.length
      }
    };
  }, created.date);
  assert.equal(persisted.plan.note, 'Calendar fixture');
  assert.equal(persisted.summary.readCount, 1);
  assert.equal(persisted.summary.wordCount, 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.nav-item[data-view="plan"]').click();
  await page.locator('#view-plan').waitFor({ state: 'visible' });
  const mobileLayout = await page.evaluate(() => ({
    overflow: document.documentElement.scrollWidth - window.innerWidth,
    calendarVisible: Boolean(document.querySelector('#planCalendarGrid')),
    dayVisible: Boolean(document.querySelector('#planDayBody')),
    heatmapVisible: Boolean(document.querySelector('#learningHeatmap')),
    activityVisible: Boolean(document.querySelector('#learningActivityBars [data-activity-panel]')),
    activeRateVisible: Boolean(document.querySelector('#learningActiveRateChart svg'))
  }));
  assert.ok(mobileLayout.overflow <= 1 && mobileLayout.calendarVisible &&
    mobileLayout.dayVisible && mobileLayout.heatmapVisible &&
    mobileLayout.activityVisible && mobileLayout.activeRateVisible, JSON.stringify(mobileLayout));
  await page.locator('#learningActivityBand').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'tests/shots/feedback-final/learning-analytics-mobile-v57.png' });
  await page.locator('#learningActiveRateBand').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'tests/shots/feedback-final/learning-active-rate-mobile-v57.png' });
  assert.deepEqual(errors, []);

  console.log('PASS learning calendar plans, actual history, targets, heatmap, activity bars and active-rate chart');
} finally {
  await context.close();
  await browser.close();
}
