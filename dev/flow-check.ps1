param([string]$Device='emulator-5574')
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'android-env.ps1')
$adb = Join-Path $env:ANDROID_HOME 'platform-tools/adb.exe'
$pkg = 'cn.shike.diary.flowqa'
if ($Device -notmatch '^emulator-[0-9]+$' -or
    ((& $adb -s $Device emu avd name | Select-Object -First 1).Trim()) -ne 'FitnessQA') {
    throw 'Only the disposable FitnessQA emulator is supported.'
}
function Invoke-DiaryDevice {
    $result = & $adb -s $Device @args
    if ($LASTEXITCODE) { throw "ADB failed at $($args[0])" }
    return $result
}
if ((Invoke-DiaryDevice shell pm list packages $pkg) -contains "package:$pkg") {
    throw 'The temporary test package is already present.'
}
if ((Invoke-DiaryDevice shell cmd location is-location-enabled) -ne 'true' -or
    (Invoke-DiaryDevice shell dumpsys location) -match 'provider \[mock\]') {
    throw 'FitnessQA needs location enabled and no existing mock providers.'
}
$shike = Join-Path $PSScriptRoot '../Shike'
$init = Join-Path $PSScriptRoot 'flow/isolated.gradle'
$apk = Join-Path $PSScriptRoot 'checks/flow-build/outputs/apk/debug/app-debug.apk'
& (Join-Path $shike 'gradlew.bat') -p $shike -I $init --offline --no-daemon --max-workers=2 --console=plain :app:assembleDebug
if ($LASTEXITCODE) {throw 'Isolated test build failed'}
$badging = & (Join-Path $env:ANDROID_HOME 'build-tools/35.0.0/aapt.exe') dump badging $apk
if ($LASTEXITCODE -or !$badging[0].StartsWith("package: name='$pkg'") -or
    ($badging -match 'android\.permission\.INTERNET')) {
    throw 'Unexpected package name or permissions'
}
Invoke-DiaryDevice install $apk
try {
    Invoke-DiaryDevice shell pm grant $pkg android.permission.ACCESS_COARSE_LOCATION
    Invoke-DiaryDevice shell pm grant $pkg android.permission.ACCESS_FINE_LOCATION
    Invoke-DiaryDevice shell appops set $pkg android:mock_location allow
    $logs = Invoke-DiaryDevice shell am instrument -w "$pkg/cn.shike.diary.DiaryFlow"
    $logs
    if (!($logs -match 'PASS DiaryFlow')) {throw 'WebView bridge checks failed'}
} finally {
    Invoke-DiaryDevice uninstall $pkg
}
