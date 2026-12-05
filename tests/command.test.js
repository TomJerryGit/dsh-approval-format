import test from 'node:test';
import assert from 'node:assert/strict';
import { commandRows } from '../src/command.js';

const textOf = row => row.parts.map(part => part.text).join('');

function rowsFor(source, tool = 'bash', split = true) {
  const rows = commandRows(source, tool, split);
  let nextLine = 1;
  const restored = rows.map(row => {
    if (row.line !== null) assert.equal(row.line, nextLine++);
    return (row.line > 1 ? '\n' : '') + textOf(row);
  }).join('');
  assert.equal(restored, source);
  return rows;
}

const preview = String.raw`set -o pipefail &&  printf '%s\n' '[1/3] begin approval preview'  && python3 -c 'from tempfile import TemporaryFile; f = TemporaryFile(dir="/home/example"); f.write(b"approval-format-test\n"); print("bytes=" + str(f.tell())); f.close()'   |   awk -F= '$1 == "bytes" { printf "[2/3] temporary file contained %s bytes\n", $2 }' &&  printf '%s\n' '[3/3] done'`;

test('shows the five Bash commands in the approval example', () => {
  const rows = rowsFor(preview);
  assert.equal(rows.length, 11);
  assert.equal(rows[0].line, 1);
  assert.ok(rows.slice(1).every(row => row.line === null));
  assert.deepEqual(rows.flatMap(r => r.parts.filter(p => p.kind === 'command').map(p => p.text)),
    ['set', 'printf', 'python3', 'awk', 'printf']);
  assert.deepEqual(rows.flatMap(r => r.parts.filter(p => p.kind === 'operator' && ['&&', '|'].includes(p.text)).map(p => p.text)),
    ['&&', '&&', '|', '&&']);
  assert.equal(textOf(rows[7]), 'f.close()');
  assert.ok(rows[7].parts.some(p => p.kind === 'function' && p.text === 'close'));
  assert.ok(rows[9].parts.some(p => p.kind === 'string' && p.text.startsWith("'$1")));
  assert.equal(rowsFor(preview, 'bash', false).length, 1);
});

test('splits only outer Bash operators', () => {
  for (const first of [
    String.raw`echo 'a; b' "a | b" a\&\&b`,
    'echo "$(a && b; c | d)" `a | b` <(a; b)',
    '{ a; b || c; }', '(a && b)',
    'case foo in a|b) x; y;; esac', '[[ x && y ]]', '(( x | y ))',
    'f() { echo one; echo two; }', 'arr=("a;b" "c|d")',
  ]) {
    const rows = rowsFor(first + ' || next');
    assert.equal(rows.length, 2, first);
    assert.ok(textOf(rows[0]).includes(first));
  }
  assert.equal(rowsFor('a;b & c |& d && e || f').length, 6);
});

test('lays out a one-line for/if body without changing the command', () => {
  const source = `for tool in dotnet nuget osslsigncode; do if command -v "$tool" >/dev/null 2>&1; then command -v "$tool"; else printf '%s\\n' "unavailable\\n" "$tool"; fi; done`;
  const rows = rowsFor(source);
  const parts = rows.map(textOf);
  assert.deepEqual(rows.map(row => row.line), [1, null, null, null, null, null, null]);
  assert.deepEqual(parts.map(row => row.trim().split(/\s+/)[0]), ['for', 'if', 'command', 'else', 'printf', 'fi;', 'done']);
  assert.ok(parts[1].includes('2>&1; then '));
  assert.ok(parts[4].includes('"unavailable\\n"'));
  assert.equal(rowsFor(source, 'bash', false).length, 1);
  const branches = rowsFor('if a; then b; elif c; then d; else e; fi');
  assert.ok(branches.some(row => textOf(row).trim().startsWith('elif c; then')));
  assert.ok(branches.some(row => textOf(row).trim() === 'else'));
  assert.ok(branches.some(row => textOf(row).trim() === 'fi'));
});

test('keeps heredoc bodies and delimiters on their physical lines', () => {
  const source = "cat <<'A' <<-B | sort && done_cmd\n# && ; |\nA\n\t$a && b\n\tB\necho 😀; next";
  const rows = rowsFor(source);
  assert.deepEqual(rows.map(r => r.line), [1, null, null, 2, 3, 4, 5, 6, null]);
  assert.equal(textOf(rows[3]), '# && ; |');
  assert.ok(rows[3].parts.every(p => p.kind === 'string'));
});

test('highlights JavaScript and Python heredoc code without splitting their content', () => {
  const js = "node --input-type=module - <<'JS'\nimport {parse} from 'unbash';\nconst value = 'a && b';\nconsole.log(value);\nJS\n";
  const jsRows = rowsFor(js);
  assert.ok(jsRows[1].parts.some(part => part.text === 'import' && part.kind === 'keyword'));
  assert.ok(jsRows[2].parts.some(part => part.text === 'const' && part.kind === 'keyword'));
  assert.ok(jsRows[2].parts.some(part => part.text.includes('a && b') && part.kind === 'string'));
  assert.equal(jsRows.length, 6);

  const py = "python3 - <<'PY'\nvalue = 2\nprint(value)\nPY";
  const pyRows = rowsFor(py);
  assert.ok(pyRows[1].parts.some(part => part.text === '2' && part.kind === 'number'));
  assert.ok(pyRows[2].parts.some(part => part.text === 'print' && part.kind === 'function'));
  const ts = rowsFor("node --experimental-strip-types - <<'TS'\nconst value: number = 2;\nTS");
  assert.ok(ts[1].parts.some(part => part.text === 'number' && part.kind === 'type'));
  const bareNode = rowsFor("node <<'NODE'\nconst value = 2;\nNODE");
  assert.ok(bareNode[1].parts.some(part => part.text === 'const' && part.kind === 'keyword'));
  const barePython = rowsFor("python3 <<'PY'\nvalue = 2\nPY");
  assert.ok(barePython[1].parts.some(part => part.text === '2' && part.kind === 'number'));
  const fileNode = rowsFor("node script.js <<'JS'\nconst value = 2;\nJS");
  assert.ok(fileNode[1].parts.every(part => part.kind === 'string'));
  const cat = rowsFor("cat <<'JS'\nconst value = 2;\nJS");
  assert.ok(cat[1].parts.every(part => part.kind === 'string'));
});

