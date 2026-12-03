import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const pwRequire = createRequire(process.env.PW_BASE || 'C:/Users/NORA/.workbuddy/binaries/node/workspace/');
const { chromium } = pwRequire('playwright-core');

const PORT = 8814;
const BASE = `http://127.0.0.1:${PORT}`;
const dataRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'finlens-revalidation-persistence-'));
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
  throw new Error('FinLens revalidation persistence server did not start');
};

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ channel: 'chrome', headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.locator('.nav-item[data-view="knowledge"]').click();

  const card = await page.evaluate(() => {
    const item = allKnowledge()[0];
    return {
      articleId: item._aid,
      id: item.id,
      term: item.term,
      category: item.category,
      categories: knowledgeCategoriesFor(item),
      cardType: item.cardType || 'concept',
      one: item.one,
      body: item.body,
      cases: item.cases || ''
    };
  });

  let mode = 'content';
  await page.route('**/api/revalidate-category', route => {
    const requestBody = route.request().postDataJSON();
    const requestCard = requestBody.cards[0];
    const suggestion = mode === 'content'
      ? {
          category: card.category,
          categories: card.categories,
          cardType: card.cardType
        }
      : {
          category: card.category === 'background' ? 'finance' : 'background',
          categories: [card.category === 'background' ? 'finance' : 'background'],
          cardType: card.cardType
        };
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        coverage: [{ key: 'sec', title: 'SEC', scope: '证券监管与披露', url: 'https://www.sec.gov/', kind: 'official' }],
        results: [{
          articleId: card.articleId,
          articleTitle: requestCard.articleTitle,
          cardId: card.id,
          term: card.term,
          originalContent: { one: card.one, body: card.body, cases: card.cases },
          current: { category: card.category, categories: card.categories, cardType: card.cardType },
          suggested: suggestion,
          analysis: mode === 'content' ? '' : '核验补充：这段内容需要按最新来源重新整合。',
          categoryReason: '分类结论保持同类。',
          categoryConfidence: 0.93,
          changed: mode !== 'content',
          recommendation: mode === 'content' ? 'keep' : 'change',
          evidence: {
            main: [{ source: 'body', text: card.body }],
            cross: [],
            model: mode === 'content' ? [] : [{ source: 'model', text: '模型核验了术语本体的证据。' }],
            research: mode === 'content' ? [] : [{ sourceIndex: 1, text: '最新检索证据。', selected: true }],
            negative: [],
            sufficient: true,
            independentSufficient: mode !== 'content',
            independent: { votes: mode === 'content' ? 0 : 2, sufficient: mode !== 'content' },
            mainReason: '证据与当前术语一致。',
            crossReason: '没有交叉分类。',
            negativeReason: '',
            recommendation: mode === 'content' ? 'keep' : 'change'
          },
          contentWarnings: mode === 'content' ? ['现有内容可以进一步完善'] : [],
          contentFix: mode === 'content'
            ? {
                one: '核验完善后的一句话解释。',
                body: '核验完善后的知识卡正文。',
                cases: '核验完善后的案例。',
                source: 'verified-draft'
              }
            : null,
          sources: [{ title: 'SEC', url: 'https://www.sec.gov/', sourceType: 'registry' }],
          online: 'registry',
          verifiedSources: 0
        }]
      })
    });
  });

  await page.locator(`[data-revalidate-card="${card.id}"]`).click();
  await page.locator('#btnRunCategoryRevalidation').click();
  const contentPick = page.locator('[data-revalidation-pick]');
  await contentPick.waitFor({ state: 'visible' });
  assert.equal(await contentPick.isEnabled(), true, 'same-category content should be manually selectable');
  await contentPick.check();
  const contentApplyEnabled = await page.locator('#btnApplyCategoryRevalidation').isEnabled();
  const contentSelectionState = await page.evaluate(() => ({
    selected: [...(categoryRevalidationState?.selected || [])],
    contentSelected: [...(categoryRevalidationState?.contentSelected || [])],
    resultKeys: (categoryRevalidationState?.results || []).map(result => ({
      key: `${result.articleId}:${result.cardId}`,
      hasFix: Boolean(result.contentFix)
    }))
  }));
  await page.locator('#btnApplyCategoryRevalidation').click();
  const appliedContent = await page.evaluate(({ articleId, cardId }) => {
    const item = ARTICLES.find(article => article.id === articleId)?.knowledge.find(entry => entry.id === cardId);
    return {
      one: item?.one,
      body: item?.body,
      cases: item?.cases,
      override: S.knowledgeOverrides?.[articleId]?.[cardId] || null
    };
  }, { articleId: card.articleId, cardId: card.id });
  const applyDiagnostics = await page.evaluate(() => ({
    status: document.querySelector('#revalidationStatus')?.textContent || '',
    selected: [...(categoryRevalidationState?.selected || [])],
    resultKeys: (categoryRevalidationState?.results || []).map(result => ({
      articleId: result.articleId,
      cardId: result.cardId,
      contentFix: Boolean(result.contentFix)
    })),
    knowledgeSample: allKnowledge().slice(0, 5).map(item => ({
      articleId: item._aid,
      cardId: item.id
    })),
    overrideKeys: Object.entries(S.knowledgeOverrides || {}).flatMap(([articleId, cards]) =>
      Object.keys(cards || {}).map(cardId => `${articleId}:${cardId}`)),
    applicable: categoryRevalidationState?.results?.[0]
      ? categoryRevalidationResultApplicable(categoryRevalidationState.results[0])
      : false
  }));
  assert.equal(contentApplyEnabled, true, 'same-category content selection should enable apply');
  assert.equal(appliedContent.one, '核验完善后的一句话解释。', JSON.stringify({
    appliedContent,
    contentSelectionState,
    applyDiagnostics,
    pageErrors
  }));
  assert.equal(appliedContent.body, '核验完善后的知识卡正文。', JSON.stringify(appliedContent));
  assert.equal(appliedContent.cases, '核验完善后的案例。', JSON.stringify(appliedContent));
  assert.equal(appliedContent.override?.contentFixSource, 'verified-draft', JSON.stringify(appliedContent));

  mode = 'background';
  await page.evaluate(({ articleId, cardId }) => {
    closeCategoryRevalidation();
    openCategoryRevalidation({ articleId, cardId });
  }, { articleId: card.articleId, cardId: card.id });
  let releaseResponse;
  const responseReleased = new Promise(resolve => { releaseResponse = resolve; });
  await page.unroute('**/api/revalidate-category');
  await page.route('**/api/revalidate-category', async route => {
    await responseReleased;
    const requestBody = route.request().postDataJSON();
    const requestCard = requestBody.cards[0];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        ok: true,
        coverage: [{ key: 'sec', title: 'SEC', scope: '证券监管与披露', url: 'https://www.sec.gov/', kind: 'official' }],
        results: [{
          articleId: card.articleId,
          articleTitle: requestCard.articleTitle,
          cardId: card.id,
          term: card.term,
          originalContent: { one: card.one, body: card.body, cases: card.cases },
          current: { category: card.category, categories: card.categories, cardType: card.cardType },
          suggested: {
            category: card.category === 'background' ? 'finance' : 'background',
            categories: [card.category === 'background' ? 'finance' : 'background'],
            cardType: card.cardType
          },
          analysis: '后台核验完成的新分析。',
          categoryReason: '后台核验建议调整分类。',
          categoryConfidence: 0.95,
          changed: true,
          recommendation: 'change',
          evidence: {
            main: [{ source: 'body', text: card.body }],
            cross: [],
            model: [{ source: 'model', text: '后台独立模型分析。' }],
            research: [{ sourceIndex: 1, text: '后台检索证据。', selected: true }],
            negative: [],
            sufficient: true,
            independentSufficient: true,
            independent: { votes: 2, sufficient: true },
            mainReason: '后台正文证据。',
            crossReason: '没有交叉分类。',
            negativeReason: '',
            recommendation: 'change'
          },
          contentWarnings: [],
          sources: [{ title: 'SEC', url: 'https://www.sec.gov/', sourceType: 'registry' }],
          online: 'registry',
          verifiedSources: 0
        }]
      })
    });
  });
  await page.locator('#btnRunCategoryRevalidation').click();
  await page.locator('#categoryRevalidationModal .modal-head [data-close]').click();
  releaseResponse();
  await page.waitForFunction(() =>
    (S.tasks || []).some(task =>
      task.type === 'knowledge-revalidation' &&
      task.status === 'success'));

  await page.reload({ waitUntil: 'networkidle' });
  await page.locator('.nav-item[data-view="knowledge"]').click();
  if (!(await page.locator('#knowledgeAdvancedFilters').evaluate(element => element.open))) {
    await page.locator('#knowledgeAdvancedFilters summary').click();
  }
  await page.locator('#btnRevalidateKnowledgeCategories').click();
  const restored = await page.evaluate(term => ({
    status: document.querySelector('#revalidationStatus')?.textContent || '',
    preview: document.querySelector('#revalidationPreview')?.textContent || '',
    persisted: Boolean(S.lastCategoryRevalidation)
  }), card.term);
  assert.equal(restored.persisted, true, 'completed revalidation should be stored across reload');
  assert.ok(restored.status.includes('已恢复上次核验'), `status=${restored.status}`);
  assert.ok(restored.preview.includes(card.term), `preview=${restored.preview.slice(0, 300)}`);

  console.log('Category revalidation selection and persistence passed');
} finally {
  if (browser) await browser.close();
  server.kill();
  fs.rmSync(dataRoot, { recursive: true, force: true });
}
