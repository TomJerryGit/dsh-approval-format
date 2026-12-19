import test from 'node:test';
import assert from 'node:assert/strict';
import { commandRows } from '../src/command.js';

const textOf = row => row.parts.map(part => part.text).join('');

function rowsFor(source, tool = 'pwsh', split = true) {
  const rows = commandRows(source, tool, split);
  let nextLine = 1;
  const restored = rows.map(row => {
    if (row.line !== null) assert.equal(row.line, nextLine++);
    return (row.line > 1 ? '\n' : '') + textOf(row);
  }).join('');
  assert.equal(restored, source);
  return rows;
}

test('PowerShell cmdlets, parameters, variables, strings and exit highlight', () => {
  const source = `& 'C:\\Users\\Example\\AppData\\Local\\Temp\\diagnose-windows-sandbox.ps1' -Path 'D:\\projects' -AllowRoot 'D:\\projects' -Out 'C:\\Users\\Example\\.dsh\\preview.json' -ErrorAction Stop;\nexit $LASTEXITCODE`;
  const rows = rowsFor(source);
  assert.deepEqual(rows.map(row => row.line), [1, 2]);
  const parts = rows.flatMap(row => row.parts);
  assert.ok(parts.some(part => part.kind === 'operator' && part.text === '&'));
  assert.ok(parts.some(part => part.kind === 'property' && part.text === '-Path'));
  assert.ok(parts.some(part => part.kind === 'property' && part.text === '-Out'));
  assert.ok(parts.some(part => part.kind === 'string' && part.text.includes('diagnose-windows-sandbox.ps1')));
  assert.ok(parts.some(part => part.kind === 'keyword' && part.text === 'exit'));
  assert.ok(parts.some(part => part.kind === 'variable' && part.text === '$LASTEXITCODE'));
});

test('PowerShell split by command follows top-level statements and pipes', () => {
  const rows = rowsFor('Get-ChildItem -Path . | Select-Object Name; Write-Host $LASTEXITCODE');
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map(row => row.line), [1, null, null]);
  assert.equal(textOf(rows[1]).trim(), 'Select-Object Name;');
  assert.equal(textOf(rows[2]).trim(), 'Write-Host $LASTEXITCODE');
  assert.ok(rows[2].parts.some(part => part.kind === 'variable' && part.text === '$LASTEXITCODE'));
  assert.equal(rowsFor('Get-ChildItem -Path .; Write-Host $x', 'pwsh', false).length, 1);
});

test('PowerShell strings, comments and script blocks are not split at semicolons', () => {
  const source = `if ($x) { Write-Host 'a;b' # fake; pipe |
    Write-Output $x; }`;
  const rows = rowsFor(source);
  assert.ok(rows.every(row => row.line === null || row.line >= 1));
  assert.ok(!rows.some(row => textOf(row).trim() === 'b\' # fake; pipe |'));
  assert.ok(rows.flatMap(row => row.parts).some(part => part.kind === 'comment' && part.text.includes('fake; pipe |')));
  const comment = rowsFor('# Get-ChildItem | Select-Object; exit $x');
  assert.ok(comment[0].parts.every(part => part.kind === 'comment'));
});

test('PowerShell support applies to both tool names and keeps other tools plain', () => {
  for (const tool of ['pwsh', 'powershell', 'functions.pwsh']) {
    const rows = rowsFor('Get-ChildItem -Path .', tool);
    assert.ok(rows[0].parts.some(part => part.kind === 'function' && part.text === 'Get-ChildItem'));
    assert.ok(rows[0].parts.some(part => part.kind === 'property' && part.text === '-Path'));
  }
  const plain = rowsFor('Get-ChildItem -Path .', 'json');
  assert.ok(plain[0].parts.every(part => part.kind === undefined));
});
