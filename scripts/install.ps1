<#
.SYNOPSIS
    安装 GitHub Desktop 简体中文汉化插件（默认零 C 盘拷贝与零 C 盘备份模式）
.DESCRIPTION
    默认直接从当前插件目录（例如 E:\...\plugin\index.js）加载插件，并将原始 index.html
    备份保存在插件目录下的 backups\ 中，不在 GitHub Desktop 安装目录（C 盘）生成任何额外文件夹或备份文件。
.PARAMETER InstallRoot
    GitHub Desktop 安装根目录，默认为 $env:LOCALAPPDATA\GitHubDesktop
.PARAMETER AppVersion
    指定版本目录名（例如 app-3.6.7）；不传则自动选择最新版本
.PARAMETER BackupDir
    原始 index.html 的备份保存目录，默认为当前插件项目下的 backups\（不在 C 盘产生备份）
.PARAMETER CopyToApp
    （可选）改为将插件复制到 GitHub Desktop 的 resources\app\zh-cn-plugin 目录（离线移动源码时使用）
.PARAMETER Restart
    安装完成后自动重启正在运行的 GitHub Desktop
#>
param(
    [string]$InstallRoot = (Join-Path $env:LOCALAPPDATA 'GitHubDesktop'),
    [string]$AppVersion = '',
    [string]$BackupDir = '',
    [switch]$CopyToApp,
    [switch]$Restart
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectRoot = Split-Path -Parent $PSScriptRoot
$PluginSource = Join-Path $ProjectRoot 'plugin'

if (-not $BackupDir) {
    $BackupDir = Join-Path $ProjectRoot 'backups'
}

if (-not (Test-Path $PluginSource)) {
    throw "未找到插件源码目录：$PluginSource"
}

if (-not (Test-Path $InstallRoot)) {
    throw "未找到 GitHub Desktop 安装目录：$InstallRoot。请使用 -InstallRoot 参数指定路径。"
}

function Get-SortedAppDirs {
    param([string]$Root)
    $dirs = Get-ChildItem -Path $Root -Directory -Filter 'app-*' | Sort-Object -Descending -Property {
        $verText = $_.Name -replace '^app-', ''
        try { [version]$verText } catch { [version]'0.0.0.0' }
    }
    return $dirs
}

function Convert-ToFileUri {
    param([string]$FullPath)
    $resolved = (Resolve-Path -LiteralPath $FullPath).Path
    return ([System.Uri]$resolved).AbsoluteUri
}

if ($AppVersion) {
    $targetAppDir = Join-Path $InstallRoot $AppVersion
    if (-not (Test-Path $targetAppDir)) {
        throw "指定版本目录不存在：$targetAppDir"
    }
    $resolvedVerName = Split-Path -Leaf $targetAppDir
} else {
    $appDirs = Get-SortedAppDirs -Root $InstallRoot
    if (-not $appDirs -or $appDirs.Count -eq 0) {
        throw "在 $InstallRoot 下未找到任何 app-* 版本目录。"
    }
    $targetAppDir = $appDirs[0].FullName
    $resolvedVerName = $appDirs[0].Name
}

$resourcesAppDir = Join-Path $targetAppDir 'resources\app'
$indexHtmlPath = Join-Path $resourcesAppDir 'index.html'
$legacyBackupPath = Join-Path $resourcesAppDir 'index.html.zh-cn.bak'
$legacyPluginDir = Join-Path $resourcesAppDir 'zh-cn-plugin'

$localBackupFolder = Join-Path $BackupDir $resolvedVerName
$localBackupPath = Join-Path $localBackupFolder 'index.html.bak'

if (-not (Test-Path $indexHtmlPath)) {
    throw "未找到 $indexHtmlPath，请确认 GitHub Desktop 安装完整。"
}

Write-Host '==================================================' -ForegroundColor Cyan
Write-Host '  GitHub Desktop 简体中文汉化插件 - 安装程序' -ForegroundColor Cyan
Write-Host '==================================================' -ForegroundColor Cyan
Write-Host "目标版本：$targetAppDir"
Write-Host "备份位置：$localBackupPath"

# 1. 将原始 index.html 备份保存在插件所在盘（如 E 盘），并清理 C 盘历史残留备份
New-Item -ItemType Directory -Path $localBackupFolder -Force | Out-Null
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$markerStart = '<!-- github-desktop-zh-cn:start -->'
$markerEnd = '<!-- github-desktop-zh-cn:end -->'
$markerPattern = [regex]::Escape($markerStart) + '[\s\S]*?' + [regex]::Escape($markerEnd)

if (-not (Test-Path $localBackupPath)) {
    if (Test-Path $legacyBackupPath) {
        Copy-Item -Path $legacyBackupPath -Destination $localBackupPath -Force
        Write-Host "[1/3] 已将旧原版备份迁移至非 C 盘：$localBackupPath" -ForegroundColor Green
    } else {
        # 确保备份的是不含注入标签的纯净原版 index.html
        $rawHtml = [System.IO.File]::ReadAllText($indexHtmlPath, [System.Text.Encoding]::UTF8)
        $cleanHtml = [regex]::Replace($rawHtml, $markerPattern, '')
        [System.IO.File]::WriteAllText($localBackupPath, $cleanHtml, $utf8NoBom)
        Write-Host "[1/3] 已将原始 index.html 备份至：$localBackupPath" -ForegroundColor Green
    }
} else {
    Write-Host "[1/3] 检测到已有原版备份，予以保留：$localBackupPath" -ForegroundColor DarkGray
}

# 清理目标目录中旧版 C 盘备份
if (Test-Path $legacyBackupPath) {
    Remove-Item -Path $legacyBackupPath -Force
    Write-Host "      已清理目标目录旧备份：index.html.zh-cn.bak" -ForegroundColor DarkGray
}

# 2. 确定插件加载方式（默认直接链接当前盘路径，不向 C 盘复制文件）
if ($CopyToApp) {
    if (Test-Path $legacyPluginDir) {
        Remove-Item -Path $legacyPluginDir -Recurse -Force
    }
    Copy-Item -Path $PluginSource -Destination $legacyPluginDir -Recurse -Force
    $scriptSrc = 'zh-cn-plugin/index.js'
    Write-Host "[2/3] 复制模式：已复制插件至 $legacyPluginDir" -ForegroundColor Green
} else {
    if (Test-Path $legacyPluginDir) {
        Remove-Item -Path $legacyPluginDir -Recurse -Force
        Write-Host "      已清理目标目录旧插件副本：zh-cn-plugin" -ForegroundColor DarkGray
    }
    $entryPath = Join-Path $PluginSource 'index.js'
    $scriptSrc = Convert-ToFileUri -FullPath $entryPath
    Write-Host "[2/3] 直连模式（不占用 C 盘空间）：直接加载 $entryPath" -ForegroundColor Green
}

# 3. 向 index.html 幂等注入单行脚本引导标签（置于 renderer.js 之前以确保 IPC 菜单钩子优先加载）
$html = [System.IO.File]::ReadAllText($indexHtmlPath, [System.Text.Encoding]::UTF8)
$injectTag = "$markerStart<script src=`"$scriptSrc`"></script>$markerEnd"

$html = [regex]::Replace($html, $markerPattern, '')

if ($html -match '<script[^>]*src="renderer\.js"[^>]*>') {
    $html = [regex]::Replace(
        $html,
        '(<script[^>]*src="renderer\.js"[^>]*>)',
        ($injectTag + '$1'),
        1
    )
} elseif ($html -match '</head>') {
    $html = $html -replace '</head>', ($injectTag + '</head>')
} else {
    throw "无法在 index.html 中找到合适注入位置。"
}

[System.IO.File]::WriteAllText($indexHtmlPath, $html, $utf8NoBom)
Write-Host "[3/3] 已更新 index.html 加载入口（C 盘零额外文件）" -ForegroundColor Green

# 检查运行状态
$running = Get-Process -Name 'GitHubDesktop' -ErrorAction SilentlyContinue
if ($running) {
    if ($Restart) {
        Write-Host "`n正在重启 GitHub Desktop 以立即生效..." -ForegroundColor Yellow
        $running | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Milliseconds 800
        $exe = Join-Path $InstallRoot 'GitHubDesktop.exe'
        if (-not (Test-Path $exe)) {
            $exe = Join-Path $targetAppDir 'GitHubDesktop.exe'
        }
        Start-Process -FilePath $exe
        Write-Host "已重新启动 GitHub Desktop！" -ForegroundColor Green
    } else {
        Write-Host "`n提示：检测到 GitHub Desktop 正在运行，在窗口中按 Ctrl+R 刷新或重启软件即可生效。" -ForegroundColor Yellow
    }
} else {
    Write-Host "`n安装完成！启动 GitHub Desktop 即可使用简体中文界面。" -ForegroundColor Green
}

Write-Host "`n快捷操作说明：" -ForegroundColor Cyan
Write-Host "  • 窗口右上角「中」按钮：随时开关【软件面板汉化】与【仓库页面汉化】"
Write-Host "  • Ctrl+Alt+L ：一键切换全软件汉化总开关"
Write-Host "  • Ctrl+Alt+P ：随时关闭/开启仓库页面汉化"
Write-Host "  • Ctrl+Alt+M ：随时关闭/开启软件面板汉化"