test('highlights quoted heredoc written to a source file, but not arbitrary cat input', () => {
  const source = "cat > check-new.mjs <<'JS'\nimport { createSession } from 'wred-js';\nconst s = await createSession({ browser: 'chrome' });\nJS";
  const rows = rowsFor(source);
  assert.ok(rows[1].parts.some(part => part.text === 'import' && part.kind === 'keyword'));
  assert.ok(rows[2].parts.some(part => part.text === 'const' && part.kind === 'keyword'));
  assert.ok(rows[2].parts.some(part => part.text === "'chrome'" && part.kind === 'string'));
  const preceded = rowsFor("cd 'directory with spaces'\n" + source);
  assert.ok(preceded[2].parts.some(part => part.text === 'import' && part.kind === 'keyword'));
  const stderr = rowsFor("cat > 'check-new.mjs' 2>err.log <<'JS'\nconst value = 2;\nJS");
  assert.ok(stderr[1].parts.some(part => part.text === 'const' && part.kind === 'keyword'));
  const typescript = rowsFor("cat > module.ts <<'TS'\nconst value: number = 2;\nTS");
  assert.ok(typescript[1].parts.some(part => part.text === 'number' && part.kind === 'type'));
  const python = rowsFor("cat >> script.py <<'PY'\nprint(2)\nPY");
  assert.ok(python[1].parts.some(part => part.text === 'print' && part.kind === 'function'));
  const prefix = rowsFor("> output.mjs cat <<'JS'\nconst value = 2;\nJS");
  assert.ok(prefix[1].parts.some(part => part.text === 'const' && part.kind === 'keyword'));
  const multiple = rowsFor("cat > output.mjs <<'A' <<'B'\nconst unused = 1;\nA\nconst used = 2;\nB");
  assert.ok(multiple[1].parts.every(part => part.kind === 'string'));
  assert.ok(multiple[3].parts.some(part => part.text === 'const' && part.kind === 'keyword'));
  const nodeInputs = rowsFor("node <<'A' <<'B'\nconst unused = 1;\nA\nconst used = 2;\nB");
  assert.ok(nodeInputs[1].parts.every(part => part.kind === 'string'));
  assert.ok(nodeInputs[3].parts.some(part => part.text === 'const' && part.kind === 'keyword'));
  for (const script of [
    "cat <<'JS'\nconst value = 2;\nJS",
    "cat > notes.txt <<'JS'\nconst value = 2;\nJS",
    "cat > out.mjs > notes.txt <<'JS'\nconst value = 2;\nJS",
    "cat > output.mjs <<'JS' 1>&2\nconst value = 2;\nJS",
    "cat > output.mjs <<'JS' < data\nconst value = 2;\nJS",
  ]) assert.ok(rowsFor(script)[1].parts.every(part => part.kind === 'string'));
});

test('preserves physical line boundaries through strings, comments and continuations', () => {
  const rows = rowsFor("\n  echo 'one\n&& two' &&\n # skip ; && |\n next \\\n 12 && last\n");
  assert.deepEqual(rows.map(r => r.line), [1, 2, 3, 4, 5, 6, null, 7]);
  assert.deepEqual(rows[2].parts[0], { text: "&& two'", kind: 'string' });
  assert.ok(rows[3].parts.some(p => p.kind === 'comment' && p.text === '# skip ; && |'));
});

test('classifies shell tokens while retaining whitespace and Unicode', () => {
  const parts = rowsFor('if true; then count=12 echo "$HOME" 19 >out; fi # 中文').flatMap(row => row.parts);
  for (const [kind, text] of [['keyword', 'if'], ['command', 'echo'], ['variable', '$HOME'],
    ['number', '19'], ['operator', '>'], ['comment', '# 中文']]) {
    assert.ok(parts.some(p => p.kind === kind && p.text === text), `${kind} ${text}`);
  }
});

test('preserves physical lines with no inferred syntax on failure or unknown tools', () => {
  for (const [source, tool] of [
    ["ok && echo 'incomplete\nstring", 'bash'],
    ['ok && cat <<EOF\nx && y', 'bash'],
    ['ok && echo $(a &&)', 'bash'],
    ['one && two\r\n\t😀\n', 'powershell'], ['x; y', 'custom.bash'], ['', 'bash'],
  ]) {
    const rows = rowsFor(source, tool);
    assert.deepEqual(rows.map(textOf), source.split('\n'));
    assert.ok(rows.every(r => r.parts.every(p => p.kind === undefined)));
  }
});

test('keeps a token-dense argument list readable as one text node', () => {
  const list = 'printf ' + '7 '.repeat(20000);
  const rows = rowsFor(list + '&& next');
  assert.deepEqual(rows[0].parts, [{ text: list + '&& ' }]);
  assert.deepEqual(rows[1].parts, [{ text: 'next', kind: 'command' }]);
});

test('retains long arguments and operators beyond the initial preview', () => {
  const argument = '中文;|&&'.repeat(25000);
  const rows = rowsFor(`printf '%s' '${argument}' && end`);
  assert.equal(rows.length, 2);
  assert.equal(textOf(rows[1]).trim(), 'end');
});
