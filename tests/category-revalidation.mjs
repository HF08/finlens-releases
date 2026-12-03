/* 领域分类重新核验：规则、来源覆盖、预览、应用与撤销。 */
import { createRequire } from 'node:module';
import * as ServerKnowledge from '../server/server.mjs';

const {
  classifyKnowledgeCategory,
  evidenceCategorySupport,
  revalidationConfidence,
  annotate: annotateFixture,
  modelRequestTimeoutMs
} = ServerKnowledge;

const req = createRequire(process.env.PW_BASE || 'C:/Users/NORA/.workbuddy/binaries/node/workspace/');
const { chromium } = req('playwright-core');
const BASE = process.env.FINLENS_TEST_BASE || 'http://127.0.0.1:8787';
const results = [];
const check = (name, condition, extra = '') => {
  results.push({ name, pass: !!condition, extra });
  console.log(`${condition ? 'PASS' : 'FAIL'} ${name}${extra ? ' - ' + extra : ''}`);
};

const apiResponse = await fetch(`${BASE}/api/revalidate-category`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    online: false,
    cards: [
      {
        id: 'rv-market', articleId: 'a', articleTitle: 'Fixture', term: 'Market correction',
        en: 'Market correction', category: 'background', cardType: 'concept',
        one: '市场修正。', body: 'ETF 通过一级市场申购赎回连接净值与市价。'
      },
      {
        id: 'rv-power', articleId: 'a', articleTitle: 'Fixture', term: 'Purchasing Power',
        en: 'Purchasing Power', category: 'background', cardType: 'concept',
        one: '购买力衡量一单位货币能购买的商品与服务。',
        body: '通胀高于名义工资增速时，实际购买力下降。'
      },
      {
        id: 'rv-electrification', articleId: 'a', articleTitle: 'Fixture', term: 'electrification',
        en: 'Electrification', category: 'finance', cardType: 'phenomenon',
        one: '终端用能转向电力。', body: '电网和储能需要扩容。'
      },
      {
        id: 'rv-joint-equity', articleId: 'a', articleTitle: 'Fixture',
        term: 'jointly controlled equity stake', en: 'Jointly controlled equity stake',
        category: 'background', cardType: 'concept',
        one: '共同控制的上市公司股权把经济收益、投票权和处分限制分布在配偶与信托之间。',
        body: '该股权是上市公司权益资产。信托和共同受托安排改变谁可以投票、出售和处分股份，并影响减持预期、控制权、披露和估值。'
      },
      {
        id: 'rv-divorce-finance', articleId: 'a', articleTitle: 'Fixture',
        term: 'divorce asset division', en: 'Divorce asset division',
        category: 'finance', cardType: 'mechanism',
        one: '离婚财产分割依据婚姻财产制和信托条款确定财产归属，再处理相关资产。',
        body: '信托持有的上市公司股份是否属于夫妻财产取决于婚姻财产制和信托条款；股份分割还涉及估值、流动性、控制权和税务。'
      },
      {
        id: 'rv-marital-background', articleId: 'a', articleTitle: 'Fixture',
        term: 'marital property division', en: 'Marital property division',
        category: 'finance', cardType: 'mechanism',
        one: '法院依据婚姻财产规则确定非金融财产的归属和分配。',
        body: '住房和家庭用品依据婚姻财产制度分配，不涉及证券估值、流动性、控制权、融资或风险转移。'
      },
      {
        id: 'rv-insufficient', articleId: 'a', articleTitle: 'Fixture',
        term: 'market correction', en: 'Market correction',
        category: 'background', cardType: 'concept',
        one: '', body: ''
      },
      {
        id: 'rv-generic-evidence', articleId: 'a', articleTitle: 'Fixture',
        term: 'team folklore and decision habits', en: 'Team folklore and decision habits',
        category: 'background', cardType: 'concept',
        classificationReason: '该概念主要描述组织制度中的共同叙事与决策习惯，属于组织与制度背景，没有金融资产、融资关系或可复现的分析程序。',
        one: '团队民俗是指组织成员在长期协作中形成的共同叙事和默认判断方式。',
        body: '这些叙事会通过会议、师徒关系和非正式沟通延续，并影响团队如何解释过去经验、识别问题以及选择下一步行动。'
      }
    ]
  })
});
const apiData = await apiResponse.json();
const byId = Object.fromEntries((apiData.results || []).map(item => [item.cardId, item]));
check('Category revalidation endpoint returns preview results',
  apiResponse.status === 200 && apiData.ok && apiData.results?.length === 8,
  `${apiResponse.status} ${(apiData.results || []).length}`);
const modelOnlySupport = evidenceCategorySupport(
  { category: 'background', categories: ['background'] },
  {
    modelCategory: 'background',
    modelStatus: 'success',
    modelSourceIndexes: [],
    research: []
  }
);
const selectedSourceSupport = evidenceCategorySupport(
  { category: 'background', categories: ['background'] },
  {
    modelCategory: 'background',
    modelStatus: 'success',
    modelSourceIndexes: [1, 2],
    research: [
      {
        sourceIndex: 1,
        url: 'https://source-one.test/labour',
        verified: true,
        text: 'The labour market is tight and nominal wage growth remains stable.'
      },
      {
        sourceIndex: 2,
        url: 'https://source-two.test/wages',
        verified: true,
        text: 'Wage growth could pick up quickly as labour markets tighten.'
      }
    ]
  }
);
const modelPlusOneSource = evidenceCategorySupport(
  { category: 'finance', categories: ['finance'] },
  {
    modelCategory: 'finance',
    modelStatus: 'success',
    modelSourceIndexes: [1],
    research: [{
      sourceIndex: 1,
      url: 'https://source-one.test/funding',
      verified: true,
      text: 'Perpetual futures payments and oracle funding.'
    }]
  }
);
const modelConflictSupport = evidenceCategorySupport(
  { category: 'background', categories: ['background', 'finance'] },
  {
    modelCategory: 'finance',
    modelStatus: 'success',
    modelSourceIndexes: [1, 2],
    research: [
      { sourceIndex: 1, url: 'https://source-one.test/a', verified: true, text: 'Funding and payments.' },
      { sourceIndex: 2, url: 'https://source-two.test/b', verified: true, text: 'Perpetual futures and funding.' }
    ]
  }
);
const modelFailureSupport = evidenceCategorySupport(
  { category: 'finance', categories: ['finance'] },
  {
    modelStatus: 'failed',
    modelError: 'model request timeout',
    modelSourceIndexes: [],
    research: []
  }
);
const invalidSourceSupport = evidenceCategorySupport(
  { category: 'finance', categories: ['finance'] },
  {
    modelCategory: 'finance',
    modelStatus: 'success',
    modelSourceIndexes: [1, 1, 9],
    research: [
      {
        sourceIndex: 1,
        url: 'https://source-one.test/repeated',
        verified: true,
        text: 'Funding payments for perpetual futures.'
      },
      {
        sourceIndex: 2,
        url: 'https://source-two.test/directory',
        verified: false,
        text: 'Official source directory.'
      }
    ]
  }
);
check('Category verification counts only distinct verified sources selected by the model',
  modelOnlySupport.votes === 0 &&
  modelOnlySupport.status === 'source-insufficient' &&
  selectedSourceSupport.votes === 2 &&
  selectedSourceSupport.sufficient === true &&
  selectedSourceSupport.status === 'sufficient' &&
  modelPlusOneSource.votes === 1 &&
  modelPlusOneSource.sufficient === false &&
  invalidSourceSupport.votes === 1,
  JSON.stringify({ modelOnlySupport, selectedSourceSupport, modelPlusOneSource, invalidSourceSupport }));
