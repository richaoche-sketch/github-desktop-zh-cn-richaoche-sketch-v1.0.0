'use strict';

/**
 * Dynamic regex translation rules for GitHub Desktop zh-CN plugin.
 * Each rule specifies:
 *   - scope: 'panel' | 'repo' | 'both'
 *   - regex: RegExp (anchored for safety)
 *   - replace: string | ((match, ...args) => string)
 */

const UNIT_ZH = {
  second: '秒',
  seconds: '秒',
  minute: '分钟',
  minutes: '分钟',
  hour: '小时',
  hours: '小时',
  day: '天',
  days: '天',
  week: '周',
  weeks: '周',
  month: '个月',
  months: '个月',
  year: '年',
  years: '年',
};

function translateRelativeTime(input) {
  if (!input) return input;
  const s = input.trim();
  const lower = s.toLowerCase();
  if (lower === 'just now' || lower === 'now') return '刚刚';
  if (lower === 'yesterday') return '昨天';
  if (lower === 'tomorrow') return '明天';
  if (lower === 'last week') return '上周';
  if (lower === 'next week') return '下周';
  if (lower === 'last month') return '上个月';
  if (lower === 'next month') return '下个月';
  if (lower === 'last year') return '去年';
  if (lower === 'next year') return '明年';

  let m = s.match(/^(\d+)\s+(seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+ago$/i);
  if (m) {
    return `${m[1]} ${UNIT_ZH[m[2].toLowerCase()] || m[2]}前`;
  }
  m = s.match(/^in\s+(\d+)\s+(seconds?|minutes?|hours?|days?|weeks?|months?|years?)$/i);
  if (m) {
    return `${m[1]} ${UNIT_ZH[m[2].toLowerCase()] || m[2]}后`;
  }
  m = s.match(/^a\s+(second|minute|hour|day|week|month|year)\s+ago$/i);
  if (m) {
    return `1 ${UNIT_ZH[m[1].toLowerCase()] || m[1]}前`;
  }
  m = s.match(/^an\s+(hour)\s+ago$/i);
  if (m) {
    return '1 小时前';
  }
  return input;
}

const PATTERNS = [
  // =========================================================
  // 1. Software Panel Patterns (Toolbar, Menus, Dialogs, Lists)
  // =========================================================
  {
    scope: 'panel',
    regex: /^Fetch\s+(.+)$/,
    replace: (_, remote) => `获取 ${remote}`,
  },
  {
    scope: 'panel',
    regex: /^Fetching\s+(.+?)(\.\.\.|…)?$/,
    replace: (_, remote, dots) => `正在获取 ${remote}${dots || ''}`,
  },
  {
    scope: 'panel',
    regex: /^Pull\s+(.+)$/,
    replace: (_, remote) => `拉取 ${remote}`,
  },
  {
    scope: 'panel',
    regex: /^Pulling\s+(.+?)(\.\.\.|…)?$/,
    replace: (_, remote, dots) => `正在拉取 ${remote}${dots || ''}`,
  },
  {
    scope: 'panel',
    regex: /^Push\s+(.+)$/,
    replace: (_, remote) => `推送到 ${remote}`,
  },
  {
    scope: 'panel',
    regex: /^Pushing(?:\s+to)?\s+(.+?)(\.\.\.|…)?$/,
    replace: (_, remote, dots) => `正在推送到 ${remote}${dots || ''}`,
  },
  {
    scope: 'panel',
    regex: /^Force push\s+(.+)$/i,
    replace: (_, remote) => `强制推送到 ${remote}`,
  },
  {
    scope: 'panel',
    regex: /^Last fetched\s+(.+)$/i,
    replace: (_, t) => `上次获取：${translateRelativeTime(t)}`,
  },
  {
    scope: 'panel',
    regex: /^Last updated\s+(.+)$/i,
    replace: (_, t) => `上次更新：${translateRelativeTime(t)}`,
  },
  {
    scope: 'panel',
    regex: /^Updated\s+(.+)$/,
    replace: (_, t) => `更新于 ${translateRelativeTime(t)}`,
  },
  {
    scope: 'panel',
    regex: /^Open in\s+(.+)$/,
    replace: (_, app) => `在 ${app} 中打开`,
  },
  {
    scope: 'panel',
    regex: /^Open &in\s+(.+)$/,
    replace: (_, app) => `在 ${app} 中打开(&I)`,
  },
  {
    scope: 'panel',
    regex: /^&Open in\s+(.+)$/,
    replace: (_, app) => `在 ${app} 中打开(&O)`,
  },
  {
    scope: 'panel',
    regex: /^Open with\s+(.+)$/,
    replace: (_, app) => `使用 ${app} 打开`,
  },
  {
    scope: 'panel',
    regex: /^Open in External Editor\s*\((.+)\)$/i,
    replace: (_, app) => `在外部编辑器中打开 (${app})`,
  },
  {
    scope: 'panel',
    regex: /^Show in\s+(.+)$/,
    replace: (_, app) => `在 ${app} 中显示`,
  },
  {
    scope: 'panel',
    regex: /^Reveal in\s+(.+)$/,
    replace: (_, app) => `在 ${app} 中显示`,
  },
  {
    scope: 'panel',
    regex: /^View on\s+(.+)$/,
    replace: (_, host) => `在 ${host} 上查看`,
  },
  {
    scope: 'panel',
    regex: /^View &on\s+(.+)$/,
    replace: (_, host) => `在 ${host} 上查看(&O)`,
  },
  {
    scope: 'panel',
    regex: /^Pull (\d+) commits? from the (.+) remote$/i,
    replace: (_, n, remote) => `从远程 ${remote} 拉取 ${n} 个提交`,
  },
  {
    scope: 'panel',
    regex: /^Push (\d+) commits? to the (.+) remote$/i,
    replace: (_, n, remote) => `推送 ${n} 个提交到远程 ${remote}`,
  },
  {
    scope: 'panel',
    regex: /^Force push (\d+) commits? to the (.+) remote$/i,
    replace: (_, n, remote) => `强制推送 ${n} 个提交到远程 ${remote}`,
  },
  {
    scope: 'panel',
    regex: /^Rebase (\d+) commits? from (.+)$/i,
    replace: (_, n, remote) => `从 ${remote} 变基 ${n} 个提交`,
  },
  {
    scope: 'panel',
    regex: /^Version\s+([\d.]+.*)$/,
    replace: (_, v) => `版本 ${v}`,
  },
  {
    scope: 'panel',
    regex: /^Build\s+(.+)$/,
    replace: (_, b) => `构建号 ${b}`,
  },
  {
    scope: 'panel',
    regex: /^License:\s+(.+)$/,
    replace: (_, l) => `许可证：${l}`,
  },
  {
    scope: 'panel',
    regex: /^Loading repositories from\s+(.+?)(\.\.\.|…)?$/,
    replace: (_, host, dots) => `正在从 ${host} 加载仓库${dots || '…'}`,
  },
  {
    scope: 'panel',
    regex: /^Sign in to\s+(.+)$/,
    replace: (_, host) => `登录到 ${host}`,
  },
  {
    scope: 'panel',
    regex: /^Choose a branch to merge into\s+(.+)$/,
    replace: (_, branch) => `选择要合并到 ${branch} 的分支`,
  },
  {
    scope: 'panel',
    regex: /^Choose a branch to rebase\s+(.+?)\s+onto$/i,
    replace: (_, branch) => `选择要将 ${branch} 变基到的分支`,
  },
  {
    scope: 'panel',
    regex: /^Merge\s+(.+?)\s+into\s+(.+)$/,
    replace: (_, src, dst) => `将 ${src} 合并到 ${dst}`,
  },
  {
    scope: 'panel',
    regex: /^Rebase\s+(.+?)\s+onto\s+(.+)$/,
    replace: (_, src, dst) => `将 ${src} 变基到 ${dst}`,
  },
  {
    scope: 'panel',
    regex: /^Create a branch from\s+(.+)$/i,
    replace: (_, base) => `基于 ${base} 创建分支`,
  },
  {
    scope: 'panel',
    regex: /^Delete branch\s+(.+)$/i,
    replace: (_, branch) => `删除分支 ${branch}`,
  },
  {
    scope: 'panel',
    regex: /^Rename branch\s+(.+)$/i,
    replace: (_, branch) => `重命名分支 ${branch}`,
  },
  {
    scope: 'panel',
    regex: /^#(\d+)\s+opened\s+(.+?)\s+by\s+(.+)$/,
    replace: (_, num, time, author) => `#${num} 由 ${author} 创建于 ${translateRelativeTime(time)}`,
  },
  {
    scope: 'panel',
    regex: /^(\d+)\s+open pull requests?$/i,
    replace: (_, n) => `${n} 个未关闭的拉取请求`,
  },
  {
    scope: 'panel',
    regex: /^(.+?)\s+•\s+Draft$/,
    replace: (_, left) => `${left} • 草稿`,
  },
  {
    scope: 'panel',
    regex: /^Checks:\s+(.+)$/,
    replace: (_, status) => `检查状态：${status}`,
  },
  {
    scope: 'panel',
    regex: /^(\d+)\s+commits?\s+ahead$/i,
    replace: (_, n) => `领先 ${n} 个提交`,
  },
  {
    scope: 'panel',
    regex: /^(\d+)\s+commits?\s+behind$/i,
    replace: (_, n) => `落后 ${n} 个提交`,
  },
  {
    scope: 'panel',
    regex: /^(\d+)\s+ahead,\s+(\d+)\s+behind$/i,
    replace: (_, a, b) => `领先 ${a}，落后 ${b}`,
  },
  {
    scope: 'panel',
    regex: /^(\d+)\s+pull requests?\s+found$/i,
    replace: (_, n) => `找到 ${n} 个拉取请求`,
  },
  {
    scope: 'panel',
    regex: /^Re-run\s+(failed\s+)?checks?$/i,
    replace: (_, failed) => (failed ? '重新运行失败的检查' : '重新运行检查'),
  },
  {
    scope: 'panel',
    regex: /^There are no\s+(failed\s+)?checks that can be re-run$/i,
    replace: (_, failed) => (failed ? '没有可重新运行的失败检查' : '没有可重新运行的检查'),
  },
  {
    scope: 'panel',
    regex: /^Other\s*\((\d+)\)$/,
    replace: (_, n) => `其他 (${n})`,
  },
  {
    scope: 'panel',
    regex: /^Recent\s*\((\d+)\)$/,
    replace: (_, n) => `最近 (${n})`,
  },

  // =========================================================
  // 2. Repository Page Patterns (Changes, History, Diff, Stash)
  // =========================================================
  {
    scope: 'repo',
    regex: /^(\d+)\s+changed files?$/i,
    replace: (_, n) => `${n} 个更改的文件`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+of\s+(\d+)\s+changed files?$/i,
    replace: (_, a, b) => `已筛选 ${a} / ${b} 个更改的文件`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+files?\s+changed$/i,
    replace: (_, n) => `${n} 个文件已更改`,
  },
  {
    scope: 'repo',
    regex: /^Commit to\s+(.+)$/,
    replace: (_, branch) => `提交到 ${branch}`,
  },
  {
    scope: 'repo',
    regex: /^Commit (\d+) files? to\s+(.+)$/,
    replace: (_, n, branch) => `提交 ${n} 个文件到 ${branch}`,
  },
  {
    scope: 'repo',
    regex: /^Commit (\d+) selected files? to\s+(.+)$/,
    replace: (_, n, branch) => `提交选中的 ${n} 个文件到 ${branch}`,
  },
  {
    scope: 'repo',
    regex: /^Amend commit to\s+(.+)$/i,
    replace: (_, branch) => `修改提交并提交到 ${branch}`,
  },
  {
    scope: 'repo',
    regex: /^Committed\s+(.+?)\s+-\s+(.+)$/,
    replace: (_, t, msg) => `提交于 ${translateRelativeTime(t)} - ${msg}`,
  },
  {
    scope: 'repo',
    regex: /^Committed\s+(.+)$/,
    replace: (_, t) => `提交于 ${translateRelativeTime(t)}`,
  },
  {
    scope: 'repo',
    regex: /^Included in commit\s*\((\d+)\)$/i,
    replace: (_, n) => `包含在提交中 (${n})`,
  },
  {
    scope: 'repo',
    regex: /^Excluded from commit\s*\((\d+)\)$/i,
    replace: (_, n) => `未包含在提交中 (${n})`,
  },
  {
    scope: 'repo',
    regex: /^New files\s*\((\d+)\)$/i,
    replace: (_, n) => `新增文件 (${n})`,
  },
  {
    scope: 'repo',
    regex: /^Modified files\s*\((\d+)\)$/i,
    replace: (_, n) => `已修改文件 (${n})`,
  },
  {
    scope: 'repo',
    regex: /^Deleted files\s*\((\d+)\)$/i,
    replace: (_, n) => `已删除文件 (${n})`,
  },
  {
    scope: 'repo',
    regex: /^\((\d+)\s+applied\)$/i,
    replace: (_, n) => `（已应用 ${n} 项）`,
  },
  {
    scope: 'repo',
    regex: /^Filter Options\s*\((\d+)\s+applied\)$/i,
    replace: (_, n) => `筛选选项（已应用 ${n} 项）`,
  },
  {
    scope: 'repo',
    regex: /^Discard (\d+) selected changes?(\.\.\.|…)?$/i,
    replace: (_, n, dots) => `丢弃选中的 ${n} 项更改${dots || ''}`,
  },
  {
    scope: 'repo',
    regex: /^Discard (\d+) lines?(\.\.\.|…)?$/i,
    replace: (_, n, dots) => `丢弃 ${n} 行更改${dots || ''}`,
  },
  {
    scope: 'repo',
    regex: /^Discard (\d+) added lines?(\.\.\.|…)?$/i,
    replace: (_, n, dots) => `丢弃 ${n} 行新增内容${dots || ''}`,
  },
  {
    scope: 'repo',
    regex: /^Discard (\d+) removed lines?(\.\.\.|…)?$/i,
    replace: (_, n, dots) => `丢弃 ${n} 行删除内容${dots || ''}`,
  },
  {
    scope: 'repo',
    regex: /^Discard (\d+) modified lines?(\.\.\.|…)?$/i,
    replace: (_, n, dots) => `丢弃 ${n} 行修改内容${dots || ''}`,
  },
  {
    scope: 'repo',
    regex: /^Cherry-pick (\d+) commits?(\.\.\.|…)?$/i,
    replace: (_, n, dots) => `拣选 ${n} 个提交${dots || ''}`,
  },
  {
    scope: 'repo',
    regex: /^Squash (\d+) commits?(\.\.\.|…)?$/i,
    replace: (_, n, dots) => `压缩 ${n} 个提交${dots || ''}`,
  },
  {
    scope: 'repo',
    regex: /^Reorder (\d+) commits?(\.\.\.|…)?$/i,
    replace: (_, n, dots) => `重排 ${n} 个提交${dots || ''}`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+commits?\s+selected$/i,
    replace: (_, n) => `已选择 ${n} 个提交`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+files?\s+selected$/i,
    replace: (_, n) => `已选择 ${n} 个文件`,
  },
  {
    scope: 'repo',
    regex: /^Showing (\d+) of (\d+) changed files$/i,
    replace: (_, a, b) => `显示 ${a} / ${b} 个更改的文件`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+stashed files?$/i,
    replace: (_, n) => `${n} 个已贮藏的文件`,
  },
  {
    scope: 'repo',
    regex: /^Stashed changes\s*\((\d+)\)$/i,
    replace: (_, n) => `已贮藏的更改 (${n})`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+conflicted files?$/i,
    replace: (_, n) => `${n} 个冲突文件`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+conflicts? remaining$/i,
    replace: (_, n) => `剩余 ${n} 处冲突`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+additions?$/i,
    replace: (_, n) => `新增 ${n} 行`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+deletions?$/i,
    replace: (_, n) => `删除 ${n} 行`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+lines?\s+added$/i,
    replace: (_, n) => `新增 ${n} 行`,
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+lines?\s+deleted$/i,
    replace: (_, n) => `删除 ${n} 行`,
  },
  {
    scope: 'repo',
    regex: /^Expand (\d+) lines?$/i,
    replace: (_, n) => `展开 ${n} 行`,
  },
  {
    scope: 'repo',
    regex: /^Expand all (\d+) lines?$/i,
    replace: (_, n) => `展开全部 ${n} 行`,
  },
  {
    scope: 'repo',
    regex: /^Expand up (\d+) lines?$/i,
    replace: (_, n) => `向上展开 ${n} 行`,
  },
  {
    scope: 'repo',
    regex: /^Expand down (\d+) lines?$/i,
    replace: (_, n) => `向下展开 ${n} 行`,
  },
  {
    scope: 'repo',
    regex: /^This commit has (\d+) tags? to push$/i,
    replace: (_, n) => `此提交有 ${n} 个标签待推送`,
  },
  {
    scope: 'repo',
    regex: /^Copy the full(?:est)? SHA$/i,
    replace: () => '复制完整 SHA',
  },
  {
    scope: 'repo',
    regex: /^(\d+)\s+co-authors?$/i,
    replace: (_, n) => `${n} 位共同作者`,
  },
  {
    scope: 'repo',
    regex: /^and (\d+) others?$/i,
    replace: (_, n) => `及其他 ${n} 人`,
  },

  // =========================================================
  // 3. Shared Relative Time & Generic Count Patterns
  // =========================================================
  {
    scope: 'both',
    regex: /^(just now|yesterday|tomorrow|last week|next week|last month|next month|last year|next year|\d+\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)\s+ago|in\s+\d+\s+(?:seconds?|minutes?|hours?|days?|weeks?|months?|years?)|an?\s+(?:second|minute|hour|day|week|month|year)\s+ago)$/i,
    replace: (match) => translateRelativeTime(match),
  },
  {
    scope: 'both',
    regex: /^(\d+)\s+commits?$/i,
    replace: (_, n) => `${n} 个提交`,
  },
  {
    scope: 'both',
    regex: /^(\d+)\s+files?$/i,
    replace: (_, n) => `${n} 个文件`,
  },
  {
    scope: 'both',
    regex: /^(\d+)\s+branches?$/i,
    replace: (_, n) => `${n} 个分支`,
  },
  {
    scope: 'both',
    regex: /^(\d+)\s+repositories$/i,
    replace: (_, n) => `${n} 个仓库`,
  },
  {
    scope: 'both',
    regex: /^1\s+repository$/i,
    replace: () => '1 个仓库',
  },
];

module.exports = {
  PATTERNS,
  translateRelativeTime,
};
