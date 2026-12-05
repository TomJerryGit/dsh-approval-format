import { forEachChild, parse } from 'unbash';
import { interpreterScript, paintEmbedded } from './embedded.js';

const kinds = [undefined, 'command', 'string', 'operator', 'variable', 'number', 'comment', 'keyword', 'function', 'property', 'type', 'punctuation'];
const tokenKind = {
  SingleQuoted: 'string', DoubleQuoted: 'string', AnsiCQuoted: 'string', LocaleString: 'string',
  HereDocDelimiter: 'string', HereDocBody: 'string', SimpleExpansion: 'variable',
  ParameterExpansion: 'variable', FileDescriptorVariable: 'variable', FileDescriptor: 'number',
  Negation: 'operator', Time: 'keyword',
};
const firstKeyword = { If: 'if', Elif: 'elif', For: 'for', ArithmeticFor: 'for', Case: 'case', Select: 'select', Coproc: 'coproc' };

function plainRows(text) {
  return text.split('\n').map((line, index) => ({ line: index + 1, parts: line ? [{ text: line }] : [] }));
}

function bashMarkup(text, splitCommands) {
  const root = parse(text);
  const styles = new Uint8Array(text.length);
  const cuts = new Map();
  const codeBodies = [];
  const paint = (kind, pos, end) => styles.fill(kinds.indexOf(kind), pos, end);

  function redirections(command) {
    return [...command.prefix ?? [], ...command.suffix ?? []]
      .filter(part => part.type === 'Redirect' || part.type === 'HereDoc' || part.type === 'HereString')
      .sort((left, right) => left.pos - right.pos);
  }

  function isDescriptor(part, number) {
    return part.descriptor === undefined ||
      part.descriptor.type === 'FileDescriptor' && part.descriptor.value === number;
  }

  function inputHereDoc(parts) {
    const input = parts.filter(part => isDescriptor(part, 0) &&
      (part.type === 'HereDoc' || part.type === 'HereString' ||
        part.type === 'Redirect' && ['<', '<>', '<&'].includes(part.operator))).at(-1);
    return input?.type === 'HereDoc' && input.delimiter?.quoted && input.closing ? input : null;
  }

  function outputLanguage(command, parts) {
    if (command.name?.text !== 'cat' ||
      command.suffix?.some(part => part.type === 'Word' && part.text !== '-' && !part.text.startsWith('-'))) return null;
    const stdout = parts.filter(part => part.type === 'Redirect' && isDescriptor(part, 1) &&
      ['>', '>>', '>|', '>&', '&>', '&>>'].includes(part.operator)).at(-1);
    const target = stdout?.target;
    if (!target || /[$`*?]/.test(target.text)) return null;
    const extension = /\.([a-z]+)$/i.exec(target.value)?.[1]?.toLowerCase();
    if (['js', 'mjs', 'cjs'].includes(extension)) return 'javascript';
    if (['ts', 'mts', 'cts'].includes(extension)) return 'typescript';
    if (extension === 'py') return 'python';
    return null;
  }

  // unbash identifies binary operators but omits their offsets and list semicolons.
  // Inspect only the gap between AST siblings. An existing newline already separates rows.
  function markGap(start, end, expected, split) {
    const gap = text.slice(start, end);
    const op = /^[ \t]*(\|\||&&|\|&|[;|&])/.exec(gap);
    if (op && op[1] === expected) {
      const after = start + op[0].length;
      paint('operator', after - expected.length, after);
      if (split && /^[ \t]*$/.test(text.slice(after, end)) && !gap.includes('\n')) cuts.set(end, 1);
    }
    for (const comment of gap.matchAll(/#[^\n]*/g)) {
      paint('comment', start + comment.index, start + comment.index + comment[0].length);
    }
  }

  // Compound commands carry keyword boundaries as gaps between their AST children.
  // Cut only those gaps, never text inside a quoted word or an expansion.
  function markControl(start, end, keyword, before = false, after = false) {
    if (start === undefined || end === undefined || start > end) return;
    const gap = text.slice(start, end);
    const match = new RegExp(`\\b${keyword}\\b[ \\t]*$`).exec(gap);
    if (!match) return;
    const pos = start + match.index;
    paint('keyword', pos, pos + keyword.length);
    if (!splitCommands) return;
    if (before && pos > start && !text.slice(start, pos).includes('\n')) cuts.set(pos, 1);
    if (after && end < text.length && !text.slice(pos, end).includes('\n')) cuts.set(end, 1);
  }

  function walk(node, outer) {
    if (node.errors?.length || (node.type === 'HereDoc' && !node.closing)) {
      throw new SyntaxError('Incomplete Bash syntax');
    }

    const kind = tokenKind[node.type];
    if (kind) paint(kind, node.pos, node.end);
    const keyword = node.type === 'While' ? node.kind : firstKeyword[node.type];
    if (keyword && text.startsWith(keyword, node.pos)) paint('keyword', node.pos, node.pos + keyword.length);

    let outerChildren = false;
    switch (node.type) {
      case 'Script':
      case 'CompoundList': {
        let start = node.pos;
        let separator;
        for (const stmt of node.commands) {
          markGap(start, stmt.pos, separator, outer && splitCommands);
          start = stmt.command.end;
          separator = stmt.background ? '&' : ';';
        }
        markGap(start, node.end, separator, false);
        outerChildren = outer;
        break;
      }
      case 'Pipeline':
      case 'AndOr':
        for (let i = 1; i < node.commands.length; i++) {
          markGap(node.commands[i - 1].end, node.commands[i].pos, node.operators[i - 1], outer && splitCommands);
        }
        outerChildren = outer;
        break;
      case 'Statement':
        outerChildren = outer;
        break;
      case 'For':
      case 'ArithmeticFor':
        markControl(node.wordlist?.at(-1)?.end ?? node.name?.end ?? node.pos, node.body?.pos, 'do', false, true);
        markControl(node.body?.end, node.end, 'done', true);
        outerChildren = outer;
        break;
      case 'While':
        markControl(node.clause?.end, node.body?.pos, 'do', false, true);
        markControl(node.body?.end, node.end, 'done', true);
        outerChildren = outer;
        break;
      case 'If': {
        markControl(node.clause?.end, node.then?.pos, 'then', false, true);
        let prior = node.then?.end;
        for (const branch of node.elif ?? []) {
          markControl(prior, branch.clause?.pos, 'elif', true);
          prior = branch.then?.end;
        }
        if (node.else) markControl(prior, node.else.pos, 'else', true, true);
        markControl(node.else?.end ?? prior, node.end, 'fi', true);
        outerChildren = outer;
        break;
      }
      case 'Elif':
        markControl(node.pos, node.clause?.pos, 'elif', true);
        markControl(node.clause?.end, node.then?.pos, 'then', false, true);
        outerChildren = outer;
        break;
      case 'Command': {
        if (node.name) paint('command', node.name.pos, node.name.end);
        const script = interpreterScript(node);
        if (script?.inline) {
          codeBodies.push(script);
          break;
        }
        const parts = redirections(node);
        const input = inputHereDoc(parts);
        if (input) {
          const interpreter = script?.language;
          const language = interpreter ?? outputLanguage(node, parts);
          if (language) {
            const grammar = interpreter === 'javascript' && /^(?:TS|TYPESCRIPT)$/i.test(input.delimiter.value)
              ? 'typescript' : language;
            codeBodies.push({ body: input.body, language: grammar });
          }
        }
        break;
      }
      case 'Word':
        if (/^[0-9]+$/.test(node.text)) paint('number', node.pos, node.end);
        break;
      case 'Assignment':
        paint('variable', node.pos, node.pos + node.name.length);
        break;
      case 'HereDoc':
      case 'HereString':
      case 'Redirect': {
        const pos = node.descriptor?.end ?? node.pos;
        if (text.startsWith(node.operator, pos)) paint('operator', pos, pos + node.operator.length);
        if (node.closing) paint('string', node.closing.pos, node.closing.end);
        break;
      }
    }
    forEachChild(node, child => walk(child, outerChildren));
  }

  walk(root, true);
  for (const script of codeBodies) paintEmbedded(text, script, paint, cuts, splitCommands);
  return { styles, cuts };
}

/** Physical rows carry the original line number. Join continuation rows without a newline. */
export function commandRows(text, toolName, splitCommands) {
  if (!/^(?:functions\.)?bash$/i.test(toolName)) return plainRows(text);
  let markup;
  try {
    markup = bashMarkup(text, splitCommands);
  } catch {
    return plainRows(text);
  }

  const { styles, cuts } = markup;
  let line = 1;
  let row = { line, parts: [] };
  const rows = [row];
  for (let pos = 0; pos < text.length;) {
    if (text[pos] === '\n') {
      row = { line: ++line, parts: [] };
      rows.push(row);
      pos++;
      continue;
    }
    if (cuts.has(pos)) {
      row = { line: null, indent: cuts.get(pos), parts: [] };
      rows.push(row);
    }
    const start = pos++;
    while (pos < text.length && styles[pos] === styles[start] && text[pos] !== '\n' && !cuts.has(pos)) pos++;
    const part = { text: text.slice(start, pos) };
    if (styles[start]) part.kind = kinds[styles[start]];
    row.parts.push(part);
  }
  // A generated argument list can contain tens of thousands of tokens on one line.
  // Keep that row readable without creating a React element for each token.
  for (const row of rows) {
    if (row.parts.length > 512) row.parts = [{ text: row.parts.map(part => part.text).join('') }];
  }
  return rows;
}