check('Category verification separates model conflict from source insufficiency',
  modelConflictSupport.status === 'model-conflict' &&
  modelConflictSupport.modelConflict === true &&
  modelConflictSupport.sufficient === false &&
  modelFailureSupport.status === 'model-failed' &&
  /timeout/.test(modelFailureSupport.modelError),
  JSON.stringify({ modelConflictSupport, modelFailureSupport }));
const modelTimeoutDefaults = {
  defaultMs: modelRequestTimeoutMs?.({}),
  overrideMs: modelRequestTimeoutMs?.({ modelTimeoutMs: 1234 })
};
check('Model request timeout defaults long enough while allowing explicit overrides',
  modelTimeoutDefaults.defaultMs === 180000 &&
  modelTimeoutDefaults.overrideMs === 1234,
  JSON.stringify(modelTimeoutDefaults));
const fallbackProgress = [];
try {
  await annotateFixture({
    title: 'Progress fixture',
    paragraphs: ['A sufficiently long finance paragraph explains funding payments and perpetual futures.'],
    vocabFocus: 'finance'
  }, event => fallbackProgress.push(event));
} catch {}
check('Annotation fallback reports progress before paragraph retries',
  fallbackProgress.some(event => /逐段重试/.test(event.message || '')),
  JSON.stringify(fallbackProgress));
const supportedConfidence = revalidationConfidence(
  { category: 'background', categories: ['background'], confidence: 0.78, fallback: true },
  {
    main: [{ text: '卡片正文描述与分类一致。' }],
    cross: [],
    negative: [],
    model: [{ text: '模型支持背景层。' }],
    modelCategory: 'background',
    modelConfidence: 0.82,
    research: selectedSourceSupport.sourceVotes,
    independent: selectedSourceSupport,
    sufficient: true
  },
  false,
  []
);
check('Independent evidence raises confidence above a bare rule candidate',
  supportedConfidence > 0.8,
  String(supportedConfidence));
const recentSixTerms = [
  '贴现窗口',
  '贴现率',
  '联邦基金利率目标区间',
  'foreign direct investment',
  'financing source diversification',
  'co-financing',
  'public sector loans, grants and technical assistance',
  'higher loss-absorbency requirement',
  'Prediction markets and event contracts',
  'Notional trading volume',
  'Funding payments',
  '未平仓合约（持仓量）'
];
const recentSixClassifications = recentSixTerms.map(term => {
  const result = classifyKnowledgeCategory({ term, en: term, one: term, body: term });
  return { term, category: result.category, categories: result.categories, confidence: result.confidence };
});
check('Recent finance terms are not left as unsupported background cards',
  recentSixClassifications.every(item => item.categories.includes('finance')),
  JSON.stringify(recentSixClassifications));
const fsbListClassification = classifyKnowledgeCategory({
  term: 'Financial Stability Board updated G-SIB list',
  en: 'Financial Stability Board updated G-SIB list',
  one: '金融稳定理事会更新系统重要性银行名单。',
  body: '名单用于国际监管识别与协调，具体资本要求由分档框架决定。'
});
check('Institution and coordination lists remain background unless a financial instrument is explained',
  fsbListClassification.category === 'background',
  JSON.stringify(fsbListClassification));
check('Category revalidation corrects known finance terms',
  byId['rv-market']?.suggested?.category === 'finance' &&
  byId['rv-power']?.suggested?.category === 'background' &&
  byId['rv-electrification']?.suggested?.category === 'background' &&
  byId['rv-joint-equity']?.suggested?.category === 'finance' &&
  byId['rv-divorce-finance']?.suggested?.category === 'background' &&
  byId['rv-marital-background']?.suggested?.category === 'background',
  JSON.stringify(byId));
check('Category revalidation proposes the correct cross-listed categories',
  JSON.stringify(byId['rv-joint-equity']?.suggested?.categories) === JSON.stringify(['finance', 'background']) &&
  JSON.stringify(byId['rv-divorce-finance']?.suggested?.categories) === JSON.stringify(['background', 'finance']) &&
  JSON.stringify(byId['rv-marital-background']?.suggested?.categories) === JSON.stringify(['background']),
  JSON.stringify({
    joint: byId['rv-joint-equity']?.suggested,
    divorce: byId['rv-divorce-finance']?.suggested,
    marital: byId['rv-marital-background']?.suggested
  }));
check('Category revalidation separates main-object, cross-domain, and negative evidence snippets',
  byId['rv-divorce-finance']?.evidence?.main?.some(item => item.text.includes('婚姻财产制')) &&
  byId['rv-divorce-finance']?.evidence?.cross?.some(item => item.text.includes('估值')) &&
  byId['rv-marital-background']?.evidence?.negative?.some(item => item.text.includes('不涉及证券估值')) &&
  byId['rv-divorce-finance']?.evidence?.mainReason &&
  byId['rv-divorce-finance']?.evidence?.crossReason,
  JSON.stringify({
    divorce: byId['rv-divorce-finance']?.evidence,
    marital: byId['rv-marital-background']?.evidence
  }));
check('Category revalidation does not turn keyword-only changes into suggestions',
  byId['rv-insufficient']?.suggested?.category === 'finance' &&
  byId['rv-insufficient']?.changed === false &&
  byId['rv-insufficient']?.recommendation === 'review' &&
  byId['rv-insufficient']?.evidence?.sufficient === false &&
  byId['rv-insufficient']?.evidence?.independentSufficient === false &&
  byId['rv-insufficient']?.categoryConfidence === null,
  JSON.stringify(byId['rv-insufficient']));
check('Offline rule candidate remains unapplied when no independent evidence is fetched',
  byId['rv-generic-evidence']?.suggested?.category === 'background' &&
  byId['rv-generic-evidence']?.evidence?.sufficient === true &&
  byId['rv-generic-evidence']?.evidence?.model?.length === 0 &&
  byId['rv-generic-evidence']?.evidence?.research?.length === 0 &&
  byId['rv-generic-evidence']?.evidence?.independent?.votes === 0 &&
  byId['rv-generic-evidence']?.evidence?.independentSufficient === false &&
  byId['rv-generic-evidence']?.changed === false &&
  byId['rv-generic-evidence']?.categoryConfidence === null,
  JSON.stringify(byId['rv-generic-evidence']));
