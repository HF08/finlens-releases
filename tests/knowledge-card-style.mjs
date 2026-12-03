import assert from 'node:assert/strict';
import { buildCompactPrompt, buildPrompt } from '../server/server.mjs';

const requiredRules = [
  '去除防御性表达不等于降低严谨性',
  '不提供信息的声明、自我辩解',
  '不堆叠模糊限定',
  '少用“不是……而是……”',
  '措辞强度与证据强度一致',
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

console.log('Knowledge-card writing style rules passed');
