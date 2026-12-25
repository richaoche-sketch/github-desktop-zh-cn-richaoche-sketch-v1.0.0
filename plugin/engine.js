'use strict';

/**
 * GitHub Desktop Simplified Chinese Translation Engine
 *
 * Design principles:
 * 1. Dual-domain architecture:
 *    - 'panel': Application chrome, menus, toolbar, repo/branch/worktree lists,
 *      dialogs, settings/preferences, notifications, banners, context menus.
 *    - 'repo': Repository workspace (#repository): Changes, History, Commit form,
 *      Diff viewer UI, Stash viewer, Conflicts, Checks, Tutorial.
 * 2. Lossless & live-reversible:
 *    - Stores original English values in WeakMaps for every Text node and attribute.
 *    - Turning off 'repo' or master localization immediately restores exact English.
 * 3. React-safe & user-data-safe:
 *    - Mutates Text.nodeValue and attributes in-place (never splits/replaces nodes).
 *    - Strictly protects user code, diff content, file paths, repository names,
 *      branch names, worktree names, commit messages, authors, SHAs, and tags.
 */

const TRANSLATABLE_ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];

// Tags whose text descendants should never be translated
const IGNORED_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'TEMPLATE',
  'SVG',
  'CANVAS',
  'IFRAME',
  'PRE',
  'CODE',
  'KBD',
  'SAMP',
  'VAR',
  'TEXTAREA',
  'INPUT',
]);

// Subtrees skipped completely during tree walk (neither text nor attributes)
const SKIP_SUBTREE_SELECTOR = [
  '#ghd-zh-cn-root',
  '[data-ghd-zh-ignore="true"]',
  '.side-by-side-diff .content-wrapper',
  '.side-by-side-diff .content',
  '.CodeMirror',
  '.cm-editor',
  '.cm-content',
].join(',');

// Elements whose text content represents user-owned data (never translate text)
const USER_DATA_TEXT_SELECTOR = [
  '#ghd-zh-cn-root',
  '[data-ghd-zh-ignore="true"]',
  '.side-by-side-diff .content-wrapper',
  '.side-by-side-diff .content',
  '.CodeMirror',
  '.cm-editor',
  '.cm-content',
  '.path-label-component',
  '.path-text',
  '.file-path',
  '.filename',
  '.dirname',
  '.repository-list-item .name',
  '.branches-list-item .name',
  '.worktree-list-item .name',
  '.worktree-list .name',
  '.pull-request-item .title',
  '.commit .summary',
  '.commit .description',
  '.commit .byline .author',
  '.tag-name',
  '.ecs-title:not(.empty-summary)',
  '.ecs-description-text',
  '.ecs-meta-item.authors .author',
  '.ecs-meta-item.commit-ref .ref',
  '.ecs-meta-item.tags',
  '[contenteditable="true"]',
].join(',');

// Elements whose title/aria-label attributes typically hold raw file paths or commit messages
const USER_DATA_ATTR_SELECTOR = [
  '.path-label-component',
  '.path-text',
  '.repository-list-item .name',
  '.branches-list-item .name',
  '.worktree-list-item .name',
  '.pull-request-item .title',
  '.commit .summary',
  '.ecs-title:not(.empty-summary)',
  '.ecs-description-text',
  '.ecs-meta-item.commit-ref',
].join(',');

// Known UI placeholder texts allowed inside repo/branch/worktree toolbar .title
const ALLOWED_TOOLBAR_TITLES = new Set([
  'No repository',
  'Choose a repository',
  'Select a repository',
  'Unknown branch',
  'Detached HEAD',
  'No branch',
  'Unborn branch',
  'Select a branch',
  'No worktree',
  'Current repository',
  'Current Repository',
  'Current branch',
  'Current Branch',
]);

// Words too short/generic to compile as standalone template static text
const GENERIC_STATIC_WORDS = new Set([
  'a', 'an', 'the', 'or', 'and', 'of', 'in', 'on', 'to', 'for', 'by', 'at', 'is', 'as', 'at', 'be',
]);

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeSpaces(str) {
  return str.replace(/\s+/g, ' ').trim();
}

function stripAccessKey(label) {
  let key = null;
  let out = '';
  for (let i = 0; i < label.length; i++) {
    if (label[i] === '&') {
      if (label[i + 1] === '&') {
        out += '&';
        i++;
      } else if (label[i + 1] !== undefined) {
        if (key === null) key = label[i + 1];
        out += label[i + 1];
        i++;
      }
    } else {
      out += label[i];
    }
  }
  return { plain: out, key };
}

