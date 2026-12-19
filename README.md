# dsh-approval-format

**English** · [简体中文](./README.zh-CN.md)

Article-style cards for **pending approvals** in DeepSeek Harness. Approval content is rendered as a readable document instead of a single plain-text paragraph, while every decision still goes through the original approval channel.

> Status: presentation-only plugin. It does not change approval policy, permission checks, or tool execution.

## What it looks like

```text
● Waiting for approval     [Normal]                      View raw · Copy
────────────────────────────────────────────────────────────────────────
Check the working tree and summarize the changes.
Tool · bash

Execution detail   Command                    [Split by command ▾]  Copy
  1  git status --short &&
       git diff --stat
────────────────────────────────────────────────────────────────────────
Enter allow once · Esc reject                      [Reject] [Allow once]
```

## Features

- **Markdown in approval reasons** supports nested lists, tasks, quotes, tables, thematic breaks, bold and italic together, strikethrough, escaped punctuation, inline code, fenced code and HTTP(S) links. HTML stays literal and remote images are never loaded.
- **Interface language.** Card labels, buttons and keyboard hints follow the DSH interface language (English or Chinese). Approval text and tool arguments keep their original wording.
- **Code details.** Shell commands and JSON tool arguments appear in a line-numbered code block.
- **Risk badge**: detects patterns such as `danger-full-access`, `sudo`, `rm -rf`, `Remove-Item`, or `--force`.
- **Raw view and copy.** Select **View raw** at the top of the card to read the original approval text and the full command with their exact line breaks, in plain text. **Copy** in the card header copies the approval text and execution details together. **Copy** in the command block copies the original command, including its whitespace and newlines. Line numbers, syntax colors and display breaks stay on screen.
- **Keyboard decisions**: Enter allows once, Esc rejects, without hijacking focused inputs or buttons.
- **Error fallback**: if rich rendering fails, a minimal raw card still exposes reject/allow.
- **Performance guards.** The card caches parsed Markdown. The formatted execution preview uses the first 100,000 characters and expands to at most 2,000 lines. **View raw** shows the full text.

## Reading commands

The formatted view starts in **Horizontal scroll**. **View raw** keeps the title size and defaults to **Wrap lines**. Each card remembers the two layouts independently. Both views also offer **Split by command** for Bash and PowerShell (`pwsh`/`powershell`). Raw mode shows the full text without line numbers or syntax colors. Text beyond the formatted preview limits still wraps at the edge of the block.

The card highlights JavaScript, TypeScript and Python locally. Calls such as `obj.clean()` and attribute reads such as `obj.name` have distinct colors. The preview never executes code.

- **Inline scripts** include `node -e`, `node --eval`, `node -p`, `node --print`, `"$DSH_NODE_EXECUTABLE" -e`, and `python3 -c`. Use a single quoted argument. Shell expansions or concatenated fragments retain their Bash presentation.
- **Quoted heredocs** can supply code to Node or Python on standard input. Use the `TS` delimiter for TypeScript on Node. For `cat > check-new.mjs <<'JS'`, the output extension selects the language (`.js`, `.mjs`, `.cjs`, `.ts`, `.mts`, `.cts`, `.py`).
- **Split by command** separates Bash and PowerShell statements, preserving loop headers, strings and quoted semicolons. Added breaks have no source line number. **View raw** and **Copy** retain all original quotes, escapes and whitespace.

| View | How it displays the command |
| --- | --- |
| Horizontal scroll | Keeps the original line breaks. Scroll sideways to read a long line. |
| Wrap lines | Wraps long lines at the edge of the block so you can read them without scrolling sideways. |
| Split by command | Starts a new display line at an outer Bash or PowerShell command boundary. In `printf '%s\n' 'a && b' && pwd`, the quoted `a && b` stays together and `pwd` starts a separate command. |

## Install

### This fork

Install the localized card and command views from a local checkout of this fork. These changes have not been published to npm. Run the following at the root of the clone containing your local `feature/approval-command-views` branch. `pwd -P` supplies the absolute directory of the built plugin to DSH.

```sh
git switch feature/approval-command-views
npm ci && npm run build
dsh plugin --profile web add "$(pwd -P)"
```

### Original plugin

TomJerryGit publishes the original `dsh-approval-format` package on npm. To install that release, choose the command for your profile.

```sh
dsh plugin --profile web add dsh-approval-format
# Desktop profile
dsh plugin --profile desktop add dsh-approval-format
```

To install from the original repository, run `dsh plugin --profile web add github:TomJerryGit/dsh-approval-format`. In the DSH interface, **Plugins → Install** accepts a package directory. **Plugins → Discover** offers the version listed in the [original market index](https://tomjerrygit.github.io/dsh-approval-format/index.json).

## Compatibility

- DSH: `>=0.2.0-rc.2` (declared in `engines.dsh`)
- Client: Web (`dsh.client.platform: "web"`)
- Depends on the shipped approval composer and chat client; it registers a higher-priority `conversation.composer` chain entry for pending approvals.

## Permissions and risk

- No network requests, no credentials, no file access, no Host routes.
- Reads the current approval request and the correlated tool call from the Client; does not write session data.
- Presentation-only: removing the plugin restores the built-in approval card.

## Development

Edit the card in `src/client.js` and the shell and embedded language parsers in `src/command.js` and `src/embedded.js`. Run `npm run build` followed by `npm test` to build and check the code bundled into the root `client.js` that DSH loads. The client uses React from the browser module table. Reload DSH (or restart the desktop app) to load the rebuilt module.

## License

MIT
