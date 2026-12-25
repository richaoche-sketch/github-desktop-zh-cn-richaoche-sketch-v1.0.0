<#
.SYNOPSIS
    卸载 GitHub Desktop 简体中文汉化插件并无损还原原版 index.html
.PARAMETER InstallRoot
    GitHub Desktop 安装根目录，默认为 $env:LOCALAPPDATA\GitHubDesktop
.PARAMETER AppVersion
    指定版本目录名；不传则清理所有已安装插件的 app-* 目录
.PARAMETER BackupDir
    备份保存目录，默认为当前插件项目下的 backups\
#>
param(
    [string]$InstallRoot = (Join-Path $env:LOCALAPPDATA 'GitHubDesktop'),
    [string]$AppVersion = '',
    [string]$BackupDir = ''
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$ProjectRoot = Split-Path -Parent $PSScriptRoot
if (-not $BackupDir) {
    $BackupDir = Join-Path $ProjectRoot 'backups'
}

if (-not (Test-Path $InstallRoot)) {
    throw "未找到 GitHub Desktop 安装目录：$InstallRoot"
}

$targets = @()
if ($AppVersion) {
    $targets += Get-Item (Join-Path $InstallRoot $AppVersion)
} else {
    $targets = Get-ChildItem -Path $InstallRoot -Directory -Filter 'app-*'
}

Write-Host '==================================================' -ForegroundColor Cyan
Write-Host '  GitHub Desktop 简体中文汉化插件 - 卸载程序' -ForegroundColor Cyan
Write-Host '==================================================' -ForegroundColor Cyan

$removedAny = $false
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$markerStart = '<!-- github-desktop-zh-cn:start -->'
$markerEnd = '<!-- github-desktop-zh-cn:end -->'
$pattern = [regex]::Escape($markerStart) + '[\s\S]*?' + [regex]::Escape($markerEnd)

foreach ($dir in $targets) {
    $resourcesAppDir = Join-Path $dir.FullName 'resources\app'
    $indexHtmlPath = Join-Path $resourcesAppDir 'index.html'
    $legacyBackupPath = Join-Path $resourcesAppDir 'index.html.zh-cn.bak'
    $legacyPluginDir = Join-Path $resourcesAppDir 'zh-cn-plugin'
    $localBackupPath = Join-Path (Join-Path $BackupDir $dir.Name) 'index.html.bak'

    $touched = $false

    if (Test-Path $localBackupPath) {
        Copy-Item -Path $localBackupPath -Destination $indexHtmlPath -Force
        Remove-Item -Path $localBackupPath -Force
        $parent = Split-Path -Parent $localBackupPath
        if ((Test-Path $parent) -and -not (Get-ChildItem -Path $parent)) {
            Remove-Item -Path $parent -Force
        }
        Write-Host "[$($dir.Name)] 已从本地备份无损还原 index.html" -ForegroundColor Green
        $touched = $true
    } elseif (Test-Path $legacyBackupPath) {
        Copy-Item -Path $legacyBackupPath -Destination $indexHtmlPath -Force
        Write-Host "[$($dir.Name)] 已从旧备份无损还原 index.html" -ForegroundColor Green
        $touched = $true
    } elseif (Test-Path $indexHtmlPath) {
        $html = [System.IO.File]::ReadAllText($indexHtmlPath, [System.Text.Encoding]::UTF8)
        if ($html -match [regex]::Escape($markerStart)) {
            $clean = [regex]::Replace($html, $pattern, '')
            [System.IO.File]::WriteAllText($indexHtmlPath, $clean, $utf8NoBom)
            Write-Host "[$($dir.Name)] 已从 index.html 移除插件引导标签" -ForegroundColor Green
            $touched = $true
        }
    }

    if (Test-Path $legacyBackupPath) {
        Remove-Item -Path $legacyBackupPath -Force
        $touched = $true
    }

    if (Test-Path $legacyPluginDir) {
        Remove-Item -Path $legacyPluginDir -Recurse -Force
        Write-Host "[$($dir.Name)] 已清理旧版插件副本目录 zh-cn-plugin" -ForegroundColor Green
        $touched = $true
    }

    if ($touched) { $removedAny = $true }
}

if ($removedAny) {
    Write-Host "`n卸载完成！重启 GitHub Desktop 或按 Ctrl+R 即可恢复完全原版状态。" -ForegroundColor Green
} else {
    Write-Host "`n未检测到已安装的汉化插件，无需清理。" -ForegroundColor Yellow
}
