# GitHub Desktop 简体中文汉化插件 (`github-desktop-zh-cn-richaoche-sketch-v1.0.0`)

- **适用软件**：GitHub Desktop (Windows, 已完整适配 `app-3.6.7`)
- **用途**：简体中文汉化（优先软件面板适配，完整覆盖仓库页面，页面汉化可随时关闭）
- **作者**：`richaoche-sketch`
- **版本**：`v1.0.0`

面向 **GitHub Desktop (Windows)** 的非侵入式简体中文汉化插件，基于官方 `app-3.6.7` 界面词条完整提取与分级翻译，**不修改 `main.js` / `renderer.js` 核心打包文件**，默认直连本地插件目录且备份存于当前盘（**不占用 C 盘空间**），支持随时无损开关、一键还原原版。

## 核心特性

1. **分级分域汉化（面板优先，仓库页面独立可控）**
   - **软件面板汉化（`panel` 域，1,544 条精确词条 + 203 条模板 + 动态规则）**
     - 顶部应用菜单栏（`文件(&F)`、`编辑(&E)`、`视图(&V)`、`仓库(&R)`、`分支(&B)`、`帮助(&H)`，完整保留 Windows Alt 访问键）
     - 主工具栏（当前仓库、当前分支、工作树、获取/拉取/推送/发布按钮及相对时间）
     - 仓库列表、分支/拉取请求/工作树下拉面板
     - 全部弹窗与设置界面（选项、账户、集成、Git、外观、通知、提示、高级、辅助功能、Copilot、克隆/新建/添加/发布仓库、创建/重命名/删除分支、仓库设置、登录、欢迎向导、通知横幅与右键菜单）
   - **仓库页面汉化（`repo` 域，724 条精确词条 + 60 条模板 + 动态规则）**
     - `#repository` 仓库主视图内的「更改 / 历史」标签页、更改文件列表与筛选器、提交摘要/描述/共同作者/Copilot 提交信息区、撤销与修改提交、已贮藏的更改、差异查看器控制栏与空/二进制/图片/空白差异提示、合并与变基冲突解决、CI 检查运行与引导教程等。
2. **随时热切换，无需重启，无损还原英文**
   - 窗口右上角标题栏内置原生风格「**中**」控制按钮（自适应浅色/深色主题），点击即可随时独立开关：
     - **简体中文汉化（总开关）**
     - **软件面板汉化**
     - **仓库页面汉化**（可随时一键关闭，关闭后仓库页面与仓库内右键菜单立即恢复原始英文，不影响软件面板汉化）
   - 快捷键支持：
     - `Ctrl + Alt + L`：切换全软件简体中文汉化总开关
     - `Ctrl + Alt + P`：随时关闭 / 开启「仓库页面汉化」
     - `Ctrl + Alt + M`：随时关闭 / 开启「软件面板汉化」
   - 开关偏好自动保存在本地 `localStorage` 中，下次启动保持原设置。
3. **严格保护用户数据，不误译代码与仓库内容**
   - 自动跳过差异代码正文（`.side-by-side-diff` / CodeMirror）、`<code>` / `<pre>`、文件路径、仓库名、分支名、工作树名、提交说明正文、提交者姓名、SHA、标签及所有输入框内容。
   - 采用 `WeakMap` 记录原始英文节点值，仅原地更新 `Text.nodeValue` 与界面属性，不破坏 React 虚拟 DOM 结构。

## 目录结构

```text
github-desktop-zh-cn/
├── plugin/                        # 插件本体（默认由 GitHub Desktop 直连加载，不复制到 C 盘）
│   ├── index.js                   # 运行时引导、IPC 菜单拦截、DOM 观察器与快捷控制面板
│   ├── engine.js                  # 双域词典引擎、动态模板编译、无损还原与用户数据保护
│   ├── styles.css                 # 标题栏快捷开关与弹出控制卡片样式
│   └── locales/
│       ├── panel.zh-CN.json       # 软件面板词库（1,544 条）
│       ├── repo.zh-CN.json        # 仓库页面词库（724 条）
│       └── patterns.js            # 相对时间、动态计数与远程/分支名匹配规则
├── scripts/
│   ├── install.ps1 / install.cmd  # 一键安装（直连模式，备份存放于当前盘 backups/，C 盘零副本）
│   ├── uninstall.ps1 / uninstall.cmd # 一键无损卸载并还原原版 index.html
│   ├── status.ps1                 # 检查当前安装状态
│   ├── build-dictionaries.js      # 词库校验与格式化工具
│   └── test-engine.js             # 翻译引擎、双域切换与数据保护单元测试
├── backups/                       # 本地自动生成的 index.html 备份（已加入 .gitignore）
├── package.json
├── LICENSE
└── README.md
```

## 安装与使用

### 一键安装

双击运行 `scripts\install.cmd`，或在 PowerShell 中执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\install.ps1
```

可选参数：
- `-InstallRoot "C:\Users\你的用户名\AppData\Local\GitHubDesktop"`：自定义 GitHub Desktop 安装目录（默认自动定位 `%LOCALAPPDATA%\GitHubDesktop`）
- `-AppVersion "app-3.6.7"`：指定具体版本目录（默认自动选择最新版本）
- `-BackupDir "D:\path\to\backups"`：自定义原始 `index.html` 备份路径（默认保存在插件仓库内的 `backups\`，不在 C 盘产生备份）
- `-CopyToApp`：可选复制模式（默认采用**直连模式**，通过 `file:///` 直接加载当前盘插件目录，不在 C 盘复制任何插件文件）
- `-Restart`：安装完成后自动重启正在运行的 GitHub Desktop

> **生效方式**：若安装时 GitHub Desktop 正在运行，完全退出后重新启动，或在软件窗口中按 `Ctrl + R` 刷新界面即可生效。
> **软件更新后**：GitHub Desktop 自动升级到新版本（如 `app-4.0.1`）后，再次运行一次 `install.cmd` 即可自动适配新版本目录。

### 一键卸载（无损还原）

双击运行 `scripts\uninstall.cmd`，或执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\uninstall.ps1
```

卸载程序会从当前插件目录 `backups\` 下的原版备份无损还原 `index.html`，并自动清理任何旧版残留。

### 检查状态与开发校验

```powershell
# 查看安装状态
powershell -ExecutionPolicy Bypass -File .\scripts\status.ps1

# 校验词库 JSON 与占位符一致性
node .\scripts\build-dictionaries.js --check

# 运行翻译引擎与无损热切换单元测试
node .\scripts\test-engine.js
```

## 运行时调试接口

在 GitHub Desktop 中打开开发者工具（`Ctrl+Shift+I`），可通过全局对象 `window.__GHD_ZH_CN__` 进行控制或调试：

```js
__GHD_ZH_CN__.getSettings()       // 查看当前开关状态
__GHD_ZH_CN__.toggleRepo()        // 切换仓库页面汉化
__GHD_ZH_CN__.togglePanel()       // 切换软件面板汉化
__GHD_ZH_CN__.toggle()            // 切换总开关
__GHD_ZH_CN__.getStats()          // 查看已加载词条与模板统计
```

## 开源协议

[MIT License](LICENSE)
