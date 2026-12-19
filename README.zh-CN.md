# dsh-approval-format

[English](./README.md) · **简体中文**

这个插件将 DeepSeek Harness 中的**待审批请求**排成一张卡片。你可以分段阅读审批理由，逐行检查命令，再通过 DSH 原有的审批通道作出决定。

> 插件只负责展示。审批策略、权限检查和工具执行由 DSH 负责。

## 卡片示例

```text
● 等待审批    [普通]                                      查看原文 · 复制
────────────────────────────────────────────────────────────────────────
检查工作区状态并汇总改动。
工具 · bash

执行详情   命令                                        [按命令分行 ▾]  复制
  1  git status --short &&
       git diff --stat
────────────────────────────────────────────────────────────────────────
Enter 允许一次 · Esc 拒绝                               [拒绝] [允许一次]
```

## 功能

- 审批说明支持 **Markdown** 标题、嵌套列表、任务列表、引用、表格、分隔线、粗体、斜体、粗斜体、删除线、转义标点、行内代码、代码块及 HTTP(S) 链接。原始 HTML 按文本显示，卡片不会加载远程图片。
- 卡片标签、按钮和快捷键提示跟随 **DSH 界面语言**，支持中文和英文。审批内容和工具参数保留原文。
- **执行详情**用带行号的代码块显示 Shell 命令和 JSON 工具参数。
- 如果文本中出现 `danger-full-access`、`sudo`、`rm -rf`、`Remove-Item`、`--force` 等模式，卡片会显示相应的**风险标记**。
- 点击卡片顶部的「查看原文」，即可用纯文本阅读审批说明和完整命令，保留原始换行。顶部的「复制」会同时复制审批文字和执行详情。命令块内的「复制」只复制命令原文，保留空白和换行。行号、高亮和视图产生的折行只用于显示。
- **按 Enter 允许一次，按 Esc 拒绝**。焦点在输入框或按钮上时，按键由该控件处理。
- 如果排版失败，卡片会显示原文，并保留「拒绝」和「允许一次」按钮。
- 卡片缓存 Markdown 解析结果。执行详情的格式化预览取前 100,000 个字符，最多展开 2,000 行。点击「查看原文」可以阅读完整内容。

## 阅读命令

格式化视图默认「横向滚动」，「查看原文」默认「自动折行」，审批标题保持原字号。每张卡片会分别记住两种视图的布局。Bash 和 PowerShell（`pwsh`/`powershell`）在两种视图下都可以选择「横向滚动」「自动折行」或「按命令分行」。原文始终显示完整内容，不添加行号和语法颜色。超出格式化预览上限的部分仍会按宽度折行。

卡片在本地解析 JavaScript、TypeScript 和 Python。函数调用 `obj.clean()` 和属性读取 `obj.name` 会用不同颜色显示。预览不会运行代码。

- **内联脚本**支持 `node -e`、`node --eval`、`node -p`、`node --print`、`"$DSH_NODE_EXECUTABLE" -e` 和 `python3 -c`。代码应是单个带引号的参数。含 Shell 动态展开或由多个片段拼接的参数保留 Bash 显示方式。
- **带引号的 heredoc** 可向 Node 或 Python 的标准输入传入代码。Node 使用 `TS` 界符时按 TypeScript 着色。对于 `cat > check-new.mjs <<'JS'` 这样的写文件命令，插件按输出扩展名识别 `.js`、`.mjs`、`.cjs`、`.ts`、`.mts`、`.cts` 或 `.py`。
- **按命令分行**会分别处理 Bash 和 PowerShell 的语句，保留循环头、字符串和引号中的分号。新增的视觉续行没有独立行号。「查看原文」和「复制」均保留原始引号、转义和空白。

| 视图 | 显示方式 |
| --- | --- |
| 横向滚动 | 保留原始换行。遇到长行时，向右滚动即可查看余下内容。 |
| 自动折行 | 按代码块宽度折行，方便在窄窗口中阅读长命令。 |
| 按命令分行 | 在 Bash 或 PowerShell 外层命令的边界另起一行。例如，`printf '%s\n' 'a && b' && pwd` 中，引号内的 `a && b` 会完整保留，`pwd` 作为下一条命令显示。 |

## 安装

### 安装此 fork

要使用跟随 DSH 语言的卡片和命令视图，请从本地 fork 构建安装。这些改动尚未发布到 npm。在含有本地工作分支 `feature/approval-command-views` 的克隆根目录运行以下命令。`pwd -P` 会将构建好的插件目录以绝对路径传给 DSH。

```sh
git switch feature/approval-command-views
npm ci && npm run build
dsh plugin --profile web add "$(pwd -P)"
```

### 安装原版插件

npm 上的 `dsh-approval-format` 由原作者 TomJerryGit 发布。安装原版时，请按所用配置选择命令。

```sh
dsh plugin --profile web add dsh-approval-format
# 桌面端配置
dsh plugin --profile desktop add dsh-approval-format
```

要从原作者的仓库安装，请运行 `dsh plugin --profile web add github:TomJerryGit/dsh-approval-format`。在 DSH 界面中，「插件 → 安装」支持选择插件包目录，「插件 → 发现」可安装[原版市场索引](https://tomjerrygit.github.io/dsh-approval-format/index.json)列出的版本。

## 兼容性

- DSH 版本要求为 `>=0.2.0-rc.2`，见 `engines.dsh`。
- 客户端平台为 Web（`dsh.client.platform` 的值为 `"web"`）。
- 插件依赖 DSH 自带的审批输入区和聊天客户端，在 `conversation.composer` 链中注册一个优先级更高的条目来显示待审批请求。

## 权限与风险

- 插件不发送网络请求，不使用凭据，不访问文件，也不注册 Host 路由。
- 插件从客户端读取当前审批请求和对应的工具调用，不写入会话数据。
- 移除插件后，DSH 会恢复内置审批卡片。

## 开发

卡片代码位于 `src/client.js`，Shell 和内嵌语言解析分别位于 `src/command.js` 和 `src/embedded.js`。修改后运行 `npm run build` 和 `npm test`，构建并验证 DSH 加载的根目录 `client.js`。客户端使用浏览器模块表提供的 React。重新加载 DSH（或重启桌面应用）即可载入构建后的模块。

## 许可证

MIT
