[CmdletBinding()]
param([string]$SshHost)

$ErrorActionPreference = 'Stop'
if (-not $SshHost) {
    $configFile = Join-Path $env:USERPROFILE '.ssh/config'
    $bytes = [IO.File]::ReadAllBytes($configFile)
    $config = [Text.Encoding]::UTF8.GetString($bytes)
    if ($config.Contains([char]65533)) {
        $config = [Text.Encoding]::Default.GetString($bytes)
        if ($config.Contains([char]65533)) { $config = [Text.Encoding]::GetEncoding(936).GetString($bytes) }
    }
    $SshHost = [regex]::Match($config, '(?im)^\s*Host\s+(\S*catnex)\s*$').Groups[1].Value
    if (-not $SshHost) { throw 'Pass the CatNex SSH alias with -SshHost.' }
}

function Invoke-Checked([string]$Command, [string[]]$Arguments) {
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Command failed with exit code $LASTEXITCODE." }
}

$sshOptions = @('-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10')
Invoke-Checked 'ssh' ($sshOptions + @($SshHost, 'sudo -n true'))
$work = Join-Path ([IO.Path]::GetTempPath()) ('tongji-' + [guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $work
$archive = Join-Path $work 'campus.tar.gz'
$root = Split-Path -Parent $PSScriptRoot
Push-Location $root
try {
    if (-not (Test-Path -LiteralPath 'node_modules/.bin/vite.cmd')) {
        Invoke-Checked 'npm.cmd' @('ci')
    }
    Invoke-Checked 'npm.cmd' @('run', 'build')
    $files = @('dist', 'package.json', 'deploy/catnex', 'tools/chat-server.mjs',
        'tools/admin-world.mjs', 'src/campus/world-settings.js', 'src/campus/spawns.js', 'src/campus/residents.js', 'tools/world-server.mjs', 'tools/social-world.mjs', 'tools/street-world.mjs', 'src/campus/street-day.js', 'src/campus/appearance.js',
        'src/campus/channel-message.js', 'src/campus/characters.js', 'src/viewer/contacts.js')
    Invoke-Checked 'tar' (@('-czf', $archive) + $files)
    $digest = (Get-FileHash -Algorithm SHA256 -LiteralPath $archive).Hash.ToLowerInvariant()
    $remote = (& ssh @sshOptions $SshHost 'mktemp -d /tmp/virtual-tongji.XXXXXXXX')
    if ($LASTEXITCODE -ne 0 -or $remote -notmatch '^/tmp/virtual-tongji\.[a-zA-Z0-9]{8}$') {
        throw 'Could not create the remote staging directory.'
    }
    try {
        Invoke-Checked 'scp' ($sshOptions + @($archive, "${SshHost}:$remote/campus.tar.gz"))
        $install = "cd '$remote' && echo '$digest  campus.tar.gz' | sha256sum -c - && tar -xzf campus.tar.gz && bash -n deploy/catnex/install.sh && bash -n deploy/catnex/ingress.sh && sudo -n bash deploy/catnex/install.sh"
        Invoke-Checked 'ssh' ($sshOptions + @($SshHost, $install))
    } finally {
        & ssh @sshOptions $SshHost "rm -rf -- '$remote'"
    }
    $domain = 'https://tongji.zyfan.zone'
    $response = Join-Path $work 'response'
    $expected = (Get-FileHash -LiteralPath 'dist/index.html').Hash
    $deadline = [DateTime]::UtcNow.AddSeconds(90)
    do {
        & curl.exe -fs --connect-timeout 4 --max-time 8 -H 'Cache-Control: no-cache' "$domain/" -o $response
        $ready = $LASTEXITCODE -eq 0 -and (Get-FileHash -LiteralPath $response).Hash -eq $expected
        if ($ready) { break }
        Start-Sleep -Seconds 3
    } while ([DateTime]::UtcNow -lt $deadline)
    if (-not $ready) {
        throw "Campus is running on CatNex port 6000. Public HTTPS has not returned this release. Check the gateway output above and DNS for tongji.zyfan.zone."
    }
    Invoke-Checked 'curl.exe' @('-fsS', '--max-time', '20', "$domain/campus/campus.json", '-o', $response)
    if ((Get-FileHash -LiteralPath $response).Hash -ne (Get-FileHash 'dist/campus/campus.json').Hash) {
        throw 'Public HTTPS returned a different campus manifest.'
    }
    & curl.exe -fsN --max-time 4 -H 'Accept: text/event-stream' "$domain/__campus/chat" -o $response
    if ($LASTEXITCODE -notin @(0, 28) -or -not (Select-String -Quiet -LiteralPath $response -Pattern '^event: welcome$')) {
        throw 'Campus is running on port 6000. The public gateway has not delivered a live multiplayer event.'
    }
    Write-Host 'Verified https://tongji.zyfan.zone/'
} finally {
    Pop-Location
    $staging = Get-Item -LiteralPath $work
    $tempRoot = (Get-Item -LiteralPath ([IO.Path]::GetTempPath())).FullName.TrimEnd('\')
    if ($staging.Parent.FullName.TrimEnd('\') -eq $tempRoot -and $staging.Name -match '^tongji-[0-9a-f]{32}$') {
        Remove-Item -LiteralPath $staging.FullName -Recurse -Force
    }
}
