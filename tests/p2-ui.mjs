import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const pwRequire = createRequire(process.env.PW_BASE || 'C:/Users/NORA/.workbuddy/binaries/node/workspace/');
const { chromium } = pwRequire('playwright-core');
const BASE = process.env.FINLENS_TEST_BASE || 'http://127.0.0.1:8787';

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const failures = [];
let passed = 0;

const test = async (name, run) => {
  try {
    await run();
    passed += 1;
    console.log(`PASS ${name}`);
  } catch (error) {
    failures.push({ name, error });
    console.error(`FAIL ${name}: ${error.message}`);
  }
};

const withPage = async (viewport, run) => {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  try {
    await page.goto(BASE, { waitUntil: 'networkidle' });
    await run(page);
    assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  } finally {
    await context.close();
  }
};

try {
  await test('reader groups secondary controls under a display settings disclosure', async () => {
    await withPage({ width: 1440, height: 900 }, async page => {
      const tools = page.locator('#displayTools');
      assert.equal(await tools.count(), 1, 'expected a #displayTools disclosure');
      assert.equal(await tools.locator('summary').count(), 1, 'expected a disclosure summary');
      for (const selector of ['#zhSeg', '#tglVocab', '#tglKnow', '#btnTts', '#fontMinus', '#fontPlus']) {
        assert.equal(await tools.locator(selector).count(), 1, `${selector} should live inside display tools`);
      }
      assert.equal(await page.locator('.doc-toolbar > .tb-group #zhSeg').count(), 0, 'translation controls should no longer be always visible');
    });
  });

  await test('small metadata uses readable contrast and font sizes', async () => {
    await withPage({ width: 1440, height: 900 }, async page => {
      const values = await page.evaluate(() => {
        const parse = value => {
          const hex = value.trim().replace('#', '');
          return [0, 2, 4].map(index => parseInt(hex.slice(index, index + 2), 16));
        };
        const luminance = rgb => {
          const channels = rgb.map(value => {
            const channel = value / 255;
            return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
          });
          return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
        };
        const root = getComputedStyle(document.documentElement);
        const muted = parse(root.getPropertyValue('--ink-3'));
        const panel = parse(root.getPropertyValue('--panel'));
        const lighter = Math.max(luminance(muted), luminance(panel));
        const darker = Math.min(luminance(muted), luminance(panel));
        return {
          contrast: (lighter + 0.05) / (darker + 0.05),
          labelSize: parseFloat(getComputedStyle(document.querySelector('.tb-label')).fontSize),
          deckSize: parseFloat(getComputedStyle(document.querySelector('.acard-deck')).fontSize)
        };
      });
      assert.ok(values.contrast >= 4.5, `ink-3 contrast ${values.contrast.toFixed(2)} should be at least 4.5`);
      assert.ok(values.labelSize >= 11, `toolbar label ${values.labelSize}px should be at least 11px`);
      assert.ok(values.deckSize >= 12, `article deck ${values.deckSize}px should be at least 12px`);
    });
  });

  await test('knowledge advanced filters are collapsed on first view', async () => {
    await withPage({ width: 1440, height: 900 }, async page => {
      await page.locator('.nav-item[data-view="knowledge"]').click();
      const filters = page.locator('#knowledgeAdvancedFilters');
      assert.equal(await filters.count(), 1, 'expected #knowledgeAdvancedFilters');
      assert.equal(await filters.getAttribute('open'), null, 'advanced filters should start collapsed');
      await filters.locator('summary').click();
      assert.equal(await filters.getAttribute('open'), '', 'advanced filters should open from their summary');
      assert.equal(await filters.locator('#kbArticleFilter').count(), 1, 'article filter should be inside advanced filters');
      assert.equal(await filters.locator('#btnRevalidateKnowledgeCategories').count(), 1, 'category revalidation should be inside advanced filters');
    });
  });

  await test('changing vocabulary focus requires an explicit preview before applying', async () => {
    await withPage({ width: 1440, height: 900 }, async page => {
      await page.locator('button[data-open-learning]').click();
      await page.locator('#setVocabFocus').selectOption('ielts');
      assert.equal(await page.locator('#btnPreviewVocabFocusSettings').count(), 1, 'expected a preview action');
      assert.equal(await page.locator('#vocabFocusStatus').getAttribute('data-state'), 'pending', 'setting should wait for preview confirmation');
      await page.locator('#btnPreviewVocabFocusSettings').click();
      await page.locator('#vocabManageModal').waitFor({ state: 'visible' });
      assert.equal(await page.locator('#vocabManageFocus').inputValue(), 'ielts');
    });
  });

  await test('technical connection fields sit behind an advanced disclosure', async () => {
    await withPage({ width: 1440, height: 900 }, async page => {
      await page.locator('button[data-open-engine]').first().click();
      const advanced = page.locator('#engineAdvancedConfig');
      assert.equal(await advanced.count(), 1, 'expected #engineAdvancedConfig');
      assert.equal(await advanced.getAttribute('open'), null, 'advanced config should start collapsed');
      assert.equal(await advanced.locator('#setApiKey').count(), 1, 'API key should live inside advanced config');
      assert.equal(await advanced.locator('#setBaseUrl').count(), 1, 'base URL should live inside advanced config');
      assert.equal(await advanced.locator('#btnLoadCcSwitch').count(), 1, 'CC Switch controls should live inside advanced config');
    });
  });

  await test('help opens a task-focused help panel instead of a transient toast', async () => {
    await withPage({ width: 1440, height: 900 }, async page => {
      await page.locator('#btnHelp').click();
      const help = page.locator('#helpDialog');
      assert.equal(await help.count(), 1, 'expected #helpDialog');
      assert.equal(await help.evaluate(element => element.open), true, 'help dialog should be open');
      assert.match(await help.innerText(), /快捷键/);
      assert.match(await help.innerText(), /导出/);
      await page.locator('#btnCloseHelp').click();
      assert.equal(await help.evaluate(element => element.open), false, 'help dialog should close');
    });
  });

  await test('export separates creation from archive and exposes a mobile action bar', async () => {
    await withPage({ width: 1440, height: 900 }, async page => {
      await page.locator('.nav-item[data-view="export"]').click();
      assert.equal(await page.locator('#exportTabs [data-export-tab="create"]').getAttribute('aria-selected'), 'true');
      assert.equal(await page.locator('#exportArchivePanel').isHidden(), true, 'archive should start hidden');
      await page.locator('#exportTabs [data-export-tab="archive"]').click();
      assert.equal(await page.locator('#exportArchivePanel').isVisible(), true, 'archive should open from its tab');
      assert.equal(await page.locator('#exportCreatePanel').isHidden(), true, 'creation should hide when archive is selected');

      await page.setViewportSize({ width: 390, height: 844 });
      await page.locator('#exportTabs [data-export-tab="create"]').click();
      const bar = page.locator('#exportActionBar');
      assert.equal(await bar.isVisible(), true, 'mobile export action bar should be visible');
      assert.equal(await bar.locator('#btnExportPdf').count(), 1);
      assert.equal(await bar.locator('#btnExportMd').count(), 1);
    });
  });

  await test('learning composition legend names all four activity series', async () => {
    await withPage({ width: 1440, height: 900 }, async page => {
      await page.locator('.nav-item[data-view="plan"]').click();
      const text = await page.locator('#learningActivityBand .plan-chart-key').innerText();
      for (const label of ['文章精读', '文章复习', '新学单词', '复习单词']) {
        assert.match(text, new RegExp(label));
      }
    });
  });

  await test('clearing selected vocabulary requires confirmation', async () => {
    await withPage({ width: 1440, height: 900 }, async page => {
      await page.evaluate(() => {
        const article = ARTICLES.find(item => item.id === 'eco-inflation');
        const id = wordKey(article.id, article.vocab[0].w);
        ensureWord(id);
        S.words[id] = { ...S.words[id], learnedAt: Date.now(), reviewEligible: true, lastReviewedAt: Date.now(), box: 1 };
        save();
        switchView('cards');
      });
      await page.locator('#btnVocabManage').click();
      await page.locator('#vocabWordList input[data-vocab-id]').first().check();
      let confirmation = '';
      page.once('dialog', async dialog => {
        confirmation = dialog.message();
        await dialog.dismiss();
      });
      await page.locator('#btnClearSelectedVocab').click();
      await page.waitForTimeout(150);
      assert.match(confirmation, /确定清除所选/);
      assert.equal(await page.locator('#vocabWordList input[data-vocab-id]').count(), 1, 'dismissing confirmation should preserve the word');
    });
  });
} finally {
  await browser.close();
}

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  for (const failure of failures) {
    console.error(`\n${failure.name}\n${failure.error.stack || failure.error.message}`);
  }
  process.exitCode = 1;
}
