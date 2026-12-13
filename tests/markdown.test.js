import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderReason } from '../src/markdown.js';

function inspect(source, auditReason) {
  const elements = [];
  function visit(value) {
    if (Array.isArray(value)) return value.map(visit).join('');
    if (typeof value === 'string') return value;
    if (!value) return '';
    assert.equal(value.props.dangerouslySetInnerHTML, undefined);
    elements.push(value);
    return visit(value.props.children);
  }
  const text = visit(renderReason(createElement, source, auditReason));
  return { text, tags: type => elements.filter(e => e.type === type) };
}

test('only a heading at the start of the actual justification moves to its own line', () => {
  const prefix = 'Allow this operation with workspace-write permissions: ';
  const audit = 'escalate sandbox to workspace-write: ';
  for (const depth of [1, 2, 3, 4, 5, 6]) {
    const reason = '#'.repeat(depth) + ' Test\nBody';
    assert.equal(inspect(prefix + reason, audit + reason).tags('h' + depth).length, 1);
  }
  for (const reason of ['See ## Test', '##No space', '`## Test`', '\\## Test']) {
    assert.equal(inspect(prefix + reason, audit + reason).tags('h2').length, 0);
  }
  assert.equal(inspect(prefix + '## Test', audit + '## Other').tags('h2').length, 0);
  assert.equal(inspect('## Test').tags('h2').length, 1);
});

test('two-space subitems stay nested and the outer list resumes at 2', () => {
  const { tags, text } = inspect('1. 第一项\n  - 子项 A\n  - 子项 B\n2. 第二项 `END_✓`\n\n---');
  assert.equal(tags('ol')[1].props.start, 2);
  assert.equal(tags('ol')[0].props.children[0].props.children.at(-1).type, 'ul');
  assert.equal(tags('ul')[0].props.children.length, 2);
  assert.ok(text.endsWith('END_✓'));
  assert.equal(tags('hr').length, 1);
});

test('a top-level bullet after a two-space child stays outside the numbered item', () => {
  const { tags } = inspect('1. 第一项\n  - 子项\n- 顶级项\n2. 第二项');
  assert.deepEqual(tags('ul').map(list => list.props.children.length), [1, 1]);
});

test('extra table cells stay visible in the raw table fallback', () => {
  const table = '项目 | 范围\n--- | ---\n备份 | a | b';
  assert.equal(inspect(table).text, table);
});

test('escaped stars and Markdown inside code remain literal', () => {
  const { text, tags } = inspect('\\*示例\\* 和 `***原样***`\n\n```txt\n~~原样~~\n---\n```');
  assert.ok(text.includes('*示例* 和 ***原样***'));
  assert.ok(text.endsWith('~~原样~~\n---'));
  for (const name of ['hr', 'del', 'em', 'strong']) assert.equal(tags(name).length, 0);
});

test('approval text cannot create HTML, load images or activate unsafe links', () => {
  const { tags, text } = inspect('<img src="https://example.org/a">\n\n![alt](https://example.org/x) [bad](javascript:alert) [ok](https://example.org/)');
  assert.equal(tags('img').length, 0);
  assert.ok(text.includes('<img src='));
  assert.ok(text.includes('[bad](javascript:alert)'));
  assert.deepEqual(tags('a').map(link => link.props.href), ['https://example.org/']);
});

test('task states, table cells and escaped pipes survive Markdown parsing', () => {
  const { tags, text } = inspect('- [x] done\n- [ ] open\n\n| name | value |\n| --- | --- |\n| **A** | x\\|y |');
  assert.equal(tags('th').length, 2);
  assert.equal(tags('td').length, 2);
  assert.equal(tags('strong').length, 1);
  assert.ok(text.includes('☑ done') && text.includes('☐ open') && text.includes('x|y'));
});
