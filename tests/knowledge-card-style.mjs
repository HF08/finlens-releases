import assert from 'node:assert/strict';
import { buildCompactPrompt, buildPrompt } from '../server/server.mjs';

const requiredRules = [
  '去除防御性表达不等于降低严谨性',
  '信息增量',
  '边界具体性',
  '判断影响',
  '证据相称',
  '避免重复',
  '正面表达',
  '禁止过程自述',
  '主要解释对象',
  '金融本体',
  '金融后果',
  '反事实',
  '交叉分类必须独立成立',
  '不得输出自查过程或自查说明'
];

const prompts = {
  full: buildPrompt({
    title: 'Knowledge card style fixture',
    paragraphs: ['Investors demanded a larger term premium as fiscal supply increased.'],
    vocabFocus: 'balanced'
  }),
  compact: buildCompactPrompt(
    'Knowledge card style fixture',
    'Investors demanded a larger term premium as fiscal supply increased.',
    'balanced'
  )
};

for (const [name, prompt] of Object.entries(prompts)) {
  for (const rule of requiredRules) {
    assert.ok(prompt.includes(rule), `${name} prompt is missing knowledge-card style rule: ${rule}`);
  }
}

const { cleanKnowledgeNarrative } = await import('../server/server.mjs');
assert.equal(typeof cleanKnowledgeNarrative, 'function', 'server should export the knowledge narrative cleaner');
assert.equal(
  cleanKnowledgeNarrative(
    '本解释仅基于当前资料，实际情况可能有所不同。期限溢价反映投资者持有长期债券所要求的额外补偿。市场压力上升时，期限溢价通常扩大。'
  ),
  '期限溢价反映投资者持有长期债券所要求的额外补偿。市场压力上升时，期限溢价通常扩大。',
  'generic defensive boilerplate should be removed'
);
assert.equal(
  cleanKnowledgeNarrative(
    '财政供给增加会提高久期承接压力，可能推高期限溢价。若通胀预期和政策路径同时变化，单看财政供给不能判断收益率方向。'
  ),
  '财政供给增加会提高久期承接压力，可能推高期限溢价。若通胀预期和政策路径同时变化，单看财政供给不能判断收益率方向。',
  'specific evidence-backed boundaries should be preserved'
);
assert.equal(
  cleanKnowledgeNarrative(
    '本次分析认为，需要结合实际判断。期限溢价还受通胀预期、政策路径和全球避险需求影响。'
  ),
  '期限溢价还受通胀预期、政策路径和全球避险需求影响。',
  'generic caution should be removed while the specific boundary remains'
);
assert.equal(
  cleanKnowledgeNarrative('First sentence. 仅供参考。Second sentence.'),
  'First sentence. Second sentence.',
  'cleaning should preserve the space between English sentences'
);

console.log('Knowledge-card writing style rules passed');
