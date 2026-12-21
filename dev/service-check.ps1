param([string]$Device='emulator-5574')
$ErrorActionPreference='Stop'
. (Join-Path $PSScriptRoot 'android-env.ps1')
$sdk=$env:ANDROID_HOME
$adb=Join-Path $sdk 'platform-tools/adb.exe'
if(((& $adb -s $Device emu avd name|Select-Object -First 1).Trim()) -ne 'FitnessQA'){throw 'Not test device'}
$dest=Join-Path $PSScriptRoot 'checks/service-test'
New-Item -Path $dest -ItemType Directory -Force|Out-Null
$java=Join-Path $env:JAVA_HOME 'bin'
$android=Join-Path $sdk 'platforms/android-35/android.jar'
$d8=Join-Path $sdk 'build-tools/35.0.0/lib/d8.jar'
$bt=Join-Path $sdk 'build-tools/35.0.0'
$src=Join-Path $PSScriptRoot '../Shike/app/src/main/java/cn/shike/diary'
$qa=Join-Path $PSScriptRoot 'qaapp'
$apk=Join-Path $dest 'test.apk'
$trial=[guid]::NewGuid().ToString('N').Substring(0,8)
$pkg='cn.shike.diary.localchecks'
$identity=Join-Path $dest ('qa-'+$trial+'.p12')
$env:DIARY_QA_PASS=[guid]::NewGuid().ToString('N')
try{
    & "$java/javac.exe" --release 11 -encoding UTF-8 -classpath "$android" -d $dest "$src/MealAI.java" "$src/ServicePreferences.java" "$qa/CheckServices.java"
    if($LASTEXITCODE){throw 'javac'}
    $cls=(Get-ChildItem -LiteralPath $dest -Filter *.class -Recurse).FullName
    & "$java/java.exe" -cp $d8 com.android.tools.r8.D8 --min-api 26 --lib "$android" --output "$dest" $cls
    if($LASTEXITCODE){throw 'd8'}
    & "$bt/aapt2.exe" link -I "$android" --manifest "$qa/AndroidManifest.xml" --min-sdk-version 26 --target-sdk-version 35 -o "$apk"
    if($LASTEXITCODE){throw 'aapt2'}
    & "$java/jar.exe" uf "$apk" -C "$dest" classes.dex
    if($LASTEXITCODE){throw 'jar'}
    & "$java/keytool.exe" -genkeypair -storetype PKCS12 -keyalg RSA -keysize 2048 -validity 2 -dname 'CN=Local test' -alias test -keystore $identity -storepass:env DIARY_QA_PASS
    if($LASTEXITCODE){throw 'test keystore'}
    & "$java/java.exe" -jar "$bt/lib/apksigner.jar" sign --ks "$identity" --ks-pass env:DIARY_QA_PASS --out "$dest/check.apk" $apk
    if($LASTEXITCODE){throw 'sign test'}
    & $adb -s $Device install --no-incremental "$dest/check.apk"
    if($LASTEXITCODE){throw 'test package installation'}
    try{
        & $adb -s $Device shell am start -W -n "$pkg/cn.shike.diary.CheckServices" --es run $trial |Out-Null
        $log=& $adb -s $Device logcat -d -s DiaryQA:I |Select-String $trial
        $log
        if(!($log -match 'PASS 16')){throw 'service settings test did not pass'}
    }finally{
        & $adb -s $Device uninstall $pkg
    }
}finally{
    $env:DIARY_QA_PASS=$null
    if(Test-Path -LiteralPath $identity){Remove-Item -LiteralPath $identity}
}
