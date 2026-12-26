import assert from 'node:assert/strict';
import {
  annotate,
  buildAnalysisPrompt,
  buildCompactAnalysisPrompt,
  buildCompactPrompt,
  buildPrompt
} from '../server/server.mjs';

const titleRules = [
  '标注不得修改文章原标题',
  '原文标题必须逐字保留',
  '只有完全没有原始标题时'
];
const depthRules = [
  '必须引用或明确复述原文片段',
  '不得写“句子较长、结构复杂、需结合上下文”',
  '80-220 字'
];

const prompts = {
  full: buildPrompt({
    title: 'Original title',
    paragraphs: ['Investors demanded a larger term premium as fiscal supply increased.'],
    vocabFocus: 'balanced'
  }),
  compact: buildCompactPrompt(
    'Original title',
    'Investors demanded a larger term premium as fiscal supply increased.',
    'balanced'
  ),
  analysis: buildAnalysisPrompt({
    title: 'Original title',
    paragraphs: [{ index: 0, text: 'Investors demanded a larger term premium as fiscal supply increased.' }],
    vocabFocus: 'balanced'
  }),
  compactAnalysis: buildCompactAnalysisPrompt({
    title: 'Original title',
    paragraph: { index: 0, text: 'Investors demanded a larger term premium as fiscal supply increased.' },
    vocabFocus: 'balanced'
  })
};

for (const [name, prompt] of Object.entries(prompts)) {
  if (name !== 'analysis' && name !== 'compactAnalysis') {
    for (const rule of titleRules) {
      assert.ok(prompt.includes(rule), `${name} prompt is missing title rule: ${rule}`);
    }
  }
  for (const rule of depthRules) {
    assert.ok(prompt.includes(rule), `${name} prompt is missing depth rule: ${rule}`);
  }
}

const mockModelResult = {
  title: 'Model Rewritten Headline',
  deck: '模型生成导语。',
  paragraphs: [{
    en: 'Investors demanded a larger term premium as fiscal supply increased.',
    zh: '财政供给增加时，投资者要求更高的期限溢价。',
    note: '原句用 as 引出原因。',
    analysis: {
      english: { longSentence: '', grammar: '', expression: '' },
      finance: { term: '', background: '', relevance: '' }
    }
  }],
  vocab: [{ w: 'term premium', zh: '期限溢价' }],
  knowledge: [{ term: 'term premium', en: 'Term premium', one: '长期债券补偿。', body: '期限溢价补偿久期风险。' }]
};

const normal = await annotate({
  title: 'Original RSS Title',
  paragraphs: ['Investors demanded a larger term premium as fiscal supply increased.'],
  vocabFocus: 'balanced'
}, () => {}, async () => mockModelResult);
assert.equal(normal.title, 'Original RSS Title', 'model output must not replace an existing article title');

const wechat = await annotate({
  title: 'Original WeChat Page Title',
  originalEnglishTitle: '',
  sourceKind: 'wechat',
  paragraphs: ['Investors demanded a larger term premium as fiscal supply increased.'],
  vocabFocus: 'balanced'
}, () => {}, async () => mockModelResult);
assert.equal(wechat.title, 'Original WeChat Page Title', 'WeChat annotation must preserve an existing title when no English title was extracted');

console.log('Annotation title and depth rules passed');