check('Category revalidation separates decisive card text from model and research corroboration',
  byId['rv-divorce-finance']?.evidence?.sourcePolicy === 'model-selected-verified-sources' &&
  byId['rv-divorce-finance']?.evidence?.cardEvidencePolicy === 'primary-text-with-model-and-research-corroboration',
  JSON.stringify(byId['rv-divorce-finance']?.evidence?.sourcePolicy));
check('Category revalidation flags known content mismatch without rewriting it',
  byId['rv-market']?.contentWarnings?.some(message => message.includes('ETF')) &&
  byId['rv-market']?.contentFix?.body?.includes('近期高点') &&
  !byId['rv-market']?.contentFix?.body?.includes('ETF通过一级市场'),
  JSON.stringify({ warnings: byId['rv-market']?.contentWarnings, fix: byId['rv-market']?.contentFix }));
check('Category revalidation returns the complete original card content for comparison',
  byId['rv-market']?.originalContent?.body?.includes('ETF 通过一级市场申购赎回'),
  JSON.stringify(byId['rv-market']?.originalContent));
check('Category revalidation exposes authoritative source coverage',
  (apiData.coverage || []).some(source => source.key === 'sec') &&
  (apiData.coverage || []).some(source => source.key === 'bls') &&
  (apiData.coverage || []).some(source => source.key === 'ifrs') &&
  (apiData.coverage || []).some(source => source.key === 'crossref'),
  (apiData.coverage || []).map(source => source.key).join(', '));
check('Market correction preview cites a relevant registry source',
  byId['rv-market']?.sources?.some(source => source.key === 'nasdaq'),
  JSON.stringify(byId['rv-market']?.sources?.map(source => source.key)));
const caseApiResponse = await fetch(`${BASE}/api/revalidate-category`, {
  method: 'POST',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    online: false,
    cards: [{
      id: 'rv-case',
      articleId: 'a',
      articleTitle: 'Fixture',
      term: 'operational transformation',
      en: 'Operational transformation',
      category: 'finance',
      cardType: 'concept',
      one: 'Operational transformation is a change in internal workflows and production processes.',
      body: 'Teams redesign internal workflow and production processes without describing a financial asset, financing relationship, or complete analysis method.',
      cases: 'Nominal wages rose 5% and consumer prices rose 7%, so real wages necessarily fell 2%. The change was followed by a wider credit spread.'
    }]
  })
});
const caseApiData = await caseApiResponse.json();
const caseResult = (caseApiData.results || [])[0];
check('Case text cannot change the card category',
  caseResult?.suggested?.category === 'background',
  JSON.stringify(caseResult?.suggested));
check('Revalidation flags unsupported numeric cases without a source or assumption label',
  caseResult?.contentWarnings?.some(message => message.includes('具体百分比')),
  JSON.stringify(caseResult?.contentWarnings));

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));
await page.goto(BASE, { waitUntil: 'networkidle' });
await page.locator('.nav-item[data-view="knowledge"]').click();
check('Each knowledge card exposes an in-card category verification action',
  await page.locator('[data-revalidate-card]').count() > 0);
await page.locator('[data-revalidate-card]').first().click();
check('In-card verification opens the same revalidation flow scoped to one card',
  await page.locator('#categoryRevalidationModal').isVisible() &&
  await page.locator('#revalidationScopeSeg').isHidden());
await page.locator('#categoryRevalidationModal .modal-head [data-close]').click();
await page.locator('[data-know-detail]').first().click();
check('Knowledge detail separates classification status from detail-source verification',
  (await page.locator('.knowledge-research-badge').first().innerText()).includes('详解来源') &&
  (await page.locator('.knowledge-verification-badge').first().innerText()).includes('分类') &&
  await page.locator('#btnRevalidateCurrentCard').count() === 1);
const detailControlBoxes = await page.locator('.knowledge-detail-hero .knowledge-meta-line > *')
  .evaluateAll(elements => elements.map(element => {
    const box = element.getBoundingClientRect();
    return { width: box.width, height: box.height };
  }));
check('Knowledge detail header controls share height and content-based widths',
  detailControlBoxes.length >= 5 &&
  detailControlBoxes.every(box => box.width >= 40 && box.width <= 130) &&
  detailControlBoxes.every(box => Math.abs(box.height - 28) <= 1),
  JSON.stringify(detailControlBoxes));
await page.screenshot({ path: 'tests/shots/feedback-final/knowledge-detail-controls-v51.png' });
await page.locator('#btnRevalidateCurrentCard').click();
check('Knowledge detail can launch in-card category verification',
  await page.locator('#categoryRevalidationModal').isVisible() &&
  await page.locator('#revalidationScopeSeg').isHidden());
await page.locator('#categoryRevalidationModal .modal-head [data-close]').click();
await page.locator('#btnKnowledgeBack').click();
if (!(await page.locator('#knowledgeAdvancedFilters').evaluate(el => el.open))) {
  await page.locator('#knowledgeAdvancedFilters summary').click();
}
await page.locator('#btnRevalidateKnowledgeCategories').click();
check('Knowledge base exposes a category revalidation modal',
  await page.locator('#categoryRevalidationModal').isVisible() &&
  (await page.locator('#revalidationSourceCoverage').innerText()).includes('SEC') &&
  (await page.locator('#revalidationSourceCoverage').innerText()).includes('Crossref'));
await page.locator('#categoryRevalidationModal .modal-head [data-close]').click();
const filterFixture = await page.evaluate(() => {
  const card = allKnowledge()[0];
  return {
    articleId: card._aid,
    cardId: card.id,
    term: card.term,
    articleTitle: card._title,
    category: knowledgeCategoriesFor(card)[0],
    categoryLabel: document.querySelector(`#kbCategorySeg button[data-kcat="${knowledgeCategoriesFor(card)[0]}"]`)?.textContent || '',
    cardType: card.cardType || 'concept',
    cardTypeLabel: knowledgeTypeLabel(card.cardType || 'concept'),
    topic: card._topic,
    topicLabel: (TOPICS.find(topic => topic.id === card._topic) || {}).name || ''
  };
});
await page.selectOption('#kbArticleFilter', filterFixture.articleId);
const knowledgeToolbarRows = await page.evaluate(() => {
  const search = document.querySelector('#kbSearch').getBoundingClientRect();
  const article = document.querySelector('#kbArticleFilter').getBoundingClientRect();
  return { searchTop: search.top, searchBottom: search.bottom, articleTop: article.top };
});
check('Knowledge article selector sits on a separate toolbar row',
  knowledgeToolbarRows.articleTop >= knowledgeToolbarRows.searchBottom,
  JSON.stringify(knowledgeToolbarRows));
