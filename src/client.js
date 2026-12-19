import { renderReason } from './markdown.js';
import { commandRows } from './command.js';

window.__ModuleLoader__.load({
  id: 'dsh-approval-format',
  factory(require) {
    const React = require('react');
    const h = React.createElement;

    const zh = {
      waiting: '等待审批',
      reject: '拒绝',
      allowOnce: '允许一次',
      raw: '查看原文',
      layout: '命令布局',
      scroll: '横向滚动',
      wrap: '自动折行',
      commands: '按命令分行',
      truncated: '预览已截断，查看原文可核对全部内容。',
      formatted: '格式化视图',
      copy: '复制',
      copied: '已复制',
      tool: '工具',
      detail: '执行详情',
      expand: '展开全部',
      expandPreview: '展开预览',
      hiddenRows: '还有 {count} 行未显示',
      collapse: '收起',
      riskHigh: '高风险',
      riskMedium: '需注意',
      riskLow: '普通',
      hint: 'Enter 允许一次 · Esc 拒绝',
      command: '命令',
      arguments: '参数',
      fallback: '审批内容渲染失败，已回退为原文。',
    };
    const en = {
      waiting: 'Waiting for approval',
      reject: 'Reject',
      allowOnce: 'Allow once',
      raw: 'View raw',
      layout: 'Command layout',
      scroll: 'Horizontal scroll',
      wrap: 'Wrap lines',
      commands: 'Split by command',
      truncated: 'Preview truncated. View raw to see the full text.',
      formatted: 'Formatted view',
      copy: 'Copy',
      copied: 'Copied',
      tool: 'Tool',
      detail: 'Execution detail',
      expand: 'Expand all',
      expandPreview: 'Expand preview',
      hiddenRows: 'More lines below ({count})',
      collapse: 'Collapse',
      riskHigh: 'High risk',
      riskMedium: 'Review',
      riskLow: 'Normal',
      hint: 'Enter allow once · Esc reject',
      command: 'Command',
      arguments: 'Arguments',
      fallback: 'Approval rendering failed; showing raw content.',
    };

    const STYLE = `
      .dshaf-root {
        padding: 8px calc(var(--dsh-composer-side-clearance, 0px) + 16px) 12px;
        display: flex;
        flex-direction: column;
        align-items: center;
        --dshaf-syntax-keyword: var(--dsw-static-violet-600);
        --dshaf-syntax-command: var(--dsw-static-blue-800);
        --dshaf-syntax-string: color-mix(in srgb, var(--dsw-static-green-500) 65%, var(--dsw-alias-label-primary));
        --dshaf-syntax-number: color-mix(in srgb, var(--dsw-static-amber-600) 60%, var(--dsw-alias-label-primary));
        --dshaf-syntax-operator: var(--dsw-static-blue-600);
      }
      body[data-ds-dark-theme] .dshaf-root {
        --dshaf-syntax-keyword: var(--dsw-static-violet-400);
        --dshaf-syntax-command: var(--dsw-static-blue-300);
        --dshaf-syntax-string: var(--dsw-static-green-400);
        --dshaf-syntax-number: var(--dsw-static-amber-400);
        --dshaf-syntax-operator: var(--dsw-static-blue-400);
      }
      .dshaf-card {
        width: 100%;
        max-width: min(var(--dsh-chat-content-width), 920px);
        border: 1px solid var(--dsw-alias-state-warn-secondary);
        border-top: 3px solid var(--dsw-alias-state-warn-primary);
        border-radius: 16px;
        background: var(--dsw-specific-input-major);
        box-shadow: var(--dsw-shadow-lv2);
        overflow: hidden;
        display: flex;
        flex-direction: column;
        max-height: min(72vh, 560px);
      }
      .dshaf-strip {
        display: flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 8px;
        min-height: 36px;
        flex: 0 0 auto;
        padding: 8px 16px;
        background: var(--dsw-alias-state-warn-tertiary);
        color: var(--dsw-alias-state-warn-primary);
        font-size: 13px;
        font-weight: 500;
        line-height: 18px;
      }
      .dshaf-dot { width: 8px; height: 8px; border-radius: 50%; background: currentColor; flex: none; }
      .dshaf-risk {
        border-radius: 999px;
        padding: 0 8px;
        font-size: 11px;
        font-weight: 500;
        line-height: 16px;
        border: 1px solid currentColor;
      }
      .dshaf-risk-high { color: var(--dsw-alias-state-error-primary); }
      .dshaf-risk-medium { color: var(--dsw-alias-state-warn-primary); }
      .dshaf-risk-low { color: var(--dsw-alias-label-tertiary); }
      .dshaf-strip-actions { margin-left: auto; display: flex; align-items: center; gap: 10px; }
      .dshaf-text-btn {
        border: 0;
        background: transparent;
        color: inherit;
        cursor: pointer;
        padding: 0;
        font: inherit;
        font-size: 12px;
        text-decoration: underline;
        text-underline-offset: 2px;
      }
      .dshaf-text-btn:hover { opacity: 0.8; }
      .dshaf-body {
        padding: 12px 16px 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-height: 0;
        flex: 1 1 auto;
        overflow-y: auto;
      }
      .dshaf-title { color: var(--dsw-alias-label-primary); font-size: 16px; font-weight: 600; line-height: 1.55; }
      .dshaf-meta { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; color: var(--dsw-alias-label-tertiary); font-size: 12px; line-height: 20px; }
      .dshaf-chip { display: inline-flex; align-items: center; border: 1px solid var(--dsw-alias-border-l1); border-radius: 999px; padding: 0 8px; line-height: 18px; font-size: 11px; }
      .dshaf-md { font-weight: 400; overflow-wrap: anywhere; }
      .dshaf-md p { margin: 4px 0; line-height: 1.65; white-space: pre-wrap; }
      .dshaf-md :is(h1, h2, h3, h4, h5, h6) { font: inherit; font-weight: 700; margin: 12px 0 4px; }
      .dshaf-md h1 { font-size: 1.25em; }
      .dshaf-md h2 { font-size: 1.125em; }
      .dshaf-md :is(ul, ol) { margin: 4px 0; padding-inline-start: 1.65em; line-height: 1.65; list-style-position: outside; }
      .dshaf-md ol { list-style-type: decimal; }
      .dshaf-md ul { list-style-type: disc; }
      .dshaf-md li { display: list-item; margin: 2px 0; }
      .dshaf-md li :is(ul, ol) { margin: 2px 0; }
      .dshaf-md li ul { list-style-type: circle; }
      .dshaf-md blockquote { margin: 6px 0; padding: 2px 12px; border-inline-start: 3px solid var(--dsw-alias-border-l2); color: var(--dsw-alias-label-secondary); }
      .dshaf-md code { font-family: var(--ds-font-family-code), monospace; font-size: 0.94em; font-weight: 500; color: var(--dshaf-syntax-command); background: color-mix(in srgb, var(--dshaf-syntax-command) 10%, transparent); border: 1px solid var(--dsw-alias-border-l2); border-radius: 4px; padding: 0.05em 0.32em; display: inline-block; box-sizing: border-box; max-width: 100%; line-height: 1.35; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dshaf-md-code { margin: 6px 0; padding: 10px 12px; border: 1px solid var(--dsw-alias-border-l2); border-radius: 8px; font: 13px/1.6 var(--ds-font-family-code); white-space: pre-wrap; overflow-wrap: anywhere; }
      .dshaf-md-language { display: block; color: var(--dsw-alias-label-secondary); font-size: 12px; }
      .dshaf-md a { color: var(--dsw-alias-link); text-decoration: underline; }
      .dshaf-md strong { font-weight: 700; }
      .dshaf-md em { font-style: italic; font-synthesis: style weight; }
      .dshaf-md del { text-decoration: line-through; }
      .dshaf-md hr { height: 0; margin: 12px 0; border: 0; border-top: 1px solid var(--dsw-alias-label-tertiary); }
      .dshaf-table { width: 100%; table-layout: fixed; border-collapse: collapse; margin: 6px 0; font-size: 12.5px; }
      .dshaf-table th, .dshaf-table td { border: 1px solid var(--dsw-alias-border-l1); padding: 5px 8px; text-align: left; vertical-align: top; }
      .dshaf-table th { background: var(--dsw-alias-bg-layer-2); font-weight: 600; }
      .dshaf-code { border: 1px solid var(--dsw-alias-border-l1); border-radius: 10px; overflow: hidden; background: var(--dsw-alias-bg-layer-2); flex: 0 0 auto; }
      .dshaf-code-head { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 7px 12px; border-bottom: 1px solid var(--dsw-alias-border-l1); color: var(--dsw-alias-label-tertiary); font-size: 11px; }
      .dshaf-code-body { max-height: min(300px, 38vh); overflow: auto; padding: 8px 0; }
      .dshaf-line { display: flex; gap: 10px; min-width: max-content; font-family: var(--ds-font-family-code); font-size: 12.5px; line-height: 1.65; }
      .dshaf-line-no { flex: 0 0 28px; text-align: right; padding-right: 8px; color: var(--dsw-alias-label-tertiary); user-select: none; position: sticky; left: 0; background: var(--dsw-alias-bg-layer-2); z-index: 1; }
      .dshaf-line code { flex: 1; white-space: pre; overflow-wrap: normal; font-family: inherit; }
      .dshaf-layout { margin-inline-start: auto; max-width: 100%; font: inherit; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-2); border: 1px solid var(--dsw-alias-border-l1); border-radius: 4px; }
      .dshaf-wrapped .dshaf-line { min-width: 0; }
      .dshaf-wrapped .dshaf-line code { min-width: 0; white-space: pre-wrap; overflow-wrap: anywhere; }
      .dshaf-continuation code { padding-inline-start: min(calc(var(--dshaf-indent, 1) * 2ch), 25%); }
      .dshaf-raw { margin: 0; padding: 0 10px; font: 12.5px/1.65 var(--ds-font-family-code); white-space: pre; }
      .dshaf-wrapped .dshaf-raw { white-space: pre-wrap; overflow-wrap: anywhere; }
      .dshaf-raw-break::before { content: '\\A'; white-space: pre; }
      .dshaf-raw-break::after { content: ''; display: inline-block; width: min(calc(var(--dshaf-indent, 1) * 2ch), 25%); }
      .dshaf-keyword { color: var(--dshaf-syntax-keyword); font-weight: 600; }
      .dshaf-command { color: var(--dshaf-syntax-command); font-weight: 600; }
      .dshaf-function { color: var(--dshaf-syntax-number); font-weight: 600; }
      body[data-ds-dark-theme] .dshaf-function { color: color-mix(in srgb, var(--dsw-static-amber-100) 65%, var(--dsw-static-amber-400)); }
      .dshaf-property { color: var(--dshaf-syntax-command); }
      .dshaf-type { color: var(--dshaf-syntax-keyword); }
      .dshaf-punctuation { color: var(--dsw-alias-label-secondary); }
      .dshaf-string { color: var(--dshaf-syntax-string); }
      .dshaf-operator { color: var(--dshaf-syntax-operator); }
      .dshaf-variable, .dshaf-number { color: var(--dshaf-syntax-number); }
      .dshaf-comment { color: var(--dsw-alias-label-tertiary); font-style: italic; }
      .dshaf-empty-code { padding: 10px 12px; color: var(--dsw-alias-label-tertiary); font-size: 12px; }
      .dshaf-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; padding: 10px 16px; flex: 0 0 auto; flex-wrap: wrap; border-top: 1px solid var(--dsw-alias-border-l1); }
      .dshaf-preview-notice { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; gap: 6px 12px; flex: none; padding: 8px 16px; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-state-warn-tertiary); border-inline-start: 3px solid var(--dsw-alias-state-warn-primary); font-size: 13px; }
      .dshaf-preview-notice button { font-weight: 600; border-color: currentColor; padding: 4px 12px; }
      .dshaf-hint { margin-right: auto; color: var(--dsw-alias-label-tertiary); font-size: 11px; }
      .dshaf-btn {
        border: 1px solid var(--dsw-alias-border-l1);
        background: transparent;
        color: var(--dsw-alias-label-primary);
        border-radius: 8px;
        padding: 7px 14px;
        font-size: 13px;
        line-height: 18px;
        cursor: pointer;
        transition: background 120ms ease-out;
      }
      .dshaf-btn:hover:not(:disabled) { background: var(--dsw-alias-bg-layer-2); }
      .dshaf-btn:disabled { cursor: default; opacity: 0.55; }
      .dshaf-btn-primary { border-color: transparent; background: var(--dsw-alias-label-primary); color: var(--dsw-specific-input-major); }
      .dshaf-btn-primary:hover:not(:disabled) { opacity: 0.9; background: var(--dsw-alias-label-primary); }
      .dshaf-root:focus-visible, .dshaf-card:focus-visible { outline: 2px solid var(--dsw-alias-state-info-primary); outline-offset: 2px; }
      @media (prefers-reduced-motion: reduce) { .dshaf-btn { transition: none; } }
    `;

    /** Classify rough risk from the displayed reason plus correlated detail. */
    const riskOf = (text) => {
      const lowered = String(text || '').toLowerCase();
      if (/(danger-full-access|sudo\b|rm\s+-rf|remove-item|format-volume|drop\s+table|--force|dangerously)/.test(lowered)) return 'high';
      if (/(write|edit|delete|remove|install|download|upload|curl|invoke-webrequest|network|http)/.test(lowered)) return 'medium';
      return 'low';
    };

    /** Extract the correlated tool call's command or arguments as text. */
    const toolDetailOf = (snapshot, callId) => {
      if (callId === undefined || callId === null) return null;
      for (const node of snapshot.nodes.values()) {
        const root = node.kind === 'tool-call' ? node.data.root : undefined;
        if (root === undefined || root.callId !== callId || 'kind' in root || root.phase !== 'start') continue;
        try {
          const args = JSON.parse(root.argsRaw);
          if (typeof args.command === 'string') return { text: args.command, language: 'shell' };
          return { text: JSON.stringify(args, null, 2), language: 'json' };
        } catch {
          return null;
        }
      }
      return null;
    };

    /** Keep decisions reachable if rich rendering ever throws. */
    class ApprovalErrorBoundary extends React.Component {
      constructor(props) {
        super(props);
        this.state = { error: false };
      }
      static getDerivedStateFromError() {
        return { error: true };
      }
      render() {
        if (!this.state.error) return this.props.children;
        const pending = this.props.pending;
        const t = this.props.t;
        const answer = (outcome) => {
          if (pending && pending.answerable !== false) Promise.resolve(pending.answer(outcome)).catch(() => {});
        };
        return h('div', { className: 'dshaf-root', role: 'alert' },
          h('div', { className: 'dshaf-card' },
            h('div', { className: 'dshaf-strip' }, h('span', { className: 'dshaf-dot' }), t('waiting')),
            h('div', { className: 'dshaf-body' }, h('p', { className: 'dshaf-md' }, t('fallback')), h('pre', { style: { whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' } }, this.props.locale.resolveText(pending?.reason ?? ''))),
            h('div', { className: 'dshaf-actions' },
              h('button', { className: 'dshaf-btn', onClick: () => answer('rejected') }, t('reject')),
              h('button', { className: 'dshaf-btn dshaf-btn-primary', onClick: () => answer('allowed-once') }, t('allowOnce')))));
      }
    }

    // Visual breaks are CSS only. Keep the entire original string, including
    // newlines and anything past the formatted preview's limits, selectable.
    function rawContent(text, rows) {
      const chunks = [];
      let start = 0, offset = 0;
      for (const row of rows) {
        if (row.line === null) {
          chunks.push(text.slice(start, offset), h('span', {
            key: offset, className: 'dshaf-raw-break', 'aria-hidden': true,
            style: { '--dshaf-indent': row.indent },
          }));
          start = offset;
        } else if (row.line > 1) offset++;
        for (const part of row.parts) offset += part.text.length;
      }
      chunks.push(text.slice(start));
      return chunks;
    }

    function ApprovalArticle(props) {
      const pending = props.matched;
      const { t, locale } = props;
      const [answered, setAnswered] = React.useState(false);
      const [rawMode, setRawMode] = React.useState(false);
      const [formattedLayout, setFormattedLayout] = React.useState('scroll');
      const [rawLayout, setRawLayout] = React.useState('wrap');
      const layout = rawMode ? rawLayout : formattedLayout;
      const setLayout = rawMode ? setRawLayout : setFormattedLayout;
      const [copied, setCopied] = React.useState(false);
      const [expanded, setExpanded] = React.useState(false);
      const detail = props.useChat((snapshot) => toolDetailOf(snapshot, pending.callId), (left, right) => left === right || (left !== null && right !== null && left.text === right.text));
      const resolvedDisplayReason = locale.resolveText(pending.displayReason ?? '');
      const resolvedReason = locale.resolveText(pending.reason ?? '');
      const titleText = resolvedDisplayReason.length > 0
        ? resolvedDisplayReason
        : resolvedReason.length > 0
          ? resolvedReason
          : t('waiting');
      const detailText = detail !== null && detail !== undefined && typeof detail.text === 'string' ? detail.text : '';
      const preview = detailText.slice(0, 100000);
      const shellTool = detail?.language === 'shell' &&
        /^(?:functions\.)?(?:bash|pwsh|powershell)$/i.test(pending.toolName ?? '')
        ? pending.toolName : '';
      const risk = React.useMemo(() => riskOf(titleText + '\n' + preview), [titleText, preview]);
      const titleBlocks = React.useMemo(() => renderReason(h, titleText, resolvedReason), [titleText, resolvedReason]);
      const splitCommands = layout === 'commands';
      const skipParsing = rawMode && !splitCommands;
      const rows = React.useMemo(() => skipParsing ? [] : commandRows(preview, shellTool, splitCommands),
        [preview, shellTool, splitCommands, skipParsing]);
      const rawText = React.useMemo(() => rawMode && splitCommands
        ? rawContent(detailText, rows.slice(0, 2000)) : detailText, [rawMode, splitCommands, detailText, rows]);
      const shownRows = rows.slice(0, expanded ? 2000 : 12);
      const truncated = preview.length < detailText.length || rows.length > 2000;
      const language = detail !== null && detail !== undefined && detail.language === 'json' ? 'JSON' : t('command');

      React.useEffect(() => {
        if (!copied) return undefined;
        const timer = setTimeout(() => setCopied(false), 1600);
        return () => clearTimeout(timer);
      }, [copied]);

      const answer = (outcome) => {
        if (answered || pending.answerable === false) return;
        setAnswered(true);
        Promise.resolve(pending.answer(outcome)).catch(() => setAnswered(false));
      };
      const copyText = (text) => {
        const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
        if (clipboard && typeof clipboard.writeText === 'function') clipboard.writeText(text).then(() => setCopied(true)).catch(() => {});
      };

      React.useEffect(() => {
        if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return undefined;
        const onKeyDown = (event) => {
          if (event.defaultPrevented || event.repeat) return;
          const target = event.target;
          const tag = target && target.tagName ? String(target.tagName).toUpperCase() : '';
          if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON' || tag === 'A' || (target && target.isContentEditable)) return;
          if (event.key === 'Enter') {
            event.preventDefault();
            answer('allowed-once');
          } else if (event.key === 'Escape') {
            event.preventDefault();
            answer('rejected');
          }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
        // eslint-disable-next-line react-hooks/exhaustive-deps
      }, [answered, pending]);

      return h('div', {
        className: 'dshaf-root',
        'data-approval-key': pending.key,
        'data-approval-article': 'true',
        role: 'group',
        'aria-label': t('waiting'),
        tabIndex: 0,
        onKeyDown: (event) => {
          if (event.defaultPrevented || (event.target && event.target.closest && event.target.closest('button, input, textarea, select, a[href]'))) return;
          if (event.key === 'Enter') { event.preventDefault(); answer('allowed-once'); }
          if (event.key === 'Escape') { event.preventDefault(); answer('rejected'); }
        },
      },
      h('div', { className: 'dshaf-card' },
        h('div', { className: 'dshaf-strip', role: 'status' },
          h('span', { className: 'dshaf-dot' }),
          t('waiting'),
          h('span', { className: 'dshaf-risk dshaf-risk-' + risk }, risk === 'high' ? t('riskHigh') : risk === 'medium' ? t('riskMedium') : t('riskLow')),
          h('span', { className: 'dshaf-strip-actions' },
            h('button', { type: 'button', className: 'dshaf-text-btn', 'aria-pressed': rawMode, onClick: () => setRawMode((value) => !value) }, rawMode ? t('formatted') : t('raw')),
            h('button', { type: 'button', className: 'dshaf-text-btn', onClick: () => copyText(titleText + '\n\n' + detailText) }, copied ? t('copied') : t('copy')))),
        h('div', { className: 'dshaf-body' },
          h('div', { className: 'dshaf-title' }, rawMode ? h('pre', { style: { margin: '3px 0', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', font: 'inherit' } }, titleText) : h('div', { className: 'dshaf-md' }, titleBlocks)),
          h('div', { className: 'dshaf-meta' },
            h('span', { className: 'dshaf-chip' }, t('waiting')),
            h('span', { className: 'dshaf-chip' }, t('tool') + ' · ' + String(pending.toolName || 'unknown')),
            h('span', { className: 'dshaf-chip dshaf-risk dshaf-risk-' + risk }, risk === 'high' ? t('riskHigh') : risk === 'medium' ? t('riskMedium') : t('riskLow'))),
          detailText.length > 0
            ? h('div', { className: 'dshaf-code' },
                h('div', { className: 'dshaf-code-head' },
                  h('span', null, t('detail')),
                  h('span', { style: { opacity: 0.7 } }, language),
                  h('select', {
                    className: 'dshaf-layout', value: layout, 'aria-label': t('layout'),
                    onChange: (event) => setLayout(event.target.value),
                  }, (shellTool ? ['scroll', 'wrap', 'commands'] : ['scroll', 'wrap']).map(mode =>
                    h('option', { key: mode, value: mode }, t(mode)))),
                  h('button', { type: 'button', className: 'dshaf-text-btn', onClick: () => copyText(detailText) }, copied ? t('copied') : t('copy')),
                  !rawMode && rows.length > 12
                    ? h('button', { type: 'button', className: 'dshaf-text-btn', 'aria-expanded': expanded, onClick: () => setExpanded((value) => !value) }, expanded ? t('collapse') : t(truncated ? 'expandPreview' : 'expand') + ' (' + Math.min(2000, rows.length) + ')')
                    : null),
                h('div', { className: 'dshaf-code-body' + (layout === 'scroll' ? '' : ' dshaf-wrapped') },
                  rawMode ? h('pre', { className: 'dshaf-raw' }, rawText) : shownRows.map((row, index) =>
                    h('div', { className: 'dshaf-line' + (row.line === null ? ' dshaf-continuation' : ''), key: index },
                      h('span', { 'aria-hidden': true, className: 'dshaf-line-no' }, row.line),
                      h('code', { style: row.line === null ? { '--dshaf-indent': row.indent } : undefined }, row.parts.map((part, i) => part.kind
                        ? h('span', { className: 'dshaf-' + part.kind, key: i }, part.text) : part.text))))))
            : null),
        !rawMode && (truncated || rows.length > shownRows.length) ? h('div', { className: 'dshaf-preview-notice' },
          h('strong', null, truncated ? t('truncated') : t('hiddenRows', { count: rows.length - shownRows.length })),
          h('button', { type: 'button', className: 'dshaf-btn', onClick: () => truncated ? setRawMode(true) : setExpanded(true) },
            t(truncated ? 'raw' : 'expand'))) : null,
        h('div', { className: 'dshaf-actions' },
          h('span', { className: 'dshaf-hint' }, t('hint')),
          h('button', { type: 'button', className: 'dshaf-btn', disabled: answered, onClick: () => answer('rejected') }, t('reject')),
          h('button', { type: 'button', className: 'dshaf-btn dshaf-btn-primary', disabled: answered, onClick: () => answer('allowed-once') }, t('allowOnce')))));
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        const locale = ctx.locale;
        const namespace = 'dsh-approval-format';
        ctx.effect(() => locale.register(namespace, { en, zh }), 'approval-format: locale');
        const t = locale.bind(namespace);
        const subscribe = locale.subscribe.bind(locale);
        const snapshot = locale.getSnapshot.bind(locale);
        function ApprovalArticleEntry(props) {
          React.useSyncExternalStore(subscribe, snapshot, snapshot);
          return h(ApprovalErrorBoundary, { key: props.matched.key, pending: props.matched, t, locale },
            h(ApprovalArticle, { ...props, t, locale }));
        }
        ctx.effect(() => {
          const style = document.createElement('style');
          style.dataset.plugin = 'dsh-approval-format';
          style.textContent = STYLE;
          document.head.appendChild(style);
          return () => style.remove();
        }, 'approval-format: styles');
        ctx.slots.inject('conversation.composer', () => ctx.slots.register({
          name: 'conversation.composer',
          priority: 0,
          select: ({ pendingInteraction }) =>
            pendingInteraction !== undefined && pendingInteraction !== null && pendingInteraction.kind === 'approval'
              ? pendingInteraction
              : null,
        }, ApprovalArticleEntry));
      },
    };
  },
});
