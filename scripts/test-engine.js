'use strict';

/**
 * Comprehensive verification test for github-desktop-zh-cn engine, dictionaries,
 * user-data protection, React-update handling, and lossless panel/repo toggling.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const pluginDir = path.join(__dirname, '..', 'plugin');
const { TranslationEngine } = require(path.join(pluginDir, 'engine.js'));
const { PATTERNS } = require(path.join(pluginDir, 'locales', 'patterns.js'));
const panelDict = JSON.parse(fs.readFileSync(path.join(pluginDir, 'locales', 'panel.zh-CN.json'), 'utf8'));
const repoDict = JSON.parse(fs.readFileSync(path.join(pluginDir, 'locales', 'repo.zh-CN.json'), 'utf8'));

const engine = new TranslationEngine({ panelDict, repoDict, patterns: PATTERNS });

// 1. Unit tests for translation & menus
console.log('1. Testing panel & menu translations...');
assert.strictEqual(engine.translateMenuLabel('&File', 'panel'), '文件(&F)');
assert.strictEqual(engine.translateMenuLabel('Clo&ne repository…', 'panel'), '克隆仓库(&N)…');
assert.strictEqual(engine.translateMenuLabel('&Options…', 'panel'), '选项(&O)…');
assert.strictEqual(engine.translateMenuLabel('Show in E&xplorer', 'panel'), '在资源管理器中显示(&X)');
assert.strictEqual(engine.translateMenuLabel('Open &in Visual Studio Code', 'panel'), '在 Visual Studio Code 中打开(&I)');
assert.strictEqual(engine.translateText('Current repository', 'panel'), '当前仓库');
assert.strictEqual(engine.translateText('Current branch', 'panel'), '当前分支');
assert.strictEqual(engine.translateText('Fetch origin', 'panel'), '获取 origin');
assert.strictEqual(engine.translateText('Pull upstream', 'panel'), '拉取 upstream');
assert.strictEqual(engine.translateText('Push origin', 'panel'), '推送到 origin');
assert.strictEqual(engine.translateText('Last fetched 5 minutes ago', 'panel'), '上次获取：5 分钟前');
assert.strictEqual(engine.translateText('Last fetched just now', 'panel'), '上次获取：刚刚');
assert.strictEqual(engine.translateText('Last fetched yesterday', 'panel'), '上次获取：昨天');
assert.strictEqual(engine.translateText('Loading repositories from github.com…', 'panel'), '正在从 github.com 加载仓库…');
assert.strictEqual(engine.translateText('Version 3.6.7', 'panel'), '版本 3.6.7');
assert.strictEqual(engine.translateText('Re-run failed checks', 'panel'), '重新运行失败的检查');
assert.strictEqual(engine.translateText('3 pull requests found', 'panel'), '找到 3 个拉取请求');

console.log('2. Testing repository page translations...');
assert.strictEqual(engine.translateText('Changes', 'repo'), '更改');
assert.strictEqual(engine.translateText('History', 'repo'), '历史');
assert.strictEqual(engine.translateText('Summary (required)', 'repo'), '摘要（必填）');
assert.strictEqual(engine.translateText('Description', 'repo'), '描述');
assert.strictEqual(engine.translateText('3 changed files', 'repo'), '3 个更改的文件');
assert.strictEqual(engine.translateText('1 changed file', 'repo'), '1 个更改的文件');
assert.strictEqual(engine.translateText('Commit to main', 'repo'), '提交到 main');
assert.strictEqual(engine.translateText('Discard 4 selected changes…', 'repo'), '丢弃选中的 4 项更改…');
assert.strictEqual(engine.translateText('Discard 2 lines…', 'repo'), '丢弃 2 行更改…');
assert.strictEqual(engine.translateText('Stashed Changes', 'repo'), '已贮藏的更改');
assert.strictEqual(engine.translateText('No local changes', 'repo'), '没有本地更改');
assert.strictEqual(engine.translateText('Only whitespace changes found', 'repo'), '仅发现空白字符更改');
assert.strictEqual(engine.translateText('This commit has 2 tags to push', 'repo'), '此提交有 2 个标签待推送');
// Whitespace preservation
assert.strictEqual(engine.translateText('  Changes  ', 'repo'), '  更改  ');

// 3. Minimal DOM test harness to test TreeWalker, user-data protection, and lossless hot-toggle
console.log('3. Testing DOM scoping, user-data protection, React mutations & lossless toggle...');

class MockNode {
  constructor(nodeType) {
    this.nodeType = nodeType;
    this.parentElement = null;
    this.childNodes = [];
  }
  get isConnected() {
    let p = this;
    while (p.parentElement) p = p.parentElement;
    return p.tagName === 'BODY';
  }
}

class MockText extends MockNode {
  constructor(value) {
    super(3);
    this.nodeValue = value;
  }
}

class MockElement extends MockNode {
  constructor(tag, attrs = {}) {
    super(1);
    this.tagName = tag.toUpperCase();
    this._attrs = new Map();
    this.id = attrs.id || '';
    this.type = attrs.type || '';
    this.classList = {
      _set: new Set((attrs.class || '').split(/\s+/).filter(Boolean)),
      contains(c) { return this._set.has(c); },
    };
    for (const [k, v] of Object.entries(attrs)) {
      if (k !== 'class' && k !== 'id') this._attrs.set(k, v);
    }
  }
  append(...children) {
    for (const c of children) {
      const node = typeof c === 'string' ? new MockText(c) : c;
      node.parentElement = this;
      this.childNodes.push(node);
    }
    return this;
  }
  hasAttribute(k) { return this._attrs.has(k); }
  getAttribute(k) { return this._attrs.has(k) ? this._attrs.get(k) : null; }
  setAttribute(k, v) { this._attrs.set(k, String(v)); }
  matches(selector) {
    return selector.split(',').some(raw => {
      const parts = raw.trim().split(/\s+/);
      return this._matchChain(parts, parts.length - 1);
    });
  }
  _matchSingle(sel) {
    if (!sel) return false;
    // Handle :not(...)
    let base = sel;
    const notMatches = [];
    base = base.replace(/:not\(([^)]+)\)/g, (_, inner) => {
      notMatches.push(inner);
      return '';
    });
    for (const n of notMatches) {
      if (this._matchSingle(n)) return false;
    }
    // Check attr selector [k="v"]
    const attrRe = /\[([^=\]]+)="([^"]*)"\]/g;
    let m;
    while ((m = attrRe.exec(base)) !== null) {
      if (this.getAttribute(m[1]) !== m[2]) return false;
    }
    base = base.replace(attrRe, '');
    // Check #id
    const idMatch = base.match(/#([A-Za-z0-9_-]+)/);
    if (idMatch && this.id !== idMatch[1]) return false;
    base = base.replace(/#[A-Za-z0-9_-]+/, '');
    // Check .class
    const classes = base.match(/\.([A-Za-z0-9_-]+)/g) || [];
    for (const c of classes) {
      if (!this.classList.contains(c.slice(1))) return false;
    }
    base = base.replace(/\.[A-Za-z0-9_-]+/g, '');
    // Tag
    if (base && this.tagName !== base.toUpperCase()) return false;
    return true;
  }
  _matchChain(parts, idx) {
    if (!this._matchSingle(parts[idx])) return false;
    if (idx === 0) return true;
    let p = this.parentElement;
    while (p) {
      if (p._matchChain(parts, idx - 1)) return true;
      p = p.parentElement;
    }
    return false;
  }
  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentElement;
    }
    return null;
  }
}

global.NodeFilter = {
  SHOW_ELEMENT: 1,
  SHOW_TEXT: 4,
  FILTER_ACCEPT: 1,
  FILTER_REJECT: 2,
};

global.document = {
  createTreeWalker(root, _mask, filter) {
    const flat = [];
    function walk(n) {
      for (const c of n.childNodes) {
        const res = filter.acceptNode(c);
        if (res === NodeFilter.FILTER_REJECT) continue;
        if (res === NodeFilter.FILTER_ACCEPT) flat.push(c);
        if (c.nodeType === 1) walk(c);
      }
    }
    walk(root);
    let idx = -1;
    return {
      nextNode() {
        idx++;
        return idx < flat.length ? flat[idx] : null;
      },
    };
  },
};

// Build mock GitHub Desktop DOM
const body = new MockElement('body');

// Toolbar (panel)
const toolbar = new MockElement('div', { id: 'desktop-app-toolbar', class: 'toolbar' });
const repoBtn = new MockElement('div', { class: 'toolbar-button' });
const repoDescText = new MockText('Current repository');
const repoNameText = new MockText('Changes'); // Trick: user named their repo "Changes"!
repoBtn.append(
  new MockElement('div', { class: 'description' }).append(repoDescText),
  new MockElement('div', { class: 'title' }).append(repoNameText)
);

const branchBtn = new MockElement('div', { class: 'toolbar-button branch-button' });
const branchDescText = new MockText('Current branch');
const branchNameText = new MockText('History'); // Trick: user named their branch "History"!
branchBtn.append(
  new MockElement('div', { class: 'description' }).append(branchDescText),
  new MockElement('div', { class: 'title' }).append(branchNameText)
);

const pushBtn = new MockElement('div', { class: 'toolbar-button push-pull-button' });
const pushTitleText = new MockText('Fetch origin');
const pushDescText = new MockText('Last fetched 2 minutes ago');
pushBtn.append(
  new MockElement('div', { class: 'title' }).append(pushTitleText),
  new MockElement('div', { class: 'description' }).append(pushDescText)
);

toolbar.append(repoBtn, branchBtn, pushBtn);

// Repository page (#repository)
const repoView = new MockElement('div', { id: 'repository' });
const changesTabText = new MockText('Changes');
const historyTabText = new MockText('History');
const changedFilesHeader = new MockText('3 changed files');
const summaryInput = new MockElement('input', { placeholder: 'Summary (required)', title: 'Summary' });
const commitBtnText = new MockText('Commit to main');
const filePathText = new MockText('History.ts');
const diffCodeText = new MockText('Cancel');
const commitMsgText = new MockText('Update Options');

repoView.append(
  new MockElement('span', { id: 'changes-tab' }).append(changesTabText),
  new MockElement('div', { id: 'history-tab' }).append(historyTabText),
  new MockElement('div', { class: 'header' }).append(changedFilesHeader),
  summaryInput,
  new MockElement('button').append(commitBtnText),
  new MockElement('span', { class: 'path-label-component' }).append(filePathText),
  new MockElement('div', { class: 'side-by-side-diff' }).append(
    new MockElement('div', { class: 'content-wrapper' }).append(diffCodeText)
  ),
  new MockElement('div', { class: 'commit' }).append(
    new MockElement('div', { class: 'summary' }).append(commitMsgText)
  )
);

body.append(toolbar, repoView);

// Test A: Both panel & repo enabled
engine.applyToSubtree(body, { enabled: true, panelEnabled: true, repoEnabled: true });
assert.strictEqual(repoDescText.nodeValue, '当前仓库');
assert.strictEqual(repoNameText.nodeValue, 'Changes', 'User repo name MUST NOT be translated!');
assert.strictEqual(branchDescText.nodeValue, '当前分支');
assert.strictEqual(branchNameText.nodeValue, 'History', 'User branch name MUST NOT be translated!');
assert.strictEqual(pushTitleText.nodeValue, '获取 origin');
assert.strictEqual(pushDescText.nodeValue, '上次获取：2 分钟前');
assert.strictEqual(changesTabText.nodeValue, '更改');
assert.strictEqual(historyTabText.nodeValue, '历史');
assert.strictEqual(changedFilesHeader.nodeValue, '3 个更改的文件');
assert.strictEqual(summaryInput.getAttribute('placeholder'), '摘要（必填）');
assert.strictEqual(commitBtnText.nodeValue, '提交到 main');
assert.strictEqual(filePathText.nodeValue, 'History.ts', 'File path MUST NOT be translated!');
assert.strictEqual(diffCodeText.nodeValue, 'Cancel', 'Diff source code MUST NOT be translated!');
assert.strictEqual(commitMsgText.nodeValue, 'Update Options', 'Commit message MUST NOT be translated!');

// Test B: Turn OFF Repository Page localization ONLY (panel stays zh-CN)
engine.applyToSubtree(body, { enabled: true, panelEnabled: true, repoEnabled: false });
assert.strictEqual(repoDescText.nodeValue, '当前仓库', 'Panel should stay Chinese');
assert.strictEqual(pushTitleText.nodeValue, '获取 origin', 'Panel should stay Chinese');
assert.strictEqual(changesTabText.nodeValue, 'Changes', 'Repo tab should restore exact English');
assert.strictEqual(historyTabText.nodeValue, 'History', 'Repo tab should restore exact English');
assert.strictEqual(changedFilesHeader.nodeValue, '3 changed files', 'Repo header should restore exact English');
assert.strictEqual(summaryInput.getAttribute('placeholder'), 'Summary (required)', 'Repo placeholder should restore exact English');
assert.strictEqual(commitBtnText.nodeValue, 'Commit to main', 'Repo button should restore exact English');

// Test C: Turn OFF Master switch completely
engine.applyToSubtree(body, { enabled: false, panelEnabled: true, repoEnabled: true });
assert.strictEqual(repoDescText.nodeValue, 'Current repository');
assert.strictEqual(branchDescText.nodeValue, 'Current branch');
assert.strictEqual(pushTitleText.nodeValue, 'Fetch origin');
assert.strictEqual(pushDescText.nodeValue, 'Last fetched 2 minutes ago');
assert.strictEqual(changesTabText.nodeValue, 'Changes');

// Test D: Re-enable both, then simulate React dynamically updating text
engine.applyToSubtree(body, { enabled: true, panelEnabled: true, repoEnabled: true });
assert.strictEqual(pushTitleText.nodeValue, '获取 origin');
// React overwrites nodeValue with new English state
pushTitleText.nodeValue = 'Push origin';
changedFilesHeader.nodeValue = '7 changed files';
engine.applyToSubtree(body, { enabled: true, panelEnabled: true, repoEnabled: true });
assert.strictEqual(pushTitleText.nodeValue, '推送到 origin');
assert.strictEqual(changedFilesHeader.nodeValue, '7 个更改的文件');
// Now turn off — should restore NEW English originals, not stale ones!
engine.applyToSubtree(body, { enabled: false, panelEnabled: true, repoEnabled: true });
assert.strictEqual(pushTitleText.nodeValue, 'Push origin');
assert.strictEqual(changedFilesHeader.nodeValue, '7 changed files');

console.log('ALL TESTS PASSED! Stats:', engine.getStats());