await page.locator(`#kbCategorySeg button[data-kcat="${filterFixture.category}"]`).click();
await page.fill('#kbSearch', filterFixture.term);
const currentFilter = await page.evaluate(({ articleId, category, term }) => ({
  cards: filteredKnowledge().map(card => ({
    articleId: card._aid,
    categories: knowledgeCategoriesFor(card),
    text: [card.term, card.en, card.one, card.body, (card.match || []).join('')].join(' ').toLowerCase()
  })),
  articleOptions: [...document.querySelectorAll('#kbArticleFilter option')].map(option => option.value)
}), filterFixture);
check('Knowledge filters support article, category, and search together',
  currentFilter.cards.length > 0 &&
  currentFilter.cards.every(card =>
    card.articleId === filterFixture.articleId &&
    card.categories.includes(filterFixture.category) &&
    card.text.includes(filterFixture.term.toLowerCase())) &&
  currentFilter.articleOptions.includes(filterFixture.articleId),
  JSON.stringify(currentFilter));
const fixture = filterFixture;
await page.locator('#btnRevalidateKnowledgeCategories').click();
const filteredScopeSummary = await page.locator('#revalidationScopeSummary').innerText();
check('Current-filter revalidation shows the active article, category, search, and card count',
  filteredScopeSummary.includes(filterFixture.articleTitle) &&
  filteredScopeSummary.includes(filterFixture.categoryLabel) &&
  filteredScopeSummary.includes(filterFixture.term) &&
  filteredScopeSummary.includes('1 张知识卡'),
  filteredScopeSummary);
check('Revalidation filters start collapsed behind a filter button',
  await page.locator('#btnToggleRevalidationFilters').isVisible() &&
  await page.locator('#revalidationFilterPanel').isHidden());
await page.locator('#btnToggleRevalidationFilters').click();
check('Revalidation filter button opens the combined filter panel',
  await page.locator('#revalidationFilterPanel').isVisible() &&
  await page.locator('#revalidationKnowledgeCategorySeg').isVisible() &&
  await page.locator('#revalidationCardTypeSeg').isVisible() &&
  await page.locator('#revalidationArticleSearch').isVisible() &&
  await page.locator('#revalidationArticleSelect').isVisible() &&
  await page.locator('#revalidationTopicSelect').isVisible());
await page.screenshot({ path: 'tests/shots/feedback-final/category-revalidation-filters-v56.png' });
await page.fill('#revalidationArticleSearch', filterFixture.articleTitle);
const searchedArticleOptions = await page.locator('#revalidationArticleSelect option')
  .evaluateAll(options => options.map(option => option.value));
check('Revalidation article search narrows the article selector',
  searchedArticleOptions.includes('all') &&
  searchedArticleOptions.includes(filterFixture.articleId),
  JSON.stringify(searchedArticleOptions));
await page.selectOption('#revalidationArticleSelect', filterFixture.articleId);
await page.locator(`#revalidationCardTypeSeg button[data-rcardtype="${filterFixture.cardType}"]`).click();
await page.selectOption('#revalidationTopicSelect', filterFixture.topic);
const filteredPanelSummary = await page.locator('#revalidationScopeSummary').innerText();
check('Revalidation combines knowledge category, card type, article, and article topic filters',
  filteredPanelSummary.includes(filterFixture.categoryLabel) &&
  filteredPanelSummary.includes(filterFixture.cardTypeLabel) &&
  filteredPanelSummary.includes(filterFixture.topicLabel) &&
  filteredPanelSummary.includes(filterFixture.articleTitle) &&
  filteredPanelSummary.includes('1 张知识卡') &&
  (await page.locator('#revalidationFilterCount').innerText()) === '4',
  `${filteredPanelSummary} | count=${await page.locator('#revalidationFilterCount').innerText()}`);
await page.locator('#btnResetRevalidationFilters').click();
const resetRevalidationFilters = await page.evaluate(() => ({
  article: document.querySelector('#revalidationArticleSelect').value,
  category: document.querySelector('#revalidationKnowledgeCategorySeg button.on')?.dataset.rkcat || '',
  cardType: document.querySelector('#revalidationCardTypeSeg button.on')?.dataset.rcardtype || '',
  topic: document.querySelector('#revalidationTopicSelect').value,
  search: document.querySelector('#revalidationArticleSearch').value,
  count: document.querySelector('#revalidationFilterCount').textContent
}));
check('Revalidation reset restores the current knowledge-library filter baseline',
  resetRevalidationFilters.article === filterFixture.articleId &&
  resetRevalidationFilters.category === filterFixture.category &&
  resetRevalidationFilters.cardType === 'all' &&
  resetRevalidationFilters.topic === 'all' &&
  resetRevalidationFilters.search === '' &&
  resetRevalidationFilters.count === '2',
  JSON.stringify(resetRevalidationFilters));
await page.fill('#revalidationArticleSearch', filterFixture.articleTitle);
await page.selectOption('#revalidationArticleSelect', filterFixture.articleId);
await page.locator(`#revalidationCardTypeSeg button[data-rcardtype="${filterFixture.cardType}"]`).click();
await page.selectOption('#revalidationTopicSelect', filterFixture.topic);
let revalidationRequest = null;
await page.route('**/api/revalidate-category', route => {
  revalidationRequest = route.request().postDataJSON();
  return route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
    ok: true,
    coverage: [
      { key: 'sec', title: 'SEC', scope: '证券监管与披露', url: 'https://www.sec.gov/', kind: 'official' }
    ],
    results: [{
      articleId: fixture.articleId,
      articleTitle: fixture.articleTitle,
      cardId: fixture.cardId,
      term: fixture.term,
      originalContent: {
        one: 'ETF 的一句话说明。',
        body: 'ETF 当前正文：通过一级市场申购赎回连接净值与市价。',
        cases: 'ETF 当前案例。'
      },
      current: { category: 'background', categories: ['background'], cardType: 'concept' },
      suggested: { category: 'finance', categories: ['finance'], cardType: 'concept' },
      analysis: '核验补充：ETF 的价值由底层资产净值与二级市场价格共同决定，流动性来自申购赎回和交易机制。',
      categoryReason: '规则核验后属于金融指标。',
      categoryConfidence: 0.96,
      changed: true,
      recommendation: 'change',
      evidence: {
        main: [{ source: 'one', text: 'ETF 跟踪净值与市价。' }],
        cross: [{ source: 'body', text: '申购赎回影响流动性与定价。' }],
        negative: [],
        sufficient: false,
        independentSufficient: true,
        independent: {
          votes: 2,
          sufficient: true
        },
        mainReason: '一句话直接解释金融资产定价对象。',
        crossReason: '正文独立说明流动性与定价关系。',
        negativeReason: '',
        recommendation: 'change',
        sourcePolicy: 'research-entry-points-only'
      },
      contentWarnings: [],
      sources: [
        { key: 'sec', title: 'SEC', url: 'https://www.sec.gov/', sourceType: 'registry' },
        { title: 'ETF pricing research', url: 'https://example.test/etf-pricing', sourceType: 'live', verified: true }
      ],
      online: 'verified',
      verifiedSources: 1
    }]
    })
  });
});
await page.locator('#btnRunCategoryRevalidation').click();
await page.locator('[data-revalidation-pick]').waitFor({ state: 'visible' });
check('Category revalidation preview defaults to explicit changes',
  await page.locator('[data-revalidation-pick]:checked').count() === 1 &&
  !(await page.locator('[data-revalidation-pick]').isDisabled()) &&
  (await page.locator('#revalidationPreview').innerText()).includes('建议修改') &&
  (await page.locator('#revalidationPreview').innerText()).includes('ETF 跟踪净值与市价') &&
  (await page.locator('#revalidationPreview').innerText()).includes('正文独立说明流动性'));
