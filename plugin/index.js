'use strict';

/**
 * GitHub Desktop Simplified Chinese Plugin (zh-CN)
 * Loaded synchronously before renderer.js via index.html.
 *
 * Features:
 * - Intercepts Electron IPC ('app-menu' & 'show-contextual-menu') for native menu translation
 * - Live MutationObserver DOM localization split into two independent scopes:
 *     1) Software Panels (panelEnabled): menus, toolbar, repo/branch/worktree lists, dialogs, preferences
 *     2) Repository Page (repoEnabled): #repository workspace (Changes, History, Commit, Diff, Stash, Conflicts)
 * - Instant, lossless hot-toggling without restart via Titlebar control widget or keyboard shortcuts:
 *     Ctrl+Alt+L : Toggle entire Chinese localization
 *     Ctrl+Alt+P : Toggle Repository Page localization (can be turned off at any time)
 *     Ctrl+Alt+M : Toggle Software Panel localization
 */

(function initGitHubDesktopZhCN() {
  if (window.__GHD_ZH_CN_LOADED__) return;
  window.__GHD_ZH_CN_LOADED__ = true;

  const PLUGIN_VERSION = '1.0.0';
  const STORAGE_KEY = 'github-desktop-zh-cn:settings:v1';

  const fs = require('fs');
  const path = require('path');

  function resolvePluginDir() {
    const candidates = [];
    // 1. When loaded via <script src="file:///E:/.../plugin/index.js">
    try {
      if (document.currentScript && document.currentScript.src) {
        const scriptPath = decodeURIComponent(new URL(document.currentScript.src).pathname).replace(/^\/([A-Za-z]:)/, '$1');
        candidates.push(path.dirname(scriptPath));
      }
    } catch (_) {}
    // 2. When loaded via Node require() directly on index.js
    if (typeof __dirname === 'string' && __dirname) {
      candidates.push(__dirname);
      candidates.push(path.join(__dirname, 'zh-cn-plugin'));
    }
    // 3. Fallback relative to index.html
    try {
      const htmlPath = decodeURIComponent(window.location.pathname).replace(/^\/([A-Za-z]:)/, '$1');
      candidates.push(path.join(path.dirname(htmlPath), 'zh-cn-plugin'));
    } catch (_) {}
    for (let i = 0; i < candidates.length; i++) {
      if (fs.existsSync(path.join(candidates[i], 'engine.js'))) {
        return candidates[i];
      }
    }
    return candidates[0] || path.join(__dirname, 'zh-cn-plugin');
  }

  const pluginDir = resolvePluginDir();

  function safeLoadJson(filePath) {
    try {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch (err) {
      console.warn('[github-desktop-zh-cn] Failed to load dictionary:', filePath, err);
      return {};
    }
  }

  const { TranslationEngine } = require(path.join(pluginDir, 'engine.js'));
  const { PATTERNS } = require(path.join(pluginDir, 'locales', 'patterns.js'));
  const panelDict = safeLoadJson(path.join(pluginDir, 'locales', 'panel.zh-CN.json'));
  const repoDict = safeLoadJson(path.join(pluginDir, 'locales', 'repo.zh-CN.json'));

  const engine = new TranslationEngine({
    panelDict,
    repoDict,
    patterns: PATTERNS,
  });

  // ---------------------------------------------------------
  // 1. Settings Persistence
  // ---------------------------------------------------------
  const DEFAULT_SETTINGS = {
    enabled: true,
    panelEnabled: true,
    repoEnabled: true,
  };

  function loadSettings() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return Object.assign({}, DEFAULT_SETTINGS);
      const parsed = JSON.parse(raw);
      return {
        enabled: parsed.enabled !== false,
        panelEnabled: parsed.panelEnabled !== false,
        repoEnabled: parsed.repoEnabled !== false,
      };
    } catch (_) {
      return Object.assign({}, DEFAULT_SETTINGS);
    }
  }

  let settings = loadSettings();

  function saveSettings() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch (_) {
      // Ignore storage errors
    }
  }

  // ---------------------------------------------------------
  // 2. Electron IPC Hooks (Application Menu & Context Menus)
  // ---------------------------------------------------------
  let lastRawAppMenu = null;
  const appMenuListeners = [];
  let lastContextScope = 'panel';

  function cloneAndTranslateAppMenu(menu) {
    if (!menu || !Array.isArray(menu.items)) return menu;
    return Object.assign({}, menu, {
      items: menu.items.map(item => {
        if (!item || typeof item !== 'object') return item;
        const next = Object.assign({}, item);
        if (typeof next.label === 'string' && next.label) {
          next.label = engine.translateMenuLabel(next.label, 'panel');
        }
        if (next.type === 'submenuItem' && next.menu) {
          next.menu = cloneAndTranslateAppMenu(next.menu);
        }
        return next;
      }),
    });
  }

  function cloneAndTranslateContextItems(items, scope) {
    if (!Array.isArray(items)) return items;
    return items.map(item => {
      if (!item || typeof item !== 'object') return item;
      const next = Object.assign({}, item);
      if (typeof next.label === 'string' && next.label) {
        next.label = engine.translateMenuLabel(next.label, scope);
      }
      if (Array.isArray(next.submenu)) {
        next.submenu = cloneAndTranslateContextItems(next.submenu, scope);
      }
      return next;
    });
  }

  function refreshAppMenu() {
    if (!lastRawAppMenu || !appMenuListeners.length) return;
    const active = settings.enabled && settings.panelEnabled;
    const payload = active ? cloneAndTranslateAppMenu(lastRawAppMenu) : lastRawAppMenu;
    for (let i = 0; i < appMenuListeners.length; i++) {
      try {
        appMenuListeners[i]({}, payload);
      } catch (err) {
        console.warn('[github-desktop-zh-cn] Failed to refresh app-menu:', err);
      }
    }
  }

  function patchIpcRenderer(ipc) {
    if (!ipc || ipc.__ghdZhPatched) return;

    const origOn = ipc.on.bind(ipc);
    const origAddListener = ipc.addListener ? ipc.addListener.bind(ipc) : origOn;
    const origInvoke = ipc.invoke ? ipc.invoke.bind(ipc) : null;

    function wrapOn(originalFn) {
      return function patchedOn(channel, listener) {
        if (channel === 'app-menu' && typeof listener === 'function') {
          appMenuListeners.push(listener);
          const wrapped = function (event, menu) {
            lastRawAppMenu = menu;
            const active = settings.enabled && settings.panelEnabled;
            const payload = active ? cloneAndTranslateAppMenu(menu) : menu;
            return listener.call(this, event, payload);
          };
          wrapped.__origListener = listener;
          return originalFn(channel, wrapped);
        }
        return originalFn(channel, listener);
      };
    }

    const patchedOn = wrapOn(origOn);
    const patchedAdd = wrapOn(origAddListener);
    const patchedInvoke = origInvoke
      ? function patchedInvoke(channel, ...args) {
          if (channel === 'show-contextual-menu' && Array.isArray(args[0])) {
            const scope = lastContextScope;
            const active = settings.enabled && (scope === 'repo' ? settings.repoEnabled : settings.panelEnabled);
            if (active) {
              const translatedItems = cloneAndTranslateContextItems(args[0], scope);
              return origInvoke(channel, translatedItems, ...args.slice(1));
            }
          }
          return origInvoke(channel, ...args);
        }
      : null;

    let directOk = false;
    try {
      ipc.on = patchedOn;
      ipc.addListener = patchedAdd;
      if (patchedInvoke) ipc.invoke = patchedInvoke;
      directOk = ipc.on === patchedOn && (!patchedInvoke || ipc.invoke === patchedInvoke);
      if (directOk) ipc.__ghdZhPatched = true;
    } catch (_) {
      directOk = false;
    }

    if (!directOk) {
      // Fallback: hook Module._load('electron') so renderer.js gets a wrapped ipcRenderer proxy
      try {
        const Module = require('module');
        const origLoad = Module._load;
        const ipcProxy = new Proxy(ipc, {
          get(target, prop, receiver) {
            if (prop === 'on') return patchedOn;
            if (prop === 'addListener') return patchedAdd;
            if (prop === 'invoke' && patchedInvoke) return patchedInvoke;
            const val = Reflect.get(target, prop, receiver);
            return typeof val === 'function' ? val.bind(target) : val;
          },
        });

        Module._load = function (request) {
          const loaded = origLoad.apply(this, arguments);
          if (request === 'electron' && loaded && loaded.ipcRenderer) {
            return new Proxy(loaded, {
              get(target, prop, receiver) {
                if (prop === 'ipcRenderer') return ipcProxy;
                return Reflect.get(target, prop, receiver);
              },
            });
          }
          return loaded;
        };
      } catch (fallbackErr) {
        console.warn('[github-desktop-zh-cn] IPC hook fallback failed:', fallbackErr);
      }
    }
  }

  try {
    const electron = require('electron');
    if (electron && electron.ipcRenderer) {
      patchIpcRenderer(electron.ipcRenderer);
    }
  } catch (err) {
    console.warn('[github-desktop-zh-cn] Electron IPC unavailable:', err);
  }

  // Track where right-clicks originate so context menus respect repoEnabled vs panelEnabled
  window.addEventListener(
    'contextmenu',
    event => {
      const target = event.target;
      if (target && target.nodeType === 1 && target.closest('#repository')) {
        lastContextScope = 'repo';
      } else {
        lastContextScope = 'panel';
      }
    },
    true
  );

  // ---------------------------------------------------------
  // 3. DOM Observer & Batched Live Translation
  // ---------------------------------------------------------
  let isApplying = false;
  let flushScheduled = false;
  const pendingNodes = new Set();

  function flushPending() {
    flushScheduled = false;
    if (!pendingNodes.size) return;
    const nodes = Array.from(pendingNodes);
    pendingNodes.clear();

    isApplying = true;
    try {
      for (let i = 0; i < nodes.length; i++) {
        const node = nodes[i];
        if (!node || !node.isConnected) continue;
        engine.applyToSubtree(node, settings);
      }
    } finally {
      isApplying = false;
    }
    syncWidgetPositionAndTheme();
  }

  function scheduleNode(node) {
    if (!node) return;
    if (node.nodeType === 1 && (node.id === 'ghd-zh-cn-root' || (node.closest && node.closest('#ghd-zh-cn-root')))) {
      return;
    }
    pendingNodes.add(node);
    if (!flushScheduled) {
      flushScheduled = true;
      window.requestAnimationFrame(flushPending);
    }
  }

  function applyAllDom() {
    if (!document.body) return;
    pendingNodes.clear();
    isApplying = true;
    try {
      engine.applyToSubtree(document.body, settings);
    } finally {
      isApplying = false;
    }
  }

  const observer = new MutationObserver(mutations => {
    if (isApplying) return;
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === 'characterData') {
        scheduleNode(m.target);
      } else if (m.type === 'attributes') {
        scheduleNode(m.target);
      } else if (m.type === 'childList') {
        for (let j = 0; j < m.addedNodes.length; j++) {
          scheduleNode(m.addedNodes[j]);
        }
      }
    }
  });

  // ---------------------------------------------------------
  // 4. Built-in Control Widget & Toast Feedback
  // ---------------------------------------------------------
  let rootEl = null;
  let pillEl = null;
  let pillTextEl = null;
  let popoverEl = null;
  let toastEl = null;
  let toastTimer = null;

  let chkMaster = null;
  let chkPanel = null;
  let chkRepo = null;
  let rowPanel = null;
  let rowRepo = null;
  let btnQuickRepo = null;

  function showToast(message) {
    if (!toastEl) return;
    toastEl.textContent = message;
    toastEl.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      if (toastEl) toastEl.classList.remove('visible');
    }, 1800);
  }

  function injectStyles() {
    if (document.getElementById('ghd-zh-cn-style')) return;
    const cssPath = path.join(pluginDir, 'styles.css');
    try {
      const cssText = fs.readFileSync(cssPath, 'utf8');
      const style = document.createElement('style');
      style.id = 'ghd-zh-cn-style';
      style.textContent = cssText;
      (document.head || document.documentElement).appendChild(style);
    } catch (err) {
      // Fallback to link element
      const link = document.createElement('link');
      link.id = 'ghd-zh-cn-style';
      link.rel = 'stylesheet';
      link.href = 'file:///' + cssPath.replace(/\\/g, '/');
      (document.head || document.documentElement).appendChild(link);
    }
  }

  function syncWidgetPositionAndTheme() {
    if (!rootEl) return;
    const titleBar = document.getElementById('desktop-app-title-bar');
    if (titleBar) {
      const hasWinControls = Boolean(titleBar.querySelector('.window-controls'));
      rootEl.classList.toggle('ghd-zh-fullscreen', !hasWinControls);
      rootEl.classList.toggle('ghd-zh-light-bar', titleBar.classList.contains('light-title-bar'));
    }
  }

  function syncWidgetState() {
    if (!pillEl) return;
    const panelOn = settings.enabled && settings.panelEnabled;
    const repoOn = settings.enabled && settings.repoEnabled;

    if (panelOn && repoOn) {
      pillEl.dataset.state = 'on';
      pillTextEl.textContent = '中';
      pillEl.title = '简体中文汉化已开启（点击切换面板/仓库页面汉化）';
    } else if (panelOn && !repoOn) {
      pillEl.dataset.state = 'partial';
      pillTextEl.textContent = '中·仅面板';
      pillEl.title = '仅软件面板汉化（仓库页面汉化已关闭，点击调整）';
    } else if (!panelOn && repoOn) {
      pillEl.dataset.state = 'partial';
      pillTextEl.textContent = '中·仅页面';
      pillEl.title = '仅仓库页面汉化（软件面板汉化已关闭，点击调整）';
    } else {
      pillEl.dataset.state = 'off';
      pillTextEl.textContent = 'EN';
      pillEl.title = '简体中文汉化已关闭（点击重新开启）';
    }

    if (chkMaster) chkMaster.checked = settings.enabled;
    if (chkPanel) {
      chkPanel.checked = settings.panelEnabled;
      chkPanel.disabled = !settings.enabled;
    }
    if (chkRepo) {
      chkRepo.checked = settings.repoEnabled;
      chkRepo.disabled = !settings.enabled;
    }
    if (rowPanel) rowPanel.classList.toggle('disabled', !settings.enabled);
    if (rowRepo) rowRepo.classList.toggle('disabled', !settings.enabled);

    if (btnQuickRepo) {
      if (repoOn) {
        btnQuickRepo.textContent = '关闭仓库页面汉化';
        btnQuickRepo.classList.remove('ghd-zh-btn-primary');
      } else {
        btnQuickRepo.textContent = '开启仓库页面汉化';
        btnQuickRepo.classList.add('ghd-zh-btn-primary');
      }
    }
  }

  function updateSettings(patch, toastMessage) {
    const prevPanelActive = settings.enabled && settings.panelEnabled;
    settings = Object.assign({}, settings, patch);
    saveSettings();

    const nextPanelActive = settings.enabled && settings.panelEnabled;
    if (prevPanelActive !== nextPanelActive) {
      refreshAppMenu();
    }

    applyAllDom();
    syncWidgetState();
    if (toastMessage) showToast(toastMessage);
  }

  function mountWidget() {
    if (document.getElementById('ghd-zh-cn-root') || !document.body) return;
    injectStyles();

    const stats = engine.getStats();

    rootEl = document.createElement('div');
    rootEl.id = 'ghd-zh-cn-root';
    rootEl.setAttribute('data-ghd-zh-ignore', 'true');

    rootEl.innerHTML = `
      <button type="button" class="ghd-zh-pill" data-state="on" aria-haspopup="true" aria-expanded="false">
        <span class="ghd-zh-dot"></span>
        <span class="ghd-zh-pill-text">中</span>
      </button>
      <div class="ghd-zh-popover" role="dialog" aria-label="简体中文汉化控制面板">
        <div class="ghd-zh-header">
          <span class="ghd-zh-title">GitHub Desktop 简体中文</span>
          <span class="ghd-zh-badge">v${PLUGIN_VERSION}</span>
        </div>
        <div class="ghd-zh-body">
          <div class="ghd-zh-row">
            <div class="ghd-zh-row-info">
              <div class="ghd-zh-row-label">
                <span>简体中文汉化（总开关）</span>
                <span class="ghd-zh-kbd">Ctrl+Alt+L</span>
              </div>
              <div class="ghd-zh-row-desc">随时切换全软件中/英文界面，无需重启</div>
            </div>
            <label class="ghd-zh-switch">
              <input type="checkbox" id="ghd-zh-chk-master" />
              <span class="ghd-zh-slider"></span>
            </label>
          </div>
          <div class="ghd-zh-row" id="ghd-zh-row-panel">
            <div class="ghd-zh-row-info">
              <div class="ghd-zh-row-label">
                <span>软件面板汉化</span>
                <span class="ghd-zh-kbd">Ctrl+Alt+M</span>
              </div>
              <div class="ghd-zh-row-desc">顶部菜单、工具栏、仓库/分支列表、弹窗与设置</div>
            </div>
            <label class="ghd-zh-switch">
              <input type="checkbox" id="ghd-zh-chk-panel" />
              <span class="ghd-zh-slider"></span>
            </label>
          </div>
          <div class="ghd-zh-row" id="ghd-zh-row-repo">
            <div class="ghd-zh-row-info">
              <div class="ghd-zh-row-label">
                <span>仓库页面汉化</span>
                <span class="ghd-zh-kbd">Ctrl+Alt+P</span>
              </div>
              <div class="ghd-zh-row-desc">更改、历史、提交区、差异界面与冲突解决（可独立关闭）</div>
            </div>
            <label class="ghd-zh-switch">
              <input type="checkbox" id="ghd-zh-chk-repo" />
              <span class="ghd-zh-slider"></span>
            </label>
          </div>
        </div>
        <div class="ghd-zh-actions">
          <button type="button" class="ghd-zh-btn" id="ghd-zh-btn-quick-repo">关闭仓库页面汉化</button>
          <button type="button" class="ghd-zh-btn" id="ghd-zh-btn-rescan">重新扫描</button>
        </div>
        <div class="ghd-zh-footer">
          <span>词库：面板 ${stats.panelEntries} 条 · 仓库 ${stats.repoEntries} 条</span>
          <span>不改写代码与提交原文</span>
        </div>
      </div>
      <div class="ghd-zh-toast" role="status" aria-live="polite"></div>
    `;

    document.body.appendChild(rootEl);

    pillEl = rootEl.querySelector('.ghd-zh-pill');
    pillTextEl = rootEl.querySelector('.ghd-zh-pill-text');
    popoverEl = rootEl.querySelector('.ghd-zh-popover');
    toastEl = rootEl.querySelector('.ghd-zh-toast');

    chkMaster = rootEl.querySelector('#ghd-zh-chk-master');
    chkPanel = rootEl.querySelector('#ghd-zh-chk-panel');
    chkRepo = rootEl.querySelector('#ghd-zh-chk-repo');
    rowPanel = rootEl.querySelector('#ghd-zh-row-panel');
    rowRepo = rootEl.querySelector('#ghd-zh-row-repo');
    btnQuickRepo = rootEl.querySelector('#ghd-zh-btn-quick-repo');
    const btnRescan = rootEl.querySelector('#ghd-zh-btn-rescan');

    function setPopoverOpen(open) {
      popoverEl.classList.toggle('open', open);
      pillEl.setAttribute('aria-expanded', open ? 'true' : 'false');
    }

    pillEl.addEventListener('click', e => {
      e.stopPropagation();
      setPopoverOpen(!popoverEl.classList.contains('open'));
    });

    popoverEl.addEventListener('click', e => {
      e.stopPropagation();
    });

    document.addEventListener('click', () => {
      if (popoverEl && popoverEl.classList.contains('open')) {
        setPopoverOpen(false);
      }
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && popoverEl && popoverEl.classList.contains('open')) {
        setPopoverOpen(false);
      }
    });

    chkMaster.addEventListener('change', () => {
      const on = chkMaster.checked;
      updateSettings({ enabled: on }, on ? '已开启简体中文汉化' : '已关闭简体中文汉化（恢复原版英文）');
    });

    chkPanel.addEventListener('change', () => {
      const on = chkPanel.checked;
      updateSettings({ panelEnabled: on }, on ? '已开启软件面板汉化' : '已关闭软件面板汉化');
    });

    chkRepo.addEventListener('change', () => {
      const on = chkRepo.checked;
      updateSettings({ repoEnabled: on }, on ? '已开启仓库页面汉化' : '已关闭仓库页面汉化（恢复原版英文）');
    });

    btnQuickRepo.addEventListener('click', () => {
      if (!settings.enabled) {
        updateSettings({ enabled: true, repoEnabled: true }, '已开启简体中文与仓库页面汉化');
      } else {
        const next = !settings.repoEnabled;
        updateSettings(
          { repoEnabled: next },
          next ? '已开启仓库页面汉化' : '已关闭仓库页面汉化（恢复原版英文）'
        );
      }
    });

    btnRescan.addEventListener('click', () => {
      refreshAppMenu();
      applyAllDom();
      showToast('已重新扫描并同步界面翻译');
    });

    syncWidgetPositionAndTheme();
    syncWidgetState();
  }

  // Global keyboard shortcuts
  window.addEventListener(
    'keydown',
    e => {
      if (!e.ctrlKey || !e.altKey || e.shiftKey || e.metaKey) return;
      const key = (e.key || '').toLowerCase();
      if (key === 'l') {
        e.preventDefault();
        const next = !settings.enabled;
        updateSettings({ enabled: next }, next ? '已开启简体中文汉化' : '已关闭简体中文汉化（恢复原版英文）');
      } else if (key === 'p') {
        e.preventDefault();
        if (!settings.enabled) {
          updateSettings({ enabled: true, repoEnabled: true }, '已开启仓库页面汉化');
        } else {
          const next = !settings.repoEnabled;
          updateSettings({ repoEnabled: next }, next ? '已开启仓库页面汉化' : '已关闭仓库页面汉化');
        }
      } else if (key === 'm') {
        e.preventDefault();
        if (!settings.enabled) {
          updateSettings({ enabled: true, panelEnabled: true }, '已开启软件面板汉化');
        } else {
          const next = !settings.panelEnabled;
          updateSettings({ panelEnabled: next }, next ? '已开启软件面板汉化' : '已关闭软件面板汉化');
        }
      }
    },
    true
  );

  // ---------------------------------------------------------
  // 5. Boot Sequence
  // ---------------------------------------------------------
  function start() {
    mountWidget();
    applyAllDom();
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ['placeholder', 'title', 'aria-label', 'alt'],
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start, { once: true });
  } else {
    start();
  }

  // Public runtime API (for DevTools, scripts, or extensions)
  window.__GHD_ZH_CN__ = {
    version: PLUGIN_VERSION,
    getSettings: () => Object.assign({}, settings),
    setSettings: patch => updateSettings(patch),
    toggle: () => updateSettings({ enabled: !settings.enabled }),
    togglePanel: () => updateSettings({ panelEnabled: !settings.panelEnabled }),
    toggleRepo: () => updateSettings({ repoEnabled: !settings.repoEnabled }),
    rescan: () => {
      refreshAppMenu();
      applyAllDom();
    },
    getStats: () => engine.getStats(),
    translateText: (text, scope = 'panel') => engine.translateText(text, scope),
    translateMenuLabel: (text, scope = 'panel') => engine.translateMenuLabel(text, scope),
  };
})();
