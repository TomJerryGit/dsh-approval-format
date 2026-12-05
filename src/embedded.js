import { parser as javascript } from '@lezer/javascript';
import { parser as python } from '@lezer/python';
import { classHighlighter, highlightTree } from '@lezer/highlight';

const parsers = { javascript, python, typescript: javascript.configure({ dialect: 'ts' }) };
const colors = {
  'tok-keyword': 'keyword', 'tok-string': 'string', 'tok-string2': 'string',
  'tok-comment': 'comment', 'tok-number': 'number', 'tok-bool': 'number',
  'tok-operator': 'operator', 'tok-propertyName': 'property', 'tok-typeName': 'type',
  'tok-className': 'type', 'tok-regexp': 'string', 'tok-punctuation': 'punctuation',
};

function interpreterLanguage(name) {
  if (/^"?\$(?:DSH_NODE_EXECUTABLE|\{DSH_NODE_EXECUTABLE\})"?$/.test(name?.text)) return 'javascript';
  const executable = name?.value?.split('/').at(-1);
  if (executable === 'node' || executable === 'nodejs') return 'javascript';
  if (/^python(?:[23](?:\.\d+)?)?$/.test(executable)) return 'python';
  return null;
}

// Keep an offset for each decoded character. Shell escapes must remain visible
// in the approval card even when they aren't part of the interpreter's input.
function literalBody(quote) {
  if (!quote || !['SingleQuoted', 'DoubleQuoted'].includes(quote.type)) return null;
  const pos = quote.pos + 1, end = quote.end - 1;
  if (quote.type === 'SingleQuoted') return { pos, end };
  if (quote.parts.some(part => part.type !== 'Literal')) return null;
  const raw = quote.text.slice(1, -1);
  if (!raw.includes('\\')) return { pos, end };
  const offsets = [];
  let decoded = '';
  for (let i = 0; i < raw.length; i++) {
    offsets.push(pos + i);
    if (raw[i] === '\\' && /["$`\\]/.test(raw[i + 1])) i++;
    decoded += raw[i];
  }
  if (decoded !== quote.parts.map(part => part.value).join('')) return null;
  offsets.push(end);
  return { pos, end, decoded, offsets };
}

export function interpreterScript(command) {
  const language = interpreterLanguage(command.name);
  if (!language) return null;
  const args = (command.suffix ?? []).filter(part => part.type === 'Word');
  const isPython = language === 'python';
  const option = isPython ? /^-c$/ : /^(?:-e|-p|--eval|--print)$/;
  const attached = isPython ? /^-c$/ : /^(?:-e|-p|--eval=|--print=)$/;
  const allowed = isPython ? /^-[bBdEiIOPqsSuv]+$/ : /^--(?:input-type=(?:module|commonjs)|experimental-strip-types|no-warnings|enable-source-maps)$/;
  for (const [i, arg] of args.entries()) {
    const flag = arg.text;
    if (flag === '-') return { language };
    let quote;
    if (option.test(flag)) {
      const value = args[i + 1];
      if (value?.parts?.length !== 1) return null;
      quote = value.parts[0];
    } else if (arg.parts?.length === 2 && arg.parts[0].type === 'Literal' && attached.test(arg.parts[0].text)) {
      quote = arg.parts[1];
    } else {
      // Stop at a script name, option terminator or unfamiliar argument-taking flag.
      if (allowed.test(flag)) continue;
      return null;
    }
    const body = literalBody(quote);
    return body && { body, language, inline: true };
  }
  return { language };
}

function identifierKind(node) {
  const parent = node.parent;
  if (!parent) return;
  if (['FunctionDefinition', 'FunctionDeclaration', 'FunctionExpression', 'MethodDeclaration'].includes(parent.name)) return 'function';
  if (['ClassDefinition', 'ClassDeclaration'].includes(parent.name)) return 'type';
  // Only the callee is a function. In obj.prop.fn(arg), prop remains a property.
  const target = parent.name === 'MemberExpression' && node.name === 'PropertyName' ? parent : node;
  if (target.parent?.name === 'CallExpression' && target.parent.firstChild.from === target.from) return 'function';
  if (target.parent?.name === 'NewExpression') return 'type';
  if (node.name === 'PropertyName' || node.name === 'PropertyDefinition') return 'property';
}

// Return visual breaks only. Existing line breaks and all literal source bytes
// are retained by the caller. In particular, a JS ForSpec is not a block.
function statementBreaks(tree, source, inline) {
  const breaks = new Map();
  let depth = inline ? 1 : 0;
  const blocks = new Set(['Block', 'ClassBody', 'Body']);
  tree.iterate({
    enter(ref) {
      if (blocks.has(ref.name)) depth++;
      if (!['Script', 'StatementGroup'].includes(ref.name) && !blocks.has(ref.name)) return;
      const first = ref.node.firstChild;
      for (let child = first?.nextSibling; child; child = child.nextSibling) {
        if (child.name === ';' || child.name.endsWith('Comment')) continue;
        const prev = child.prevSibling;
        if (prev.name === '{' && child.name === '}') continue;
        if (source.slice(prev.to, child.from).includes('\n')) continue;
        const indent = child.name === '}' ? depth - 1 : depth;
        breaks.set(child.from, indent);
      }
    },
    leave(ref) { if (blocks.has(ref.name)) depth--; },
  });
  if (inline && breaks.size && !source.includes('\n')) {
    breaks.set(0, 1);
    breaks.set(source.length, 0);
  }
  return breaks;
}

export function paintEmbedded(text, { body, language, inline }, paint, cuts, split) {
  const source = body.decoded ?? text.slice(body.pos, body.end);
  const at = i => body.offsets ? body.offsets[i] : body.pos + i;
  const tree = parsers[language].parse(source);
  const names = [];
  let invalid = false;
  tree.iterate({ enter(ref) {
    if (ref.type.isError) invalid = true;
    if (ref.name === '?.') {
      names.push({ from: ref.from, to: ref.to, kind: 'operator' });
    } else if (ref.name === '.' && ref.node.parent?.name === 'MemberExpression') {
      names.push({ from: ref.from, to: ref.to, kind: 'punctuation' });
    }
    if (['VariableName', 'VariableDefinition', 'PropertyName', 'PropertyDefinition'].includes(ref.name)) {
      const kind = identifierKind(ref.node);
      if (kind) names.push({ from: ref.from, to: ref.to, kind });
    }
  } });
  if (invalid && inline) return;
  paint(undefined, body.pos, body.end);
  highlightTree(tree, classHighlighter, (from, to, classes) => {
    const kind = colors[classes.split(' ')[0]];
    if (kind) paint(kind, at(from), at(to));
  });
  for (const { from, to, kind } of names) paint(kind, at(from), at(to));
  if (split && !invalid) {
    for (const [pos, indent] of statementBreaks(tree, source, inline)) cuts.set(at(pos), indent);
  }
}