check('Current knowledge filters scope the revalidation request',
  revalidationRequest?.cards?.length === 1 &&
  revalidationRequest.cards[0]?.articleId === fixture.articleId &&
  revalidationRequest.cards[0]?.id === fixture.cardId,
  JSON.stringify(revalidationRequest));
await page.evaluate(({ cardId }) => {
  S.knowledgeDetails[cardId] = {
    ...(S.knowledgeDetails[cardId] || {}),
    detail: '旧的详解内容，不应压过核验后的新分析。',
    generatedAt: Date.now() - 60000
  };
  save();
}, fixture);
await page.locator('#btnApplyCategoryRevalidation').click();
const applied = await page.evaluate(({ articleId, cardId }) => ({
  override: S.knowledgeOverrides?.[articleId]?.[cardId] || null,
  category: ARTICLES.find(article => article.id === articleId)?.knowledge
    .find(card => card.id === cardId)?.category,
  verification: ARTICLES.find(article => article.id === articleId)?.knowledge
    .find(card => card.id === cardId)?.verification || null,
  backups: S.knowledgeRevalidationBackups?.length || 0
}), fixture);
check('Category revalidation applies and persists a classified override',
  applied.override?.category === 'finance' &&
  applied.override?.categoryLocked === true &&
  applied.category === 'finance' &&
  applied.backups === 1,
  JSON.stringify(applied));
check('Category revalidation persists searched evidence, sources and analysis with the classification',
  applied.verification?.analysis === '核验补充：ETF 的价值由底层资产净值与二级市场价格共同决定，流动性来自申购赎回和交易机制。' &&
  applied.verification?.sources?.some(source => source.url === 'https://example.test/etf-pricing') &&
  applied.verification?.evidence?.main?.some(item => item.text.includes('ETF 跟踪净值与市价')) &&
  applied.verification?.verifiedAt > 0,
  JSON.stringify(applied.verification));
await page.locator('#categoryRevalidationModal .modal-head [data-close]').click();
await page.evaluate(cardId => openKnowledgeDetail(cardId), fixture.cardId);
const verifiedDetailText = await page.locator('#knowledgeDetailContent').innerText();
check('Knowledge detail prioritizes the latest revalidation analysis and sources',
  verifiedDetailText.includes('核验补充分析') &&
  verifiedDetailText.includes('ETF 的价值由底层资产净值与二级市场价格共同决定') &&
  verifiedDetailText.includes('ETF pricing research') &&
  verifiedDetailText.includes('ETF 跟踪净值与市价') &&
  !verifiedDetailText.includes('当前解释基于文章、知识卡与已提供的权威来源') &&
  !verifiedDetailText.includes('旧的详解内容'),
  verifiedDetailText.slice(0, 800));
const emptyVerificationText = await page.evaluate(() => {
  const original = activeKnowledge?.verification;
  if (activeKnowledge) activeKnowledge.verification = { ...original, analysis: '', reason: '' };
  renderKnowledgeDetail();
  const text = document.querySelector('#knowledgeDetailContent')?.textContent || '';
  if (activeKnowledge) activeKnowledge.verification = original;
  renderKnowledgeDetail();
  return text;
});
check('Knowledge verification omits an empty analysis placeholder',
  !emptyVerificationText.includes('本次核验没有返回新的分析文本'));
let verificationDetailRequest = null;
await page.route('**/api/knowledge', async route => {
  verificationDetailRequest = route.request().postDataJSON();
  await route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ ok: false, error: 'verification detail request captured' })
  });
});
await page.locator('#btnGenerateKnowledgeDetail').click();
await page.waitForFunction(() => Boolean(document.querySelector('#knowledgeAskStatus')?.textContent));
check('Refreshing the detail sends the merged verification package as primary context',
  verificationDetailRequest?.knowledge?.verification?.analysis.includes('ETF 的价值') &&
  verificationDetailRequest.knowledge.verification.sources.some(source => source.url === 'https://example.test/etf-pricing'),
  JSON.stringify(verificationDetailRequest?.knowledge?.verification || null));
await page.unroute('**/api/knowledge');
await page.evaluate(() => closeKnowledgeDetail());
await page.evaluate(() => document.querySelector('#btnUndoCategoryRevalidation').click());
const undone = await page.evaluate(({ articleId, cardId }) => ({
  override: S.knowledgeOverrides?.[articleId]?.[cardId] || null,
  verification: ARTICLES.find(article => article.id === articleId)?.knowledge
    .find(card => card.id === cardId)?.verification || null,
  backups: S.knowledgeRevalidationBackups?.length || 0
}), fixture);
check('Category revalidation can undo its last applied change',
  !undone.override && !undone.verification && undone.backups === 0,
  JSON.stringify(undone));