function attachAccessKey(zhText, key) {
  if (!key || !/^[A-Za-z0-9]$/.test(key)) return zhText;
  if (/\(&[A-Za-z0-9]\)/.test(zhText)) return zhText;
  const upper = key.toUpperCase();
  if (zhText.endsWith('…')) {
    return `${zhText.slice(0, -1)}(&${upper})…`;
  }
  if (zhText.endsWith('...')) {
    return `${zhText.slice(0, -3)}(&${upper})...`;
  }
  return `${zhText}(&${upper})`;
}

function compileDictionary(dict) {
  const exact = new Map();
  const normExact = new Map();
  const ciExact = new Map();
  const templates = [];

  for (const [rawKey, rawVal] of Object.entries(dict || {})) {
    if (typeof rawKey !== 'string' || typeof rawVal !== 'string') continue;
    const key = rawKey;
    const val = rawVal;
    if (!key || key === val) continue;

    if (/\{\d+\}/.test(key)) {
      // Check static portion has enough English signal to avoid false positives
      const staticText = key.replace(/\{\d+\}/g, ' ').replace(/\s+/g, ' ').trim();
      const letters = staticText.replace(/[^A-Za-z]/g, '');
      if (letters.length < 3) continue;
      const words = staticText.toLowerCase().match(/[a-z]+/g) || [];
      if (words.length === 1 && GENERIC_STATIC_WORDS.has(words[0])) continue;

      const order = [];
      let patternStr = '^';
      let lastIdx = 0;
      const rePlaceholder = /\{(\d+)\}/g;
      let match;
      while ((match = rePlaceholder.exec(key)) !== null) {
        if (match.index > lastIdx) {
          patternStr += escapeRegex(key.slice(lastIdx, match.index));
        }
        order.push(Number(match[1]));
        const isAtEnd = match.index + match[0].length === key.length;
        patternStr += isAtEnd ? '(.+)' : '(.+?)';
        lastIdx = match.index + match[0].length;
      }
      if (lastIdx < key.length) {
        patternStr += escapeRegex(key.slice(lastIdx));
      }
      patternStr += '$';

      try {
        templates.push({
          regex: new RegExp(patternStr),
          order,
          template: val,
          weight: staticText.length,
        });
      } catch (_) {
        // Ignore malformed pattern
      }
    } else {
      exact.set(key, val);
      const norm = normalizeSpaces(key);
      if (norm && !normExact.has(norm)) {
        normExact.set(norm, val);
      }
      // Case-insensitive index only for multi-word or >= 4-letter UI strings
      if (norm.length >= 4 && (norm.includes(' ') || /^[A-Za-z][A-Za-z\s'-]+[.:!?…]?$/.test(norm))) {
        const lower = norm.toLowerCase();
        if (!ciExact.has(lower)) {
          ciExact.set(lower, val);
        }
      }
    }
  }

  // Match longer/more-specific templates before generic ones
  templates.sort((a, b) => b.weight - a.weight);

  return { exact, normExact, ciExact, templates };
}

class TranslationEngine {
  constructor({ panelDict, repoDict, patterns }) {
    this.panelCount = Object.keys(panelDict || {}).length;
    this.repoCount = Object.keys(repoDict || {}).length;

    this.panel = compileDictionary(panelDict);
    this.repo = compileDictionary(repoDict);

    const allPatterns = Array.isArray(patterns) ? patterns : [];
    this.panelPatterns = allPatterns.filter(p => p.scope === 'panel' || p.scope === 'both');
    this.repoPatterns = allPatterns.filter(p => p.scope === 'repo' || p.scope === 'both');
    this.allPatterns = allPatterns;

    this.textStore = new WeakMap();
    this.attrStore = new WeakMap();
    this.cache = {
      panel: new Map(),
      repo: new Map(),
    };
  }

  _lookupExact(bundle, text, norm) {
    if (bundle.exact.has(text)) return bundle.exact.get(text);
    if (bundle.normExact.has(norm)) return bundle.normExact.get(norm);
    return null;
  }

  _lookupPatterns(list, text) {
    for (let i = 0; i < list.length; i++) {
      const rule = list[i];
      if (rule.regex.test(text)) {
        return text.replace(rule.regex, rule.replace);
      }
    }
    return null;
  }

  _lookupTemplates(templates, text) {
    for (let i = 0; i < templates.length; i++) {
      const t = templates[i];
      const m = t.regex.exec(text);
      if (m) {
        const values = {};
        for (let j = 0; j < t.order.length; j++) {
          values[t.order[j]] = m[j + 1];
        }
        return t.template.replace(/\{(\d+)\}/g, (_, idx) =>
          values[Number(idx)] !== undefined ? values[Number(idx)] : `{${idx}}`
        );
      }
    }
    return null;
  }

  _lookupCI(bundle, norm) {
    if (norm.length < 4) return null;
    const lower = norm.toLowerCase();
    return bundle.ciExact.has(lower) ? bundle.ciExact.get(lower) : null;
  }

  translateCore(core, scope) {
    if (!core || !/[A-Za-z]/.test(core)) return core;
    // Skip very long blobs (e.g., pasted logs/diffs) for performance
    if (core.length > 600) return core;

    const bucket = scope === 'repo' ? this.cache.repo : this.cache.panel;
    if (bucket.has(core)) return bucket.get(core);

    const norm = normalizeSpaces(core);
    let result = null;

    if (scope === 'repo') {
      result =
        this._lookupExact(this.repo, core, norm) ||
        this._lookupPatterns(this.repoPatterns, norm) ||
        this._lookupTemplates(this.repo.templates, norm) ||
        this._lookupExact(this.panel, core, norm) ||
        this._lookupPatterns(this.panelPatterns, norm) ||
        this._lookupTemplates(this.panel.templates, norm) ||
        this._lookupCI(this.repo, norm) ||
        this._lookupCI(this.panel, norm);
    } else {
      result =
        this._lookupExact(this.panel, core, norm) ||
        this._lookupPatterns(this.panelPatterns, norm) ||
        this._lookupTemplates(this.panel.templates, norm) ||
        this._lookupExact(this.repo, core, norm) ||
        this._lookupPatterns(this.repoPatterns, norm) ||
        this._lookupTemplates(this.repo.templates, norm) ||
        this._lookupCI(this.panel, norm) ||
        this._lookupCI(this.repo, norm);
    }

    const finalText = result || core;
    if (bucket.size > 8000) bucket.clear();
    bucket.set(core, finalText);
    return finalText;
  }

  translateText(raw, scope) {
    if (typeof raw !== 'string' || !raw) return raw;
    const m = raw.match(/^(\s*)([\s\S]*?)(\s*)$/);
    if (!m || !m[2]) return raw;
    const translated = this.translateCore(m[2], scope);
    if (translated === m[2]) return raw;
    return `${m[1]}${translated}${m[3]}`;
  }

  translateMenuLabel(label, scope) {
    if (typeof label !== 'string' || !label) return label;
    // 1. Direct lookup (preserves curated Windows access-key translations like "克隆仓库(&N)…")
    const direct = this.translateCore(label, scope);
    if (direct !== label) return direct;

    // 2. Fallback: strip '&' access key, translate plain label, re-attach (&X)
    if (label.includes('&')) {
      const { plain, key } = stripAccessKey(label);
      const translatedPlain = this.translateCore(plain, scope);
      if (translatedPlain !== plain) {
        return attachAccessKey(translatedPlain, key);
      }
    }
    return label;
  }

  getElementScope(el) {
    if (!el || el.nodeType !== 1) return 'panel';
    return el.closest('#repository') ? 'repo' : 'panel';
  }

  isToolbarDynamicTitle(el) {
    if (!el || !el.closest) return false;
    const titleEl = el.closest('#desktop-app-toolbar .toolbar-button .title');
    if (!titleEl) return false;
    const btn = titleEl.closest('.toolbar-button');
    if (!btn) return false;
    // Push/pull button titles ("Fetch origin", "Push origin", etc.) SHOULD be translated
    if (btn.classList.contains('push-pull-button')) return false;
    // Repo / Branch / Worktree button titles hold user repo/branch/worktree names
    return true;
  }

  shouldIgnoreTextParent(el) {
    if (!el || el.nodeType !== 1) return true;
    if (IGNORED_TAGS.has(el.tagName)) return true;
    if (el.closest(USER_DATA_TEXT_SELECTOR)) return true;
    return false;
  }

  processTextNode(node, settings) {
    const el = node.parentElement;
    if (!el || this.shouldIgnoreTextParent(el)) return;

    const current = node.nodeValue;
    if (current === null) return;

    let rec = this.textStore.get(node);
    if (!rec) {
      rec = { original: current, translated: null };
      this.textStore.set(node, rec);
    } else if (current !== rec.translated && current !== rec.original) {
      // Underlying framework updated text; treat new content as fresh original
      rec.original = current;
      rec.translated = null;
    }

    const scope = this.getElementScope(el);
    const active = settings.enabled && (scope === 'repo' ? settings.repoEnabled : settings.panelEnabled);

    if (!active) {
      if (current !== rec.original) {
        node.nodeValue = rec.original;
      }
      rec.translated = null;
      return;
    }

    // Protect user repo/branch/worktree names in toolbar titles
    if (this.isToolbarDynamicTitle(el)) {
      const trimmed = normalizeSpaces(rec.original);
      if (!ALLOWED_TOOLBAR_TITLES.has(trimmed)) {
        if (current !== rec.original) {
          node.nodeValue = rec.original;
        }
        rec.translated = null;
        return;
      }
    }

    const translated = this.translateText(rec.original, scope);
    if (translated !== rec.original) {
      rec.translated = translated;
      if (current !== translated) {
        node.nodeValue = translated;
      }
    } else {
      rec.translated = null;
      if (current !== rec.original) {
        node.nodeValue = rec.original;
      }
    }
  }

  processElementAttributes(el, settings) {
    if (!el || el.nodeType !== 1) return;
    if (el.id === 'ghd-zh-cn-root' || el.closest('#ghd-zh-cn-root, [data-ghd-zh-ignore="true"]')) return;
    if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'SVG') return;

    const isUserAttrNode = Boolean(el.closest(USER_DATA_ATTR_SELECTOR));
    const scope = this.getElementScope(el);
    const active = settings.enabled && (scope === 'repo' ? settings.repoEnabled : settings.panelEnabled);

    let map = this.attrStore.get(el);

    const attrs =
      el.tagName === 'INPUT' && (el.type === 'button' || el.type === 'submit')
        ? TRANSLATABLE_ATTRS.concat('value')
        : TRANSLATABLE_ATTRS;

    for (let i = 0; i < attrs.length; i++) {
      const attr = attrs[i];
      if (isUserAttrNode && (attr === 'title' || attr === 'aria-label')) continue;
      if (!el.hasAttribute(attr)) continue;

      const current = el.getAttribute(attr);
      if (current === null) continue;

      let rec = map && map.get(attr);
      if (!rec) {
        if (!map) {
          map = new Map();
          this.attrStore.set(el, map);
        }
        rec = { original: current, translated: null };
        map.set(attr, rec);
      } else if (current !== rec.translated && current !== rec.original) {
        rec.original = current;
        rec.translated = null;
      }

      if (!active) {
        if (current !== rec.original) {
          el.setAttribute(attr, rec.original);
        }
        rec.translated = null;
        continue;
      }

      const translated = this.translateText(rec.original, scope);
      if (translated !== rec.original) {
        rec.translated = translated;
        if (current !== translated) {
          el.setAttribute(attr, translated);
        }
      } else {
        rec.translated = null;
        if (current !== rec.original) {
          el.setAttribute(attr, rec.original);
        }
      }
    }
  }

  applyToSubtree(root, settings) {
    if (!root) return;

    if (root.nodeType === 3) {
      this.processTextNode(root, settings);
      return;
    }

    if (root.nodeType !== 1 && root.nodeType !== 9) return;
    const startEl = root.nodeType === 9 ? root.body : root;
    if (!startEl) return;

    if (startEl.matches && startEl.matches(SKIP_SUBTREE_SELECTOR)) return;

    this.processElementAttributes(startEl, settings);

    const walker = document.createTreeWalker(
      startEl,
      NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
      {
        acceptNode(n) {
          if (n.nodeType === 1) {
            if (n.id === 'ghd-zh-cn-root') return NodeFilter.FILTER_REJECT;
            if (n.hasAttribute && n.getAttribute('data-ghd-zh-ignore') === 'true') {
              return NodeFilter.FILTER_REJECT;
            }
            if (n.tagName === 'SCRIPT' || n.tagName === 'STYLE' || n.tagName === 'SVG') {
              return NodeFilter.FILTER_REJECT;
            }
            if (
              n.classList &&
              (n.classList.contains('CodeMirror') ||
                n.classList.contains('cm-editor') ||
                n.classList.contains('content-wrapper'))
            ) {
              if (n.closest && n.closest('.side-by-side-diff, .CodeMirror, .cm-editor')) {
                return NodeFilter.FILTER_REJECT;
              }
            }
            return NodeFilter.FILTER_ACCEPT;
          }
          return NodeFilter.FILTER_ACCEPT;
        },
      }
    );

    let current;
    while ((current = walker.nextNode())) {
      if (current.nodeType === 1) {
        this.processElementAttributes(current, settings);
      } else if (current.nodeType === 3) {
        this.processTextNode(current, settings);
      }
    }
  }

  getStats() {
    return {
      panelEntries: this.panelCount,
      repoEntries: this.repoCount,
      panelTemplates: this.panel.templates.length,
      repoTemplates: this.repo.templates.length,
      dynamicPatterns: this.allPatterns.length,
    };
  }
}

module.exports = {
  TranslationEngine,
  normalizeSpaces,
  stripAccessKey,
  attachAccessKey,
};
