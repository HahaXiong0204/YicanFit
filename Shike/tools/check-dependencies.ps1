# Validate both the packaged runtime and local unit-test classpaths.
$ErrorActionPreference = 'Stop'
$project = Split-Path -Parent $PSScriptRoot
$app = Join-Path $project 'app'
$expected = @{}
foreach ($line in Get-Content -LiteralPath (Join-Path $PSScriptRoot 'dependency-sha256.txt') -Encoding utf8) {
    if ($line -notmatch '^(?<path>(?:libs|test-libs)/[A-Za-z0-9_.-]+\.(?:aar|jar))\s+(?<sha>[a-fA-F0-9]{64})$') {
        throw 'Malformed dependency manifest entry'
    }
    $name = $Matches['path']
    if ($expected.ContainsKey($name)) { throw "Duplicate dependency: $name" }
    $expected[$name] = $Matches['sha']
}
if (-not $expected.Count) { throw 'Empty dependency manifest' }

$found = 0
foreach ($dir in 'libs','test-libs') {
    foreach ($entry in Get-ChildItem -LiteralPath (Join-Path $app $dir) -File -Force) {
        if ($entry.Extension -notin '.aar','.jar') { continue }
        $name = $dir + '/' + $entry.Name
        if (-not $expected.ContainsKey($name)) { throw "Unlisted dependency: $name" }
        if ((Get-FileHash -LiteralPath $entry.FullName -Algorithm SHA256).Hash -ne $expected[$name]) {
            throw "Dependency mismatch: $name"
        }
        $found++
    }
}
if ($found -ne $expected.Count) { throw 'Missing local dependency' }
Write-Output "Verified $found local dependencies by SHA256"