await page.unroute('**/api/revalidate-category');
await page.route('**/api/revalidate-category', route => route.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({
    ok: true,
    coverage: [{ key: 'sec', title: 'SEC', scope: '证券监管与披露', url: 'https://www.sec.gov/', kind: 'official' }],
    results: [{
      articleId: fixture.articleId,
      articleTitle: fixture.articleTitle,
      cardId: fixture.cardId,
      term: fixture.term,
      originalContent: {
        one: 'ETF 的一句话说明。',
        body: 'ETF 当前正文：通过一级市场申购赎回连接净值与市价。',
        cases: 'ETF 当前案例。'
      },
      current: { category: 'background', categories: ['background'], cardType: 'concept' },
      suggested: { category: 'background', categories: ['background'], cardType: 'concept' },
      analysis: '核验分析：实际工资是劳动市场、家庭实际收入和物价调整后的经济指标。',
      categoryReason: '分类保持背景层。',
      categoryConfidence: 0.88,
      changed: false,
      recommendation: 'keep',
      evidence: {
        main: [{ source: 'body', text: '实际工资正文说明劳动收入与物价调整。' }],
        cross: [],
        model: [{ source: 'model', text: '模型分析支持背景层。' }],
        research: [{ sourceIndex: 1, text: '实际工资属于劳动经济指标。', selected: true }],
        negative: [],
        sufficient: true,
        independentSufficient: true,
        independent: { votes: 2, sufficient: true },
        mainReason: '正文解释实际工资的经济属性。',
        crossReason: '没有交叉分类。',
        negativeReason: '',
        recommendation: 'keep'
      },
      contentWarnings: [],
      sources: [
        { title: 'BLS wages', url: 'https://www.bls.gov/opub/reports/wages/', sourceType: 'registry' },
        { title: 'Wage indicator study', url: 'https://example.test/wage-study', sourceType: 'live', verified: true }
      ],
      online: 'verified',
      verifiedSources: 1
    }]
  })
}));
if (await page.locator('#categoryRevalidationModal').isHidden()) {
  await page.locator('#btnRevalidateKnowledgeCategories').click();
}
await page.locator('#btnRunCategoryRevalidation').click();
const unchangedPick = page.locator('[data-revalidation-pick]');
await unchangedPick.waitFor({ state: 'visible' });
check('Verified evidence can be merged without changing a confirmed category',
  await unchangedPick.isEnabled() && !(await unchangedPick.isChecked()),
  JSON.stringify(await page.evaluate(() => ({
    disabled: document.querySelector('[data-revalidation-pick]')?.disabled,
    checked: document.querySelector('[data-revalidation-pick]')?.checked
  }))));
await unchangedPick.check();
await page.locator('#btnApplyCategoryRevalidation').click();
const unchangedMerge = await page.evaluate(({ articleId, cardId }) => {
  const card = ARTICLES.find(article => article.id === articleId)?.knowledge.find(item => item.id === cardId);
  return {
    category: card?.category,
    verification: card?.verification || null,
    body: card?.body || ''
  };
}, fixture);
check('Applying an unchanged category still merges the new analysis and sources',
  unchangedMerge.category === 'background' &&
  unchangedMerge.verification?.analysis.includes('实际工资是劳动市场') &&
  unchangedMerge.verification?.sources.some(source => source.url === 'https://example.test/wage-study'),
  JSON.stringify(unchangedMerge));
await page.evaluate(() => document.querySelector('#btnUndoCategoryRevalidation').click());
await page.unroute('**/api/revalidate-category');
await page.route('**/api/revalidate-category', route => route.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({
    ok: true,
    coverage: [{ key: 'sec', title: 'SEC', scope: '证券监管与披露', url: 'https://www.sec.gov/', kind: 'official' }],
    results: [{
      articleId: fixture.articleId,
      articleTitle: fixture.articleTitle,
      cardId: fixture.cardId,
      term: fixture.term,
      originalContent: {
        one: 'ETF 旧的一句话。',
        body: 'ETF 旧正文。',
        cases: 'ETF 旧案例。'
      },
      current: { category: 'background', categories: ['background'], cardType: 'concept' },
      suggested: { category: 'finance', categories: ['finance'], cardType: 'concept' },
      analysis: '核验分析：ETF 是金融资产定价与流动性机制的应用。',
      categoryReason: 'ETF 属于金融资产。',
      categoryConfidence: 0.96,
      changed: true,
      recommendation: 'review',
      evidence: {
        main: [{ source: 'body', text: 'ETF 正文与术语不一致。' }],
        cross: [],
        model: [],
        research: [],
        negative: [],
        sufficient: true,
        independentSufficient: true,
        independent: { votes: 2, sufficient: true },
        mainReason: '术语属于金融资产。',
        crossReason: '没有交叉分类。',
        negativeReason: '',
        recommendation: 'review'
      },
      contentWarnings: ['正文与术语明显错配'],
      contentFix: {
        one: 'ETF 是可在交易所买卖的基金份额。',
        body: 'ETF 通过申购赎回和二级市场交易连接底层资产净值与市场价格。',
        cases: '核验后的 ETF 案例。',
        source: 'verified-draft'
      },
      sources: [{ title: 'SEC ETF', url: 'https://www.sec.gov/etf', sourceType: 'registry' }],
      online: 'registry',
      verifiedSources: 0
    }]
  })
}));
await page.locator('#btnRunCategoryRevalidation').click();
const contentPick = page.locator('[data-revalidation-pick]');
await contentPick.waitFor({ state: 'visible' });
await contentPick.check();
await page.locator('#btnApplyCategoryRevalidation').click();
const autoContentMerge = await page.evaluate(({ articleId, cardId }) => {
  const card = ARTICLES.find(article => article.id === articleId)?.knowledge.find(item => item.id === cardId);
  return {
    one: card?.one,
    body: card?.body,
    cases: card?.cases,
    category: card?.category,
    verification: card?.verification || null,
    override: S.knowledgeOverrides?.[articleId]?.[cardId] || null
  };
}, fixture);
check('Confirming a category also merges the verified content fix without a second action',
  autoContentMerge.category === 'finance' &&
  autoContentMerge.one === 'ETF 是可在交易所买卖的基金份额。' &&
  autoContentMerge.body.includes('底层资产净值与市场价格') &&
  autoContentMerge.cases === '核验后的 ETF 案例。' &&
  autoContentMerge.verification?.analysis.includes('ETF 是金融资产定价') &&
  autoContentMerge.override?.contentFixSource === 'verified-draft',
  JSON.stringify(autoContentMerge));
await page.evaluate(() => document.querySelector('#btnUndoCategoryRevalidation').click());
await page.unroute('**/api/revalidate-category');
await page.route('**/api/revalidate-category', route => route.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({
    ok: true,
    coverage: [{ key: 'sec', title: 'SEC', scope: '证券监管与披露', url: 'https://www.sec.gov/', kind: 'official' }],
    results: [{
      articleId: fixture.articleId,
      articleTitle: fixture.articleTitle,
      cardId: fixture.cardId,
      term: fixture.term,
      originalContent: {
        one: 'ETF 的一句话说明。',
        body: 'ETF 当前正文：通过一级市场申购赎回连接净值与市价。',
        cases: 'ETF 当前案例。'
      },
      current: { category: 'background', categories: ['background'], cardType: 'concept' },
      suggested: { category: 'background', categories: ['background'], cardType: 'concept' },
      categoryReason: '正文没有足够证据支持金融本体。',
      categoryConfidence: null,
      changed: false,
      recommendation: 'keep',
      evidence: {
        main: [],
        cross: [],
        negative: [],
        sufficient: false,
        independentSufficient: false,
        mainReason: '未找到足以解释术语本体的正文证据。',
        crossReason: '没有提出交叉分类。',
        negativeReason: '',
        recommendation: 'keep',
        sourcePolicy: 'primary-text-with-model-and-research-corroboration'
      },
      contentWarnings: [],
      sources: [],
      online: 'registry',
      verifiedSources: 0
    }]
  })
}));
await page.locator('#btnRunCategoryRevalidation').click();
await page.locator('#revalidationPreview').getByText('外部来源不足').waitFor({ state: 'visible' });
check('Insufficient category evidence remains unselected and visible in preview',
  await page.locator('[data-revalidation-pick]:checked').count() === 0 &&
  (await page.locator('#revalidationPreview').innerText()).includes('未找到足以解释术语本体的正文证据') &&
  (await page.locator('#revalidationPreview').innerText()).includes('无置信度') &&
  !(await page.locator('#revalidationPreview').innerText()).includes('· 0%') &&
  (await page.locator('#revalidationPreview').innerText()).includes('0 票，最低 2 票'));
