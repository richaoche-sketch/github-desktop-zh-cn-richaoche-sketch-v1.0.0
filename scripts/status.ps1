<#
.SYNOPSIS
    检查 GitHub Desktop 简体中文汉化插件安装状态
#>
param(
    [string]$InstallRoot = (Join-Path $env:LOCALAPPDATA 'GitHubDesktop'),
    [string]$BackupDir = ''
)

[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectRoot = Split-Path -Parent $PSScriptRoot
if (-not $BackupDir) {
    $BackupDir = Join-Path $ProjectRoot 'backups'
}

if (-not (Test-Path $InstallRoot)) {
    Write-Host "未找到 GitHub Desktop 目录：$InstallRoot" -ForegroundColor Red
    exit 1
}

$dirs = Get-ChildItem -Path $InstallRoot -Directory -Filter 'app-*' | Sort-Object -Descending Name
foreach ($dir in $dirs) {
    $appDir = Join-Path $dir.FullName 'resources\app'
    $indexHtml = Join-Path $appDir 'index.html'
    $legacyBackup = Join-Path $appDir 'index.html.zh-cn.bak'
    $legacyPlugin = Join-Path $appDir 'zh-cn-plugin'
    $localBackup = Join-Path (Join-Path $BackupDir $dir.Name) 'index.html.bak'

    $injected = $false
    $mode = '未安装（原版）'
    $srcPath = ''

    if (Test-Path $indexHtml) {
        $html = [System.IO.File]::ReadAllText($indexHtml, [System.Text.Encoding]::UTF8)
        if ($html -match '<!-- github-desktop-zh-cn:start --><script src="([^"]+)"></script><!-- github-desktop-zh-cn:end -->') {
            $injected = $true
            $srcPath = $Matches[1]
            if ($srcPath -like 'file:///*') {
                $mode = '已安装（直连模式，C 盘无副本）'
            } elseif (Test-Path (Join-Path $legacyPlugin 'index.js')) {
                $mode = '已安装（复制模式）'
            } else {
                $mode = '异常（入口存在但未找到插件文件）'
            }
        }
    }

    $cResidue = (Test-Path $legacyBackup) -or (Test-Path $legacyPlugin)
    $hasLocalBackup = Test-Path $localBackup

    Write-Host "$($dir.Name) -> $mode"
    if ($injected) {
        Write-Host "   加载入口: $srcPath"
    }
    Write-Host "   本地备份(非C盘): $hasLocalBackup | C盘额外残留文件: $cResidue"
}
