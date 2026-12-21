#requires -Version 7.0
# Export named checks only. Raw logs, device details and paths stay local.
$ErrorActionPreference = 'Stop'
Push-Location -LiteralPath (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
try {
    $cases = [Collections.Generic.List[object]]::new()
    function Add-YicanCase([string]$Type, [string]$Group, [string]$Label, [string]$Source) {
        if (!$Label -or $Label -match '^\s*[=+@-]|[\\/]Users[\\/]|https?://|[\r\n]') {
            throw "Review dynamic label in $Group"
        }
        $cases.Add([pscustomobject]@{Type=$Type; Suite=$Group; Test=$Label; File=$Source})
    }
    foreach ($suite in 'Companion','LocationQuality','MapTiles','MealAI','WaterSchedule') {
        $name = $suite + 'Test'
        $xml = "Shike/app/build/test-results/testReleaseUnitTest/TEST-cn.shike.diary.$name.xml"
        $result = ([xml](Get-Content -Raw -LiteralPath $xml -Encoding UTF8)).testsuite
        if ([int]$result.errors -or [int]$result.failures -or [int]$result.skipped -or ![int]$result.tests) {
            throw "Run Android checks first: $name"
        }
        foreach ($test in $result.testcase) {
            Add-YicanCase 'Android' $name $test.name "Shike/app/src/test/java/cn/shike/diary/$name.java"
        }
    }
    foreach ($suite in 'agenda','flows','edges','focus','cyclecheck','usability','buddy','experience','routefocus','previewtest') {
        $passes = @(Select-String -LiteralPath "dev/checks/test-$suite.log" -Pattern '^PASS ' -Encoding UTF8)
        if (!$passes.Count) { throw "Run browser checks first: $suite" }
        foreach ($line in $passes) {
            Add-YicanCase 'Browser' $suite $line.Line.Substring(5).Trim() "dev/$suite.mjs"
        }
    }
    $null = New-Item -ItemType Directory -Force -Path 'outputs/data'
    $cases | Export-Csv -LiteralPath 'outputs/data/test-cases.csv' -Encoding utf8BOM -UseQuotes Always
    $cases | Group-Object Type | ForEach-Object { "$($_.Name) : $($_.Count)" }
} finally {
    Pop-Location
}