await page.unroute('**/api/revalidate-category');
await page.route('**/api/revalidate-category', route => route.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({
    ok: true,
    coverage: [{ key: 'sec', title: 'SEC', scope: '证券监管与披露', url: 'https://www.sec.gov/', kind: 'official' }],
    results: [{
      articleId: fixture.articleId,
      articleTitle: fixture.articleTitle,
      cardId: fixture.cardId,
      term: fixture.term,
      originalContent: {
        one: 'ETF 的一句话说明。',
        body: 'ETF 当前正文：通过一级市场申购赎回连接净值与市价。',
        cases: 'ETF 当前案例。'
      },
      current: { category: 'background', categories: ['background'], cardType: 'concept' },
      suggested: { category: 'finance', categories: ['finance'], cardType: 'concept' },
      categoryReason: '规则核验后属于金融指标。',
      categoryConfidence: 0.96,
      changed: true,
      recommendation: 'review',
      evidence: {
        main: [{ source: 'one', text: 'ETF 跟踪净值与市价。' }],
        cross: [],
        negative: [],
        sufficient: true,
        mainReason: '一句话直接解释金融资产定价对象。',
        crossReason: '没有提出交叉分类。',
        negativeReason: '',
        recommendation: 'review',
        sourcePolicy: 'research-entry-points-only'
      },
      contentWarnings: ['正文与术语明显错配'],
      contentFix: {
        one: '核验后的一句话解释。',
        body: '核验后的专业正文，用户确认前不会写入。',
        cases: '核验后的案例。',
        source: 'verified-draft'
      },
      sources: [{ key: 'sec', title: 'SEC', url: 'https://www.sec.gov/', sourceType: 'registry' }],
      online: 'registry',
      verifiedSources: 0
    }]
  })
}));
await page.locator('#btnRunCategoryRevalidation').click();
await page.locator('[data-review-content-fix]').waitFor({ state: 'visible' });
check('Mismatched content is not selected automatically and offers a review window',
  await page.locator('[data-revalidation-pick]:checked').count() === 0 &&
  (await page.locator('#revalidationPreview').innerText()).includes('应用核验时会一并合并') &&
  (await page.locator('#revalidationPreview').innerText()).includes('对比并合并'));
await page.locator('[data-review-content-fix]').click();
check('Suggested card content opens in a separate confirmation window',
  await page.locator('#contentFixModal').isVisible() &&
  (await page.locator('#contentFixTitle').innerText()).includes('正文与案例核验') &&
  (await page.locator('#contentFixSuggested').innerText()).includes('用户确认前不会写入') &&
  (await page.locator('#contentFixOriginal').innerText()).includes('ETF 当前正文') &&
  await page.locator('#contentFixModal .modal-body').evaluate(el => el.getBoundingClientRect().width >= 700));
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(80);
const mobileContentFix = await page.evaluate(() => ({
  overflow: document.documentElement.scrollWidth - window.innerWidth,
  columns: getComputedStyle(document.querySelector('.content-fix-grid')).gridTemplateColumns,
  width: document.querySelector('#contentFixModal .modal-body').getBoundingClientRect().width
}));
check('Content confirmation window stays readable and single-column on mobile',
  mobileContentFix.overflow === 0 &&
  mobileContentFix.columns.split(' ').length === 1 &&
  mobileContentFix.width <= 350,
  JSON.stringify(mobileContentFix));
await page.setViewportSize({ width: 1440, height: 900 });
await page.waitForTimeout(80);
await page.locator('#btnApplyContentFix').click();
const fixedContent = await page.evaluate(({ articleId, cardId }) => {
  const card = ARTICLES.find(article => article.id === articleId)?.knowledge.find(item => item.id === cardId);
  return {
    one: card?.one,
    body: card?.body,
    override: S.knowledgeOverrides?.[articleId]?.[cardId] || null,
    backups: S.knowledgeContentFixBackups?.length || 0
  };
}, fixture);
check('Confirmed content fix updates the card and is persisted separately from classification',
  fixedContent.body === '核验后的专业正文，用户确认前不会写入。' &&
  fixedContent.override?.contentFixSource === 'verified-draft' &&
  fixedContent.backups === 1 &&
  !fixedContent.override?.category,
  JSON.stringify(fixedContent));
await page.unroute('**/api/revalidate-category');
await page.route('**/api/revalidate-category', route => route.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({
    ok: true,
    coverage: [{ key: 'sec', title: 'SEC', scope: '证券监管与披露', url: 'https://www.sec.gov/' }],
    results: [{
      articleId: fixture.articleId,
      articleTitle: fixture.articleTitle,
      cardId: fixture.cardId,
      term: fixture.term,
      originalContent: {
        one: '保留原分类的一句话。',
        body: '保留原分类的正文，但可以继续完善。',
        cases: '保留原分类的案例。'
      },
      current: { category: 'background', categories: ['background'], cardType: 'concept' },
      suggested: { category: 'background', categories: ['background'], cardType: 'concept' },
      categoryReason: '分类保持背景层不变。',
      categoryConfidence: 0.64,
      changed: false,
      recommendation: 'keep',
      evidence: {
        main: [{ source: 'body', text: '正文说明制度背景及其经济影响。' }],
        cross: [],
        negative: [],
        sufficient: true,
        independentSufficient: false,
        mainReason: '分类依据保持背景层。',
        crossReason: '没有提出交叉分类。',
        negativeReason: '',
        recommendation: 'keep'
      },
      contentWarnings: [],
      contentFix: {
        one: '建议补充后的一句话。',
        body: '建议补充后的完整正文。',
        cases: '建议补充后的案例。',
        source: 'verified-draft'
      },
      sources: [{
        key: 'sec',
        title: 'SEC 官方说明',
        url: 'https://www.sec.gov/',
        sourceType: 'registry'
      }],
      online: 'registry',
      verifiedSources: 0
    }]
  })
}));
await page.locator('#btnRunCategoryRevalidation').click();
await page.locator('[data-content-fix-pick]').waitFor({ state: 'visible' });
check('Content improvement can be selected even when category stays unchanged',
  await page.locator('[data-content-fix-pick]').isEnabled() &&
  await page.locator('[data-revalidation-pick]').isEnabled(),
  JSON.stringify(await page.evaluate(() => ({
    content: document.querySelector('[data-content-fix-pick]')?.disabled,
    category: document.querySelector('[data-revalidation-pick]')?.disabled
  }))));
