import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { PDFParse } from 'pdf-parse';

const pwRequire = createRequire(process.env.PW_BASE || 'C:/Users/NORA/.workbuddy/binaries/node/workspace/');
const { chromium } = pwRequire('playwright-core');
const BASE = process.env.FINLENS_TEST_BASE || 'http://127.0.0.1:8787';
const OUT = path.resolve('tests/shots/pdf-layout');
fs.mkdirSync(OUT, { recursive: true });

function readPpm(buffer) {
  let offset = 0;
  const token = () => {
    while (offset < buffer.length) {
      const char = buffer[offset];
      if (char === 35) {
        while (offset < buffer.length && buffer[offset] !== 10) offset += 1;
        continue;
      }
      if (char > 32) break;
      offset += 1;
    }
    const start = offset;
    while (offset < buffer.length && buffer[offset] > 32) offset += 1;
    return buffer.subarray(start, offset).toString('ascii');
  };
  assert.equal(token(), 'P6');
  const width = Number(token());
  const height = Number(token());
  const max = Number(token());
  assert.ok(width > 0 && height > 0 && max === 255);
  while (offset < buffer.length && buffer[offset] <= 32) offset += 1;
  assert.equal(buffer.length - offset, width * height * 3, 'expected binary RGB PPM data');
  return {
    width,
    height,
    pixel(x, y) {
      const index = offset + (y * width + x) * 3;
      return [buffer[index], buffer[index + 1], buffer[index + 2]];
    }
  };
}

const pixelIsWhite = ([red, green, blue]) => red >= 250 && green >= 250 && blue >= 250;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();
const errors = [];
page.on('pageerror', error => errors.push(error.message));

try {
  await page.goto(BASE, { waitUntil: 'networkidle' });
  const pdfBuffer = await page.evaluate(async () => {
    const article = ARTICLES.find(item => item.id === 'eco-inflation');
    S.mindMaps[article.id] = {
      title: article.title,
      summary: '文章的核心不是判断通胀好坏，而是说明经济成本、分配结果与公众感受为何给出不同答案。',
      context: {
        label: '美欧通胀升至数十年高位，央行需要判断应加息多猛。',
        sourceParagraphs: [1]
      },
      root: {
        kind: 'thesis',
        label: '通胀成本取决于问谁，政策不能只看统计数据。',
        children: [
          {
            kind: 'argument',
            role: '历史证据',
            label: '极端通胀确实能摧毁经济',
            reasoning: '恶性通胀侵蚀储蓄并扭曲价格信号；但极端案例不能直接外推。',
            evidence: '魏玛德国与津巴布韦',
            sourceParagraphs: [2]
          },
          {
            kind: 'argument',
            role: '限定范围',
            label: '当前温和通胀的灾难证据较弱',
            reasoning: '实际工资短期下降会制造生活压力，却不足以证明长期福利损失。',
            evidence: '美国实际时薪下降 3.6%',
            sourceParagraphs: [3]
          },
          {
            kind: 'argument',
            role: '削弱直觉',
            label: '通胀与实际生活水平联系并不牢固',
            reasoning: '有时物价快于工资，有时不是；英国和美国历史工资都曾跑赢通胀。',
            evidence: '1975 年研究与 1970 年代英国数据',
            sourceParagraphs: [4]
          },
          {
            kind: 'implication',
            role: '预期与公平',
            label: '公众憎恶通胀，会改变政策判断',
            reasoning: '人们认为通胀让自己更穷、更难规划，并把涨价视为企业占便宜。',
            evidence: '公众感受影响通胀预期',
            sourceParagraphs: [5]
          }
        ]
      }
    };
    S.exportPicks.analysis[article.id] = [0, 1, 2];
    const html = buildHandoutHtml([article], {
      zh: true,
      vocab: true,
      know: true,
      analysis: true,
      mindMap: true,
      notes: false,
      focus: 'article'
    }, {
      generatedAt: '2026-12-02 14:00:00'
    });
    if (!html.includes('mind-map-thread') || !html.includes('mind-map-structure')) {
      throw new Error('handout should render the editorial mind-map structure');
    }
    const response = await fetch('/api/pdf', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'pdf-layout-fixture.pdf', html })
    });
    if (!response.ok) throw new Error(`PDF endpoint returned ${response.status}`);
    return [...new Uint8Array(await response.arrayBuffer())];
  });
  const pdfPath = path.join(OUT, 'FinLens-layout.pdf');
  fs.writeFileSync(pdfPath, Buffer.from(pdfBuffer));

  const info = execFileSync('pdfinfo', [pdfPath], { encoding: 'utf8' });
  const pages = Number(info.match(/^Pages:\s+(\d+)/m)?.[1] || 0);
  assert.ok(pages > 0, 'PDF should contain at least one page');
  assert.ok(pages <= 6, `expected at most 6 pages after natural pagination, got ${pages}`);

  const parser = new PDFParse({ data: fs.readFileSync(pdfPath) });
  const extracted = await parser.getText();
  await parser.destroy();
  for (let index = 2; index < pages - 1; index += 1) {
    const pageText = String(extracted.pages[index]?.text || '');
    if (/文章论证图|文章骨架/.test(pageText)) continue;
    assert.ok(
      pageText.length >= 600,
      `intermediate page ${index + 1} is unexpectedly sparse`
    );
  }
  assert.match(extracted.text, /第\s*1\s*页/, 'first page should expose a page number');
  assert.match(extracted.text, new RegExp(`第\\s*${pages}\\s*页|共\\s*${pages}\\s*页`), 'PDF should expose total page count');
  assert.match(extracted.text, /论证图/, 'PDF should include the editorial mind map');
  assert.match(extracted.text, /中心判断/, 'mind map should expose the thesis band');
  assert.match(extracted.text, /历史证据/, 'mind map should expose argument roles');
  assert.match(extracted.text, /文章骨架/, 'mind map should expose the article structure');

  for (let pageNumber = 1; pageNumber <= pages; pageNumber += 1) {
    const prefix = path.join(OUT, `edge-${pageNumber}`);
    execFileSync('pdftoppm', [
      '-r', '36',
      '-f', String(pageNumber),
      '-l', String(pageNumber),
      '-singlefile',
      pdfPath,
      prefix
    ]);
    const image = readPpm(fs.readFileSync(`${prefix}.ppm`));
    let whiteEdgePixels = 0;
    const border = 2;
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 0; x < image.width; x += 1) {
        if (x >= border && x < image.width - border && y >= border && y < image.height - border) continue;
        if (pixelIsWhite(image.pixel(x, y))) whiteEdgePixels += 1;
      }
    }
    assert.equal(whiteEdgePixels, 0, `page ${pageNumber} has ${whiteEdgePixels} pure-white edge pixels`);
  }

  assert.deepEqual(errors, [], `unexpected page errors: ${errors.join('; ')}`);
  console.log(`PASS PDF layout: ${pages} pages, no white edge, page numbers present`);
} finally {
  await context.close();
  await browser.close();
}
