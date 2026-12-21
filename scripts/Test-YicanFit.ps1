#requires -Version 7.0
[CmdletBinding()]
param(
    [ValidateSet('All', 'Web', 'Android', 'Quality', 'Emulator')]
    [string]$Suite = 'All',
    [string]$Device = 'emulator-5574'
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
Push-Location -LiteralPath $root
try {
    $logs = Join-Path $root 'dev/checks'
    New-Item -ItemType Directory -Force -Path $logs | Out-Null
    if ($Suite -in 'All', 'Quality') {
        & ./Shike/tools/check-dependencies.ps1
        foreach ($task in 'format', 'review') {
            node "dev/quality/$task.mjs"
            if ($LASTEXITCODE) { throw "Failed quality check: $task" }
        }
        & ./dev/quality/xml.ps1
        if ($LASTEXITCODE) { throw 'XML quality check failed' }
    }
    if ($Suite -in 'All', 'Android') {
        & ./dev/lint.ps1
        if ($LASTEXITCODE) { throw 'Android lint or unit test failed' }
    }
    if ($Suite -in 'All', 'Web', 'Emulator') {
        $cases = @('agenda','flows','edges','focus','cyclecheck','usability','buddy','experience',
                   'routefocus','layout','quality/accessibility','previewtest')
        if ($Suite -eq 'Emulator') { $cases = @('cyclecheck') }
        $total = 0
        foreach ($case in $cases) {
            $log = Join-Path $logs ("test-" + $case.Replace('/','-') + ".log")
            node dev/browsertest.mjs $case *> $log
            if ($LASTEXITCODE) {
                Get-Content -LiteralPath $log -Tail 16
                throw "Failed browser test: $case"
            }
            $count = (Select-String -LiteralPath $log -Pattern '^PASS ' | Measure-Object).Count
            if ($case -in 'layout','quality/accessibility') {
                Get-Content -LiteralPath $log -Tail 2
            } elseif (!$count) {
                throw "No assertions completed in $case"
            } else {
                Write-Output "$case passed $count checks"
            }
            $total += $count
        }
        Write-Output "Browser interaction checks: $total"
    }
    if ($Suite -eq 'Emulator') {
        foreach ($task in 'contract','service-check','flow-check') {
            & "./dev/$task.ps1" -Device $Device
            if ($LASTEXITCODE) { throw "Failed emulator test: $task" }
        }
    }
} finally {
    Pop-Location
}
