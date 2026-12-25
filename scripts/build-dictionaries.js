'use strict';

/**
 * Dictionary validator, auditor, and formatter for github-desktop-zh-cn.
 * Usage:
 *   node scripts/build-dictionaries.js --check
 *   node scripts/build-dictionaries.js --audit
 *   node scripts/build-dictionaries.js --format
 */

const fs = require('fs');
const path = require('path');

const localesDir = path.join(__dirname, '..', 'plugin', 'locales');
const panelPath = path.join(localesDir, 'panel.zh-CN.json');
const repoPath = path.join(localesDir, 'repo.zh-CN.json');

const args = new Set(process.argv.slice(2));

function loadJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function validateDict(name, dict) {
  const errors = [];
  const warnings = [];
  const keys = Object.keys(dict);

  for (const key of keys) {
    const val = dict[key];
    if (typeof val !== 'string' || !val.trim()) {
      errors.push(`[${name}] Empty or non-string value for key: ${JSON.stringify(key)}`);
      continue;
    }
    const srcPh = (key.match(/\{\d+\}/g) || []).sort().join(',');
    const dstPh = (val.match(/\{\d+\}/g) || []).sort().join(',');
    if (srcPh !== dstPh) {
      errors.push(`[${name}] Placeholder mismatch: ${JSON.stringify(key)} => ${JSON.stringify(val)}`);
    }
    if (key.length <= 2 && !/^[A-Z]{2}$/.test(key) && !key.includes(':')) {
      warnings.push(`[${name}] Very short key (${key.length} chars): ${JSON.stringify(key)} => ${JSON.stringify(val)}`);
    }
  }

  return { count: keys.length, errors, warnings };
}

function sortObject(obj) {
  const out = {};
  for (const key of Object.keys(obj).sort()) {
    out[key] = obj[key];
  }
  return out;
}

const panel = loadJson(panelPath);
const repo = loadJson(repoPath);

const resPanel = validateDict('panel', panel);
const resRepo = validateDict('repo', repo);

console.log(`panel.zh-CN.json: ${resPanel.count} entries`);
console.log(`repo.zh-CN.json : ${resRepo.count} entries`);
console.log(`Total           : ${resPanel.count + resRepo.count} entries`);

if (args.has('--audit')) {
  console.log('\n--- Short keys (<=5 chars) in panel ---');
  for (const [k, v] of Object.entries(panel)) {
    if (k.length <= 5) console.log(`  ${JSON.stringify(k)} => ${JSON.stringify(v)}`);
  }
  console.log('\n--- Short keys (<=5 chars) in repo ---');
  for (const [k, v] of Object.entries(repo)) {
    if (k.length <= 5) console.log(`  ${JSON.stringify(k)} => ${JSON.stringify(v)}`);
  }
  console.log('\n--- Template counts ---');
  const tp = Object.entries(panel).filter(([k]) => /\{\d+\}/.test(k));
  const tr = Object.entries(repo).filter(([k]) => /\{\d+\}/.test(k));
  console.log(`  panel templates: ${tp.length}, repo templates: ${tr.length}`);
  for (const [k, v] of tp.slice(0, 20)) console.log(`  [P] ${JSON.stringify(k)} => ${JSON.stringify(v)}`);
  for (const [k, v] of tr.slice(0, 20)) console.log(`  [R] ${JSON.stringify(k)} => ${JSON.stringify(v)}`);
}

if (args.has('--format')) {
  fs.writeFileSync(panelPath, JSON.stringify(sortObject(panel), null, 2) + '\n', 'utf8');
  fs.writeFileSync(repoPath, JSON.stringify(sortObject(repo), null, 2) + '\n', 'utf8');
  console.log('Formatted both JSON dictionaries.');
}

const allWarnings = [...resPanel.warnings, ...resRepo.warnings];
const allErrors = [...resPanel.errors, ...resRepo.errors];

if (allWarnings.length) {
  console.log('\nWarnings:');
  for (const w of allWarnings) console.log('  ' + w);
}

if (allErrors.length) {
  console.error('\nErrors:');
  for (const e of allErrors) console.error('  ' + e);
  process.exit(1);
}

console.log('\nValidation passed with 0 errors.');
