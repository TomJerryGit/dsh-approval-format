import { Lexer } from 'marked';

// CommonMark requires three spaces after a single-digit list marker. Some
// approval reasons use two for child bullets, which otherwise become siblings.
function nestIndentedBullets(tokens) {
  const result = [];
  for (const token of tokens) {
    const previous = result.at(-1);
    if (previous?.type === 'list' && previous.ordered && token.type === 'list' &&
        !token.ordered && /^ {2}[-+*][ \t]/.test(token.raw)) {
      const end = token.items.findIndex(item => !/^ {2,}[-+*][ \t]/.test(item.raw));
      const count = end < 0 ? token.items.length : end;
      if (count) previous.items.at(-1).tokens.push({ ...token, items: token.items.slice(0, count) });
      if (end >= 0) result.push({ ...token, items: token.items.slice(end) });
    } else {
      result.push(token);
    }
  }
  return result;
}

// Only build known React elements. Never interpret HTML or load remote images
// from a tool's approval reason.
export function renderReason(h, source, auditReason = '') {
  function render(tokens) {
    return nestIndentedBullets(tokens).map((token, key) => {
      const children = () => render(token.tokens);
      switch (token.type) {
        case 'space': return null;
        case 'text': return token.tokens ? children() : token.text;
        case 'escape': return token.text;
        case 'hr': case 'br': return h(token.type, { key });
        case 'strong': case 'em': case 'del': case 'blockquote':
          return h(token.type, { key }, children());
        case 'paragraph': return h('p', { key }, children());
        case 'heading': return h('h' + token.depth, { key }, children());
        case 'codespan': return h('code', { key }, token.text);
        case 'code': return h('pre', { key, className: 'dshaf-md-code' },
          token.lang ? h('span', { className: 'dshaf-md-language' }, token.lang) : null, token.text);
        case 'link':
          return /^https?:\/\//i.test(token.href)
            ? h('a', { key, href: token.href, target: '_blank', rel: 'noopener noreferrer' }, children())
            : token.raw;
        case 'list':
          return h(token.ordered ? 'ol' : 'ul', { key, start: token.ordered ? token.start : undefined },
            token.items.map((item, i) => h('li', { key: i }, render(item.tokens))));
        case 'checkbox': return h('span', { key, className: 'dshaf-check' }, token.checked ? '☑ ' : '☐ ');
        case 'table': {
          // GFM drops surplus cells. In an approval, keep those details visible.
          const overflow = token.raw.split('\n').slice(2).some(line =>
            line.trim().replace(/\\./g, 'x').replace(/^\||\|$/g, '').split('|').length > token.header.length);
          if (overflow) return h('pre', { key, className: 'dshaf-md-code' }, token.raw);
          const row = (cells, tag, index) => h('tr', { key: index }, cells.map((cell, i) =>
            h(tag, { key: i, style: { textAlign: token.align[i] || 'start' } }, render(cell.tokens))));
          return h('table', { key, className: 'dshaf-table' },
            h('thead', null, row(token.header, 'th', 0)),
            h('tbody', null, token.rows.map((cells, i) => row(cells, 'td', i))));
        }
        default: return token.raw;
      }
    });
  }
  try {
    // DSH prefixes the justification with a localized permission sentence.
    // Match its exact suffix using the audit reason, without parsing translated copy.
    const heading = /^escalate sandbox to [\w-]+: ( {0,3}#{1,6}[ \t][\s\S]*)$/.exec(auditReason)?.[1];
    const markdown = heading && source.endsWith(heading) && source.length > heading.length
      ? source.slice(0, -heading.length).trimEnd() + '\n\n' + heading
      : source;
    return render(Lexer.lex(markdown, { gfm: true }));
  } catch {
    // An unusual reason must not hide the separate command or decision buttons.
    return h('p', null, source);
  }
}