await page.locator('[data-review-content-fix]').click();
await page.locator('#contentFixModal').waitFor({ state: 'visible' });
const mergeWindow = await page.evaluate(() => ({
  evidence: document.querySelector('#contentFixEvidence')?.textContent || '',
  fields: [...document.querySelectorAll('[data-content-merge-input]')].map(input => input.dataset.contentMergeInput),
  body: document.querySelector('[data-content-merge-input="body"]')?.value || ''
}));
check('Content comparison includes retrieved evidence and editable field merges',
  mergeWindow.evidence.includes('SEC 官方说明') &&
  mergeWindow.evidence.includes('正文说明制度背景') &&
  JSON.stringify(mergeWindow.fields) === JSON.stringify(['one', 'body', 'cases']) &&
  mergeWindow.body.includes('建议补充后的完整正文'),
  JSON.stringify(mergeWindow));
await page.fill('[data-content-merge-input="body"]', '人工辨析后的合并正文。');
await page.uncheck('[data-content-merge-select="cases"]');
await page.locator('#btnApplyContentFix').click();
const mergedContent = await page.evaluate(({ articleId, cardId }) => {
  const card = ARTICLES.find(article => article.id === articleId)?.knowledge.find(item => item.id === cardId);
  return {
    body: card?.body,
    cases: card?.cases,
    override: S.knowledgeOverrides?.[articleId]?.[cardId] || null
  };
}, fixture);
check('Manual field merge keeps or replaces content according to user choices',
  mergedContent.body === '人工辨析后的合并正文。' &&
  mergedContent.cases === '保留原分类的案例。' &&
  mergedContent.override?.contentFixSource === 'verified-draft',
  JSON.stringify(mergedContent));
let detailRequest = null;
await page.route('**/api/knowledge', async route => {
  detailRequest = route.request().postDataJSON();
  await route.fulfill({
    status: 500,
    contentType: 'application/json',
    body: JSON.stringify({ ok: false, error: 'detail request captured' })
  });
});
await page.locator('#categoryRevalidationModal .modal-head [data-close]').click();
await page.evaluate(id => openKnowledgeDetail(id), fixture.cardId);
await page.locator('#btnGenerateKnowledgeDetail').click();
await page.waitForFunction(() => Boolean(document.querySelector('#knowledgeAskStatus')?.textContent));
check('Knowledge detail generation uses the manually merged content',
  detailRequest?.knowledge?.body === '人工辨析后的合并正文。' &&
  detailRequest?.knowledge?.cases === '保留原分类的案例。',
  JSON.stringify(detailRequest?.knowledge || null));
await page.unroute('**/api/knowledge');
await page.locator('#btnKnowledgeBack').click();
await page.unroute('**/api/revalidate-category');
let delayedRevalidationRoute = null;
let observeDelayedRevalidation;
const delayedRevalidationObserved = new Promise(resolve => { observeDelayedRevalidation = resolve; });
await page.route('**/api/revalidate-category', route => {
  delayedRevalidationRoute = route;
  observeDelayedRevalidation();
});
if (!(await page.locator('#knowledgeAdvancedFilters').evaluate(el => el.open))) {
  await page.locator('#knowledgeAdvancedFilters summary').click();
}
await page.locator('#btnRevalidateKnowledgeCategories').click();
await page.locator('#btnRunCategoryRevalidation').click();
await delayedRevalidationObserved;
await page.locator('#categoryRevalidationModal .modal-head [data-close]').click();
check('Category revalidation keeps running after the modal is closed',
  await page.locator('#categoryRevalidationModal').isHidden());
const delayedRequest = delayedRevalidationRoute.request().postDataJSON();
const delayedCard = delayedRequest.cards[0];
await delayedRevalidationRoute.fulfill({
  status: 200,
  contentType: 'application/json',
  body: JSON.stringify({
    ok: true,
    coverage: [{ key: 'sec', title: 'SEC', scope: '证券监管与披露', url: 'https://www.sec.gov/', kind: 'official' }],
    results: [{
      articleId: delayedCard.articleId,
      articleTitle: delayedCard.articleTitle,
      cardId: delayedCard.id,
      term: delayedCard.term,
      originalContent: { one: delayedCard.one, body: delayedCard.body, cases: delayedCard.cases },
      current: { category: delayedCard.category, categories: delayedCard.categories, cardType: delayedCard.cardType },
      suggested: { category: 'finance', categories: ['finance'], cardType: delayedCard.cardType },
      categoryReason: '后台核验完成后的持久化结果。',
      categoryConfidence: 0.96,
      changed: true,
      recommendation: 'change',
      evidence: {
        main: [{ source: 'body', text: delayedCard.body }],
        cross: [],
        negative: [],
        sufficient: false,
        independentSufficient: true,
        independent: { votes: 2, sufficient: true },
        mainReason: '正文用于一致性检查。',
        crossReason: '没有提出交叉分类。',
        negativeReason: '',
        recommendation: 'change',
        sourcePolicy: 'primary-text-with-model-and-research-corroboration'
      },
      contentWarnings: [],
      sources: [],
      online: 'registry',
      verifiedSources: 0
    }]
  })
});
await page.waitForFunction(() =>
  (S.tasks || []).some(task =>
    task.type === 'knowledge-revalidation' &&
    task.status === 'success' &&
    task.message.includes('核验完成')));
if (!(await page.locator('#knowledgeAdvancedFilters').evaluate(el => el.open))) {
  await page.locator('#knowledgeAdvancedFilters summary').click();
}
await page.locator('#btnRevalidateKnowledgeCategories').click();
await page.locator('#revalidationPreview').getByText(delayedCard.term).waitFor({ state: 'visible' });
const restoredRevalidation = await page.evaluate(() => ({
  previewResults: lastCategoryRevalidationSession?.results?.length || 0,
  modalVisible: !document.querySelector('#categoryRevalidationModal').hidden,
  status: document.querySelector('#revalidationStatus').textContent
}));
check('Reopening category revalidation restores the completed background preview',
  restoredRevalidation.previewResults === 1 &&
  restoredRevalidation.modalVisible &&
  restoredRevalidation.status.includes('已恢复'),
  JSON.stringify(restoredRevalidation));
check('Category revalidation UI has no JavaScript runtime errors',
  errors.length === 0,
  errors.slice(0, 3).join(' | '));

await context.close();
await browser.close();
const failures = results.filter(result => !result.pass);
console.log(`\n=== ${results.length - failures.length}/${results.length} passed ===`);
if (failures.length) process.exitCode = 1;
