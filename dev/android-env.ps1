# Shared Windows setup for the Android test scripts. Select SDKs through the environment.
if (!$env:ANDROID_HOME) {
    $env:ANDROID_HOME = $env:ANDROID_SDK_ROOT
    if (!$env:ANDROID_HOME -and $env:LOCALAPPDATA) {
        $env:ANDROID_HOME = Join-Path $env:LOCALAPPDATA 'Android/Sdk'
    }
}
if (!$env:JAVA_HOME) {
    $compiler = Get-Command javac.exe -ErrorAction SilentlyContinue
    if ($compiler) {
        $env:JAVA_HOME = Split-Path -Parent (Split-Path -Parent $compiler.Source)
    } elseif ($env:ProgramFiles) {
        $env:JAVA_HOME = Join-Path $env:ProgramFiles 'Android/Android Studio/jbr'
    }
}
if (!$env:JAVA_HOME -or !(Test-Path -LiteralPath (Join-Path $env:JAVA_HOME 'bin/javac.exe'))) {
    throw 'Set JAVA_HOME to a JDK 17 or 21 installation.'
}
if (!$env:ANDROID_HOME -or !(Test-Path -LiteralPath (Join-Path $env:ANDROID_HOME 'platforms/android-35/android.jar'))) {
    throw 'Set ANDROID_HOME to the Android SDK with platform 35 installed.'
}
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
