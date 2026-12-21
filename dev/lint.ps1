$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'android-env.ps1')
$env:JAVA_TOOL_OPTIONS='-XX:ActiveProcessorCount=3'
Push-Location -LiteralPath (Join-Path $PSScriptRoot '../Shike')
try{
    # Windows Java launchers read Gradle test worker argument files in the native code page.
    $charset=@()
    if($env:OS -eq 'Windows_NT' -and (Get-Location).Path -match '[^\x00-\x7F]'){
        $charset=@('-Dorg.gradle.jvmargs=-Xmx2g -Dfile.encoding=COMPAT')
    }
    .\gradlew.bat @charset --offline --no-daemon --max-workers=2 --console=plain :app:lintRelease :app:testReleaseUnitTest *> ../dev/lint.log
    $code=$LASTEXITCODE
    Get-Content -Encoding utf8 ../dev/lint.log | Select-Object -Last 24
    if($code){exit $code}
    $expect=@{MealAITest=11;CompanionTest=3;LocationQualityTest=7;MapTilesTest=8;WaterScheduleTest=11}
    $count=0
    foreach($name in $expect.Keys){
        $file="app/build/test-results/testReleaseUnitTest/TEST-cn.shike.diary.$name.xml"
        $result=([xml](Get-Content -LiteralPath $file -Encoding utf8 -Raw)).testsuite
        if([int]$result.tests -lt $expect[$name] -or [int]$result.skipped -or [int]$result.errors -or [int]$result.failures){
            throw "$name skipped, missing or failed"
        }
        $count+=[int]$result.tests
    }
    Write-Output ('Android unit tests ' + $count)
}finally{Pop-Location}
