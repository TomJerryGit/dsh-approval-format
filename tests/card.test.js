import assert from 'node:assert/strict';
import { test } from 'node:test';
import React from 'react';
import { act, create } from 'react-test-renderer';

// Exercise the public browser bundle, including its Cordis slot registration.
const command = `printf '%s' 'a;b'   && printf foo | wc -c`;
const snapshot = { nodes: new Map([['n', { kind: 'tool-call', data: { root: {
  callId: 'call', phase: 'start', argsRaw: JSON.stringify({ command }),
} } }]]) };
const pending = { kind: 'approval', key: 'approval-1', toolName: 'bash', callId: 'call',
  displayReason: { en: 'Review this command', zh: '请核对命令' } };

test('the published card follows DSH locale and keeps raw/copy independent of layout', async (t) => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const controller = new AbortController();
  let plugin, Entry, root, copied;
  const style = { dataset: {}, remove() {} };
  t.mock.method(navigator, 'language', () => 'en-US', { getter: true });
  const previousClipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { async writeText(text) { copied = text; } } });
  globalThis.window = { __ModuleLoader__: { load(def) { plugin = def.factory(() => React); } },
    addEventListener() {}, removeEventListener() {} };
  globalThis.document = { createElement: () => style, head: { appendChild() {} }, documentElement: { lang: 'en-US' } };
  t.after(async () => {
    if (root) await act(() => root.unmount());
    controller.abort();
    delete globalThis.window;
    delete globalThis.document;
    delete globalThis.IS_REACT_ACT_ENVIRONMENT;
    if (previousClipboard) Object.defineProperty(navigator, 'clipboard', previousClipboard);
    else delete navigator.clipboard;
  });
  let language = 'zh';
  let dictionaries;
  const changes = new EventTarget();
  const locale = {
    register(ns, value) { dictionaries = value; return () => {}; },
    bind() { return (key, params = {}) => dictionaries[language][key].replace(/\{(\w+)\}/g, (_, name) => params[name]); },
    subscribe(fn) { changes.addEventListener('change', fn); return () => changes.removeEventListener('change', fn); },
    getSnapshot() { return language; },
    resolveText(value) { return typeof value === 'string' ? value : value[language]; },
  };
  await import('../client.js');
  plugin.apply({ locale, effect(register) { const dispose = register(); if (dispose) controller.signal.addEventListener('abort', dispose); },
    slots: { inject(slot, register) { register(); }, register(options, component) { Entry = component; } } });
  await act(() => { root = create(React.createElement(Entry, { matched: pending, useChat: select => select(snapshot) })); });
  const button = label => root.root.findAllByType('button').find(node => node.children.join('') === label);
  const select = () => root.root.findByType('select');
  assert.equal(select().props['aria-label'], '命令布局');
  assert.ok(button('允许一次'));
  await act(() => select().props.onChange({ target: { value: 'commands' } }));
  assert.ok(root.root.findAllByProps({ className: 'dshaf-line dshaf-continuation' }).length >= 2);
  assert.ok(root.root.findAllByProps({ className: 'dshaf-string' }).length > 0);
  await act(async () => {
    const copies = root.root.findAllByType('button').filter(node => node.children.join('') === '复制');
    copies.at(-1).props.onClick();
  });
  assert.equal(copied, command);
  await act(() => button('查看原文').props.onClick());
  assert.equal(root.root.findByProps({ className: 'dshaf-raw' }).children.join(''), command);
  assert.equal(select().props.value, 'wrap');
  assert.ok(style.textContent.includes(String.raw`content: '\A'`));
  assert.match(style.textContent, /\.dshaf-wrapped \.dshaf-raw \{[^}]*white-space: pre-wrap;[^}]*overflow-wrap: anywhere;/);
  assert.deepEqual(root.root.findAllByType('option').map(o => o.props.value), ['scroll', 'wrap', 'commands']);
  assert.ok(root.root.findByProps({ className: 'dshaf-code-body dshaf-wrapped' }));
  assert.equal(root.root.findByProps({ className: 'dshaf-title' }).findByType('pre').props.style.font, 'inherit');
  await act(() => select().props.onChange({ target: { value: 'commands' } }));
  const raw = () => root.root.findByProps({ className: 'dshaf-raw' });
  assert.equal(raw().findAllByProps({ className: 'dshaf-raw-break' }).length, 2);
  assert.equal(raw().children.filter(item => typeof item === 'string').join(''), command);
  assert.equal(root.root.findAllByProps({ className: 'dshaf-line-no' }).length, 0);
  await act(() => select().props.onChange({ target: { value: 'scroll' } }));
  assert.ok(root.root.findByProps({ className: 'dshaf-code-body' }));
  assert.equal(raw().children.join(''), command);
  await act(() => { language = 'en'; changes.dispatchEvent(new Event('change')); });
  assert.ok(button('Formatted view'));
  assert.ok(root.root.findAllByType('pre').some(node => node.children.join('') === 'Review this command'));
  await act(() => button('Formatted view').props.onClick());
  assert.equal(select().props.value, 'commands');
  await act(() => button('View raw').props.onClick());
  assert.equal(select().props.value, 'scroll');
  await act(() => button('Formatted view').props.onClick());
  await act(() => select().props.onChange({ target: { value: 'wrap' } }));
  assert.equal(root.root.findAllByProps({ className: 'dshaf-line' }).length, 1);
  assert.ok(root.root.findByProps({ className: 'dshaf-code-body dshaf-wrapped' }));
  await act(() => select().props.onChange({ target: { value: 'scroll' } }));
  assert.ok(root.root.findByProps({ className: 'dshaf-code-body' }));

  await act(() => { language = 'zh'; changes.dispatchEvent(new Event('change')); });
  const renderLines = async count => {
    const argsRaw = JSON.stringify({ command: Array(count).fill('echo next').join('\n') });
    const data = { root: { callId: 'call', phase: 'start', argsRaw } };
    const nodes = new Map([['n', { kind: 'tool-call', data }]]);
    await act(() => root.update(React.createElement(Entry, {
      matched: { ...pending, key: `lines-${count}` }, useChat: select => select({ nodes }),
    })));
  };
  await renderLines(12);
  assert.equal(button('展开全部'), undefined);
  await renderLines(20);
  const notice = () => root.root.findAllByProps({ className: 'dshaf-preview-notice' });
  assert.equal(notice()[0].findByType('strong').children.join(''), '还有 8 行未显示');
  await act(() => button('展开全部').props.onClick());
  assert.equal(root.root.findAllByProps({ className: 'dshaf-line' }).length, 20);
  assert.equal(notice().length, 0);
  await act(() => button('收起').props.onClick());
  assert.equal(notice().length, 1);
  await act(() => button('查看原文').props.onClick());
  assert.equal(notice().length, 0);
  assert.equal(select().props.value, 'wrap');
  await act(() => select().props.onChange({ target: { value: 'commands' } }));
  assert.equal(raw().children.join(''), Array(20).fill('echo next').join('\n'));
  assert.equal(root.root.findAllByProps({ 'aria-expanded': false }).length, 0);
  await act(() => { language = 'en'; changes.dispatchEvent(new Event('change')); });

  const evalCommand = `"$DSH_NODE_EXECUTABLE" -e 'const x=rows.map(r=>r.name);for(const s of x){console.log(s)}' "$HOME/input"`;
  const evalData = { root: { callId: 'call', phase: 'start', argsRaw: JSON.stringify({ command: evalCommand }) } };
  const evalSnapshot = { nodes: new Map([['n', { kind: 'tool-call', data: evalData }]]) };
  await act(() => root.update(React.createElement(Entry, {
    matched: { ...pending, key: 'inline' }, useChat: select => select(evalSnapshot),
  })));
  assert.equal(root.root.findAllByType('code').length, 1);
  assert.deepEqual(root.root.findAllByProps({ className: 'dshaf-function' }).map(n => n.children.join('')), ['map', 'log']);
  assert.ok(root.root.findByProps({ className: 'dshaf-property' }));
  await act(() => select().props.onChange({ target: { value: 'commands' } }));
  assert.deepEqual(root.root.findAllByType('code').map(n => n.props.style?.['--dshaf-indent']), [undefined, 1, 1, 2, 1, 0]);
  await act(async () => {
    root.root.findByProps({ className: 'dshaf-code-head' }).findByType('button').props.onClick();
  });
  assert.equal(copied, evalCommand);
  await act(() => button('View raw').props.onClick());
  assert.equal(root.root.findByProps({ className: 'dshaf-raw' }).children.join(''), evalCommand);

  const longCommand = `echo begin && echo ${'x'.repeat(100005)}\r\n`;
  const longSnapshot = { nodes: new Map([['n', { kind: 'tool-call', data: { root: {
    callId: 'call', phase: 'start', argsRaw: JSON.stringify({ command: longCommand }),
  } } }]]) };
  await act(() => root.update(React.createElement(Entry, {
    matched: { ...pending, key: 'approval-2' }, useChat: select => select(longSnapshot),
  })));
  await act(() => button('View raw').props.onClick());
  assert.equal(root.root.findByProps({ className: 'dshaf-raw' }).children.join(''), longCommand);
  await act(async () => button('Copy').props.onClick());
  assert.equal(copied, 'Review this command\n\n' + longCommand);
  await act(() => select().props.onChange({ target: { value: 'commands' } }));
  assert.equal(raw().findAllByProps({ className: 'dshaf-raw-break' }).length, 1);
  assert.equal(raw().children.filter(item => typeof item === 'string').join(''), longCommand);
  await act(async () => {
    root.root.findByProps({ className: 'dshaf-code-head' }).findByType('button').props.onClick();
  });
  assert.equal(copied, longCommand);

  await t.test('approval Markdown renders the acceptance sample and preserves the raw reason', async () => {
    const reason = [
      '本次需要在**工作区外**创建临时文件。', '', '> **审批范围** 仅限本次调用。', '',
      '### 1. 字体与行内标记', '', '- 普通文字、**粗体**、*斜体*、***粗斜体*** 与 ~~删除线~~',
      '- 行内代码 `Markdown` 与中文标点之间的间距', '- 字面符号 `**原样显示**` 和转义星号 \\*示例\\*', '',
      '### 2. 列表与段落', '', '1. 检查编号是否连续', '   - 一级子项的缩进', '   - 同级项目的对齐',
      '2. 缩窄卡片，检查这段较长的中文与 English 混排文字自动折行后，第二行是否与正文起点对齐，末尾标记 `END_✓` 是否完整', '', '---',
    ].join('\n');
    const heading = 'T16 · 临时文件审批展示测试';
    const justification = `## ${heading}\n${reason}`;
    const prefix = '允许本次操作使用 danger-full-access 权限：';
    const displayReason = prefix + justification;
    await act(() => root.update(React.createElement(Entry, {
      matched: { ...pending, key: 'markdown', displayReason,
        reason: `escalate sandbox to danger-full-access: ${justification}` }, useChat: select => select(snapshot),
    })));
    const md = root.root.findByProps({ className: 'dshaf-md' });
    const content = node => typeof node === 'string' ? node : node.children.map(content).join('');
    assert.equal(content(md.findByType('h2')), heading);
    assert.equal(content(md.findAllByType('p')[0]), prefix);
    assert.equal(md.findAllByType('h3').length, 2);
    assert.ok(md.findAllByType('em').some(node => node.findAllByType('strong').some(n => content(n) === '粗斜体')));
    assert.equal(content(md.findByType('del')), '删除线');
    assert.equal(md.findAllByType('hr').length, 1);
    assert.ok(content(md).includes('转义星号 *示例*'));
    assert.deepEqual(md.findAllByType('code').map(content), ['Markdown', '**原样显示**', 'END_✓']);
    const list = md.findByType('ol');
    assert.equal(list.children.length, 2);
    assert.equal(list.children[0].findByType('ul').children.length, 2);
    assert.equal(content(md.findByType('blockquote').findByType('strong')), '审批范围');
    await act(() => button('View raw').props.onClick());
    assert.equal(content(root.root.findByProps({ className: 'dshaf-title' })), displayReason);
    await act(async () => button('Copy').props.onClick());
    assert.equal(copied, displayReason + '\n\n' + command);
  });

  await t.test('PowerShell approvals get syntax colors and command layout options', async () => {
    const pwshCommand = `Get-ChildItem -Path 'D:\\projects' | Select-Object Name; exit $LASTEXITCODE`;
    const data = { root: { callId: 'pwsh', phase: 'start', argsRaw: JSON.stringify({ command: pwshCommand }) } };
    const nodes = new Map([['n', { kind: 'tool-call', data }]]);
    await act(() => root.update(React.createElement(Entry, {
      matched: { ...pending, key: 'pwsh', toolName: 'pwsh', callId: 'pwsh' },
      useChat: select => select({ nodes }),
    })));
    if (button('Formatted view')) await act(() => button('Formatted view').props.onClick());
    assert.deepEqual(root.root.findAllByType('option').map(option => option.props.value), ['scroll', 'wrap', 'commands']);
    await act(() => select().props.onChange({ target: { value: 'commands' } }));
    assert.equal(root.root.findAllByProps({ className: 'dshaf-function' }).length, 2);
    assert.ok(root.root.findAllByProps({ className: 'dshaf-property' }).some(node => node.children.join('') === '-Path'));
    assert.ok(root.root.findAllByProps({ className: 'dshaf-variable' }).some(node => node.children.join('') === '$LASTEXITCODE'));
    assert.ok(root.root.findAllByProps({ className: 'dshaf-keyword' }).some(node => node.children.join('') === 'exit'));
    assert.equal(root.root.findAllByProps({ className: 'dshaf-line dshaf-continuation' }).length, 2);
  });
});
