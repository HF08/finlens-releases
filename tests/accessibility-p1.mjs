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

const prepareCardDeck = page => page.evaluate(() => {
  const article = ARTICLES.find(item => item.id === 'eco-inflation');
  const words = article.vocab.slice(0, 4).map(vocab => vocab.w);
  const ids = words.map(word => wordKey(article.id, word));
  ids.forEach(id => ensureWord(id));
  S.settings.deck = 'all';
  S.settings.vocabFilter = 'all';
  S.settings.cmode = 'flip';
  save();
  syncToolbar();
  resetCardRuntime();
  switchView('cards');
  renderCards();
  return ids;
});

try {
  await test('flashcards support keyboard flip and arrow ratings without global navigation', async () => {
    await withPage({ width: 1280, height: 900 }, async page => {
      const ids = await prepareCardDeck(page);
      const card = page.locator('.flashcard');
      await card.waitFor({ state: 'visible' });
      await card.focus();

      await page.keyboard.press('Enter');
      assert.equal(await page.locator('.flashcard').getAttribute('data-phase'), 'back');
      assert.equal(await page.evaluate(() => document.activeElement?.classList.contains('flashcard')), true);
      const firstId = await page.evaluate(() => wordKey(cur.id, document.querySelector('.fc-word').textContent.trim()));
      await page.keyboard.press('ArrowLeft');

      const first = await page.evaluate(id => ({
        view: activeView,
        score: S.words[id]?.lastScore,
        wrong: S.words[id]?.wrong || 0,
        phase: document.querySelector('.flashcard')?.dataset.phase,
        focused: document.activeElement?.classList.contains('flashcard')
      }), firstId);
      assert.deepEqual(first, {
        view: 'cards',
        score: 0,
        wrong: 1,
        phase: 'front',
        focused: true
      });

      await page.keyboard.press('Space');
      assert.equal(await page.locator('.flashcard').getAttribute('data-phase'), 'back');
      const secondId = await page.evaluate(() => wordKey(cur.id, document.querySelector('.fc-word').textContent.trim()));
      await page.keyboard.press('ArrowDown');
      const second = await page.evaluate(id => ({
        view: activeView,
        score: S.words[id]?.lastScore,
        right: S.words[id]?.right || 0
      }), secondId);
      assert.deepEqual(second, { view: 'cards', score: 1, right: 1 });

      await page.keyboard.press('Enter');
      assert.equal(await page.locator('.flashcard').getAttribute('data-phase'), 'back');
      const thirdId = await page.evaluate(() => wordKey(cur.id, document.querySelector('.fc-word').textContent.trim()));
      await page.keyboard.press('ArrowRight');
      const third = await page.evaluate(id => ({
        view: activeView,
        score: S.words[id]?.lastScore,
        right: S.words[id]?.right || 0
      }), thirdId);
      assert.deepEqual(third, { view: 'cards', score: 2, right: 1 });
    });
  });

  await test('flashcard ratings ignore modifiers and open modals', async () => {
    await withPage({ width: 1280, height: 900 }, async page => {
      const ids = await prepareCardDeck(page);
      await page.locator('.flashcard').focus();
      await page.keyboard.press('Enter');
      const beforeModified = await page.evaluate(() => cardPos);
      await page.keyboard.press('Control+ArrowLeft');
      assert.equal(await page.evaluate(() => cardPos), beforeModified);
      assert.equal(await page.evaluate(id => S.words[id]?.lastScore, ids[0]), undefined);

      await page.locator('#btnVocabManage').click();
      await page.locator('#vocabManageModal').waitFor({ state: 'visible' });
      assert.equal(await page.evaluate(() => document.activeElement?.closest('.modal')?.id), 'vocabManageModal');
      const beforeModalKey = await page.evaluate(() => cardPos);
      await page.keyboard.press('ArrowLeft');
      assert.equal(await page.evaluate(() => cardPos), beforeModalKey);
    });
  });

  await test('modals expose ARIA, trap focus, block global keys and restore focus', async () => {
    await withPage({ width: 1280, height: 900 }, async page => {
      const trigger = page.locator('button[data-open-engine]').first();
      await trigger.focus();
      await trigger.click();
      const modal = page.locator('#engineModal');
      await modal.waitFor({ state: 'visible' });
      await page.waitForFunction(() => Boolean(document.activeElement?.closest('#engineModal')));

      const semantics = await page.evaluate(() => {
        const element = document.querySelector('#engineModal');
        const titleId = element.getAttribute('aria-labelledby');
        return {
          role: element.getAttribute('role'),
          ariaModal: element.getAttribute('aria-modal'),
          title: titleId ? document.getElementById(titleId)?.textContent.trim() : '',
          appInert: document.querySelector('.app')?.inert === true,
          focusInside: Boolean(document.activeElement?.closest('#engineModal'))
        };
      });
      assert.equal(semantics.role, 'dialog');
      assert.equal(semantics.ariaModal, 'true');
      assert.ok(semantics.title);
      assert.equal(semantics.appInert, true);
      assert.equal(semantics.focusInside, true);

      const focusables = await page.evaluate(() => {
        const modal = document.querySelector('#engineModal');
        const nodes = [...modal.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], summary, [tabindex]:not([tabindex="-1"])'
        )].filter(node =>
          (!node.closest('details:not([open])') || node.matches('summary')) &&
          node.getClientRects().length
        );
        nodes.forEach((node, index) => { node.dataset.focusProbe = String(index); });
        return nodes.map(node => node.dataset.focusProbe);
      });
      assert.ok(focusables.length >= 2);
      await page.evaluate(() => {
        const nodes = [...document.querySelectorAll('#engineModal [data-focus-probe]')];
        nodes[nodes.length - 1].focus();
      });
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.focusProbe), focusables[0]);
      await page.keyboard.press('Shift+Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.focusProbe), focusables.at(-1));

      await page.keyboard.press('5');
      assert.equal(await page.evaluate(() => activeView), 'reader');

      await page.keyboard.press('Escape');
      await modal.waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => document.activeElement?.hasAttribute('data-open-engine')), true);
      assert.equal(await page.evaluate(() => document.querySelector('.app')?.inert === false), true);
    });
  });

  await test('reader action shows live progress without rebuilding the article list', async () => {
    await withPage({ width: 1280, height: 900 }, async page => {
      const done = page.locator('#btnDone');
      assert.equal((await done.innerText()).trim(), '读完可标记');
      assert.equal(await done.isDisabled(), true);
      await page.evaluate(() => {
        document.querySelector('#articleList .acard')?.setAttribute('data-scroll-sentinel', 'keep');
        const scroller = document.querySelector('#docScroll');
        scroller.scrollTop = Math.round((scroller.scrollHeight - scroller.clientHeight) * .4);
        scroller.dispatchEvent(new Event('scroll'));
      });
      await page.waitForFunction(() => /已读\s+\d+%/.test(document.querySelector('#btnDone')?.innerText || ''));
      const progressState = await page.evaluate(() => {
        const scroller = document.querySelector('#docScroll');
        const progress = Math.round(scroller.scrollTop / Math.max(1, scroller.scrollHeight - scroller.clientHeight) * 100);
        return {
          progress,
          label: document.querySelector('#btnDone')?.innerText.trim(),
          disabled: document.querySelector('#btnDone')?.disabled,
          sentinel: document.querySelector('#articleList .acard')?.dataset.scrollSentinel
        };
      });
      assert.equal(progressState.label, `已读 ${progressState.progress}% · 读完可标记`);
      assert.equal(progressState.disabled, true);
      assert.equal(progressState.sentinel, 'keep');

      await page.evaluate(() => {
        const scroller = document.querySelector('#docScroll');
        scroller.scrollTop = scroller.scrollHeight;
        scroller.dispatchEvent(new Event('scroll'));
      });
      await page.waitForFunction(() => document.querySelector('#btnDone')?.innerText.trim() === '标记已学习');
      assert.equal(await done.isEnabled(), true);
      await done.click();
      assert.equal((await done.innerText()).trim(), '取消已学习');
    });
  });

  await test('mobile reader keeps current progress beside the learning action', async () => {
    await withPage({ width: 390, height: 844 }, async page => {
      await page.evaluate(() => {
        const scroller = document.querySelector('#docScroll');
        scroller.scrollTop = Math.round((scroller.scrollHeight - scroller.clientHeight) * .3);
        scroller.dispatchEvent(new Event('scroll'));
      });
      await page.waitForFunction(() => /已读\s+\d+%/.test(document.querySelector('#btnDone')?.innerText || ''));
      assert.equal(await page.locator('#btnDone').isVisible(), true);
      assert.match(await page.locator('#btnDone').innerText(), /读完可标记/);
    });
  });

  await test('mobile navigation keeps readable labels and stable accessible names', async () => {
    await withPage({ width: 390, height: 844 }, async page => {
      const navigation = await page.locator('#nav .nav-item').evaluateAll(items => items.map(item => {
        const label = item.querySelector('.ni-label');
        return {
          ariaLabel: item.getAttribute('aria-label') || '',
          visibleLabel: label?.textContent.trim() || '',
          labelVisible: Boolean(label && label.getClientRects().length),
          itemWidth: item.getBoundingClientRect().width
        };
      }));
      assert.equal(navigation.length, 5);
      assert.ok(navigation.every(item => item.ariaLabel && item.visibleLabel));
      assert.ok(navigation.every(item => item.labelVisible), JSON.stringify(navigation));
      assert.ok(navigation.every(item => item.itemWidth >= 48), JSON.stringify(navigation));
    });
  });

  await test('mobile reader opens the side information as a focus-managed sheet', async () => {
    await withPage({ width: 390, height: 844 }, async page => {
      const toggle = page.locator('#btnSideToggle');
      const pane = page.locator('.side-pane');
      const scrim = page.locator('#sideScrim');
      assert.equal(await scrim.count(), 1, 'expected a mobile side-sheet scrim');
      assert.equal(await pane.isVisible(), false, 'side pane should start closed on mobile');
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      await toggle.click();
      await pane.waitFor({ state: 'visible' });
      assert.equal(await toggle.getAttribute('aria-expanded'), 'true');
      assert.equal(await pane.getAttribute('aria-hidden'), 'false');
      assert.equal(await scrim.isVisible(), true);
      assert.equal(await page.evaluate(() => Boolean(document.activeElement?.closest('.side-pane'))), true);

      const focusables = await page.evaluate(() => {
        const pane = document.querySelector('.side-pane');
        const nodes = [...pane.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])'
        )].filter(node => node.getClientRects().length);
        nodes.forEach((node, index) => { node.dataset.mobileFocusProbe = String(index); });
        return nodes.map(node => node.dataset.mobileFocusProbe);
      });
      assert.ok(focusables.length >= 2);
      await page.evaluate(() => {
        const nodes = [...document.querySelectorAll('.side-pane [data-mobile-focus-probe]')];
        nodes[nodes.length - 1].focus();
      });
      await page.keyboard.press('Tab');
      assert.equal(await page.evaluate(() => document.activeElement?.dataset.mobileFocusProbe), focusables[0]);

      await page.keyboard.press('Escape');
      await pane.waitFor({ state: 'hidden' });
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'btnSideToggle');

      await toggle.click();
      await pane.waitFor({ state: 'visible' });
      const close = page.locator('#btnSideClose');
      assert.equal(await close.isVisible(), true, 'side sheet should expose a visible close control');
      await close.click();
      await pane.waitFor({ state: 'hidden' });
      assert.equal(await page.evaluate(() => document.activeElement?.id), 'btnSideToggle');

      await toggle.click();
      await pane.waitFor({ state: 'visible' });
      await scrim.click({ position: { x: 4, y: 4 } });
      await pane.waitFor({ state: 'hidden' });
      assert.equal(await toggle.getAttribute('aria-expanded'), 'false');
    });
  });

  await test('global number navigation still works outside flashcard rating context', async () => {
    await withPage({ width: 1280, height: 900 }, async page => {
      await page.keyboard.press('2');
      assert.equal(await page.evaluate(() => activeView), 'plan');
      await page.keyboard.press('3');
      assert.equal(await page.evaluate(() => activeView), 'cards');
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
