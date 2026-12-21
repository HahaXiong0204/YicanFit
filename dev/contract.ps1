param([string]$Device='emulator-5574')
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'android-env.ps1')
$sdk=$env:ANDROID_HOME
$adb=Join-Path $sdk 'platform-tools/adb.exe'
if(((& $adb -s $Device emu avd name|Select-Object -First 1).Trim()) -ne 'FitnessQA'){throw 'Not test device'}
$dest=Join-Path $PSScriptRoot 'checks/contract'
New-Item -Path $dest -ItemType Directory -Force|Out-Null
$java=Join-Path $env:JAVA_HOME 'bin'
$android=Join-Path $sdk 'platforms/android-35/android.jar'
$d8=Join-Path $sdk 'build-tools/35.0.0/lib/d8.jar'
& "$java/javac.exe" --release 11 -encoding UTF-8 -classpath "$android" -d $dest Shike/app/src/main/java/cn/shike/diary/MealAI.java dev/PlanContract.java
if($LASTEXITCODE){throw 'javac'}
$cls=(Get-ChildItem -LiteralPath $dest -Filter *.class -Recurse).FullName
& "$java/java.exe" -cp $d8 com.android.tools.r8.D8 --min-api 26 --lib "$android" --output "$dest" $cls
if($LASTEXITCODE){throw 'd8'}
& $adb -s $Device push "$dest/classes.dex" /data/local/tmp/plan-contract.dex
& $adb -s $Device push dev/checks/plan-input.json dev/checks/plan-input-7.json /data/local/tmp/
& $adb -s $Device shell 'cd /data/local/tmp && chmod 444 plan-contract.dex && CLASSPATH=/data/local/tmp/plan-contract.dex app_process / cn.shike.diary.PlanContract plan-input.json plan-input-7.json'
if($LASTEXITCODE){throw 'contract'}
