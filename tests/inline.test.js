import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commandRows } from '../src/command.js';

const text = row => row.parts.map(p => p.text).join('');
const has = (rows, word, kind) => rows.some(row => row.parts.some(p => p.text === word && p.kind === kind));
function preview(command, split = true) {
  const rows = commandRows(command, 'bash', split);
  assert.equal(rows.map(row => (row.line > 1 ? '\n' : '') + text(row)).join(''), command);
  return rows;
}

test('DSH Node eval keeps the shell wrapper, JS bodies and trailing arguments separate', () => {
  const cmd = `"$DSH_NODE_EXECUTABLE" -e 'const z=require("node:zlib");const rows=data.trim().split(";").map(s=>JSON.parse(s));for(const r of rows){const c=r.data;console.log(c.name)}' "$HOME/file" && pwd`;
  const rows = preview(cmd);
  assert.deepEqual(rows.map(row => text(row).trim()), [
    `"$DSH_NODE_EXECUTABLE" -e '`, 'const z=require("node:zlib");',
    'const rows=data.trim().split(";").map(s=>JSON.parse(s));', 'for(const r of rows){',
    'const c=r.data;', 'console.log(c.name)', '}', `' "$HOME/file" &&`, 'pwd',
  ]);
  assert.deepEqual(rows.slice(1, 8).map(r => r.indent), [1, 1, 1, 2, 2, 1, 0]);
  assert.ok(has(rows, 'trim', 'function') && has(rows, 'parse', 'function'));
  assert.ok(has(rows, 'name', 'property') && has(rows, '$HOME', 'variable'));
  const flat = preview(cmd, false);
  assert.equal(flat.length, 1);
  assert.ok(has(flat, 'map', 'function'));
});

test('Python calls and attributes are distinct in quoted scripts and heredocs', () => {
  const code = 'def clean(x):\n    return x.strip().lower()\nclean(obj.name); print(len(items)) # fake.call()';
  for (const cmd of [`python3 -c '${code}'`, `python - <<'PY'\n${code}\nPY`]) {
    const rows = preview(cmd);
    for (const word of ['strip', 'lower', 'clean', 'print', 'len']) assert.ok(has(rows, word, 'function'), word);
    assert.ok(has(rows, 'name', 'property'));
    assert.ok(has(rows, '# fake.call()', 'comment'));
    assert.equal(rows.flatMap(r => r.parts).filter(p => p.text === 'clean' && p.kind === 'function').length, 2);
  }
  const suite = preview(`python3 -c 'if ready: a(); b()'`);
  assert.deepEqual(suite.map(r => text(r).trim()), [`python3 -c '`, 'if ready:', 'a();', 'b()', "'"]);
  assert.deepEqual(suite.slice(1,4).map(r => r.indent), [1, 2, 2]);
});

test('only recognized interpreter options consume a literal code argument', () => {
  for (const prefix of ['node -p', 'node --print', 'nodejs --eval', 'node --input-type=module -e', '"${DSH_NODE_EXECUTABLE}" -e', '/usr/bin/node -e', 'python3.12 -u -c']) {
    assert.ok(has(preview(`${prefix} 'run(2)'`), 'run', 'function'), prefix);
  }
  assert.ok(has(preview(`node --eval='run(2)'`), 'run', 'function'));
  assert.ok(has(preview(String.raw`python3 -c "run(\"ok\")"`), 'run', 'function'));
  for (const cmd of [`echo -e 'run(2)'`, `node file.js -e 'run(2)'`, `python -m other -c 'run(2)'`,
    `node -- -e 'run(2)'`, `node -e "run($USER)"`, `node -e 'run(2)'"$extra"`,
    `python3 -c 'print("run(2)")'`, `node -e 'let s="run(2)"'`]) {
    assert.ok(!has(preview(cmd), 'run', 'function'), cmd);
  }
});

test('member dots use punctuation styling without changing decimals or quoted dots', () => {
  for (const prefix of ['python3 -c', 'node -e']) {
    const rows = preview(`${prefix} 'obj.name.strip().lower(); run(3.14, "a.b")'`);
    assert.ok(has(rows, '.', 'punctuation'));
    assert.ok(!rows.some(row => row.parts.some(p => p.kind === 'operator' && p.text.includes('.'))));
    assert.ok(has(rows, '3.14', 'number'));
    assert.ok(has(rows, '"a.b"', 'string'));
  }
});

test('optional property, index and call use the same operator color as nullish coalescing', () => {
  const code = 'console.log(results[0]?.name ?? "unknown"); obj?.[index]; fn?.(); log("?."); // ?.';
  for (const cmd of [`node -e '${code}'`, `node --input-type=module - <<'JS'\n${code}\nJS`, `cat > example.ts <<'TS'\n${code}\nTS`]) {
    for (const split of [false, true]) {
      const rows = preview(cmd, split);
      const operators = rows.flatMap(row => row.parts.filter(p => p.kind === 'operator' && p.text.startsWith('?')).map(p => p.text));
      assert.deepEqual(operators, ['?.', '??', '?.', '?.']);
      assert.ok(has(rows, '.', 'punctuation'));
      assert.ok(has(rows, '"?."', 'string'));
      assert.ok(has(rows, '// ?.', 'comment'));
    }
  }
});

test('option values and redirected data are never mistaken for inline scripts', () => {
  for (const cmd of [`python -W -c 'run(2)'`, `python -c"$CODE" <<'DATA'\nrun(2); run(3)\nDATA`,
    `node --eval="$CODE" <<'DATA'\nrun(2); run(3)\nDATA`]) {
    const rows = preview(cmd);
    assert.equal(rows.length, cmd.split('\n').length);
    assert.ok(!has(rows, 'run', 'function'));
  }
});

test('statement layout respects loop headers, regexes, templates, comments and parse errors', () => {
  const js = 'for(let i=0;i<2;i++){log(/a;b/.test(s));send(`x;y`)}';
  const rows = preview(`node -e '${js}'`);
  assert.deepEqual(rows.slice(1,-1).map(r => text(r).trim()), ['for(let i=0;i<2;i++){','log(/a;b/.test(s));','send(`x;y`)','}']);
  assert.equal(preview(`node -e 'const x=; bad(;'`).length, 1);
  assert.equal(preview(`node -e 'log(";{}"); // semi; end'`).length, 1);
});
