#Requires -Version 7.4
param([switch]$CompileOnly)
$ErrorActionPreference='Stop'
$PSNativeCommandUseErrorActionPreference=$true
Set-StrictMode -Version Latest
Push-Location -LiteralPath $PSScriptRoot
try {
    $sdk = if ($env:ANDROID_HOME) { $env:ANDROID_HOME } elseif ($env:ANDROID_SDK_ROOT) { $env:ANDROID_SDK_ROOT } else { 'C:\Program Files (x86)\Android\android-sdk' }
    $tools = Join-Path $sdk 'build-tools\32.0.0'
    $jar = Join-Path $sdk 'platforms\android-33\android.jar'
    $project = Split-Path -Parent $PSScriptRoot
    $html = Join-Path $project 'dist\index.html'
    $apk = Join-Path $project 'HeatwaveTennis-Events-11.0.5.apk'
    $work = Join-Path $PSScriptRoot 'out'
    $vault = Join-Path $PSScriptRoot 'signing'
    foreach ($folder in @($work, "$work\classes", "$work\dex", "$work\assets", $vault)) {
        if ((Test-Path -LiteralPath $folder) -and ((Get-Item -LiteralPath $folder).Attributes -band [IO.FileAttributes]::ReparsePoint)) {throw "Unexpected link $folder"}
        [void][IO.Directory]::CreateDirectory($folder)
    }
    if (-not $CompileOnly) {
        if (!(Test-Path -LiteralPath $html -PathType Leaf)) { throw 'Build dist/index.html first.' }
        if ((Get-Item -LiteralPath $html).Length -lt 1000000) { throw 'Expected a single-file production game.' }
        if (@(Get-ChildItem -LiteralPath (Split-Path -Parent $html) -File -Recurse).Count -ne 1) {throw 'Review additional web assets before packaging.'}
    }
    node ./icon.mjs
    javac -encoding UTF-8 -source 8 -target 8 -classpath $jar -d "$work\classes" TennisActivity.java
    $classes = (Get-ChildItem -LiteralPath "$work\classes\com\heatwave\tennis\events" -File -Filter '*.class').FullName
    java -cp "$tools\lib\d8.jar" com.android.tools.r8.D8 --min-api 26 --lib $jar --output "$work\dex" $classes
    if ($CompileOnly) {
        & "$tools\aapt.exe" package -f -M AndroidManifest.xml -S res -I $jar -F "$work\resources.apk"
        Write-Host 'Activity, manifest, DEX and icon compiled.'
        return
    }
    $webHash = (Get-FileHash -Algorithm SHA256 -LiteralPath $html).Hash
    Copy-Item -LiteralPath $html -Destination "$work\assets\index.html" -Force
    if (@(Get-ChildItem -LiteralPath "$work\assets" -File -Recurse).Count -ne 1) { throw 'Unexpected files in output assets.' }
    & "$tools\aapt.exe" package -f -M AndroidManifest.xml -S res -A "$work\assets" -I $jar -F "$work\app.apk"
    Push-Location -LiteralPath "$work\dex"
    try { & "$tools\aapt.exe" add ..\app.apk classes.dex } finally { Pop-Location }
    & "$tools\zipalign.exe" -f 4 "$work\app.apk" "$work\aligned.apk"
    $key = "$vault\events.p12"
    $secret = "$vault\secret.xml"
    if (!(Test-Path -LiteralPath $secret)) {
        if (Test-Path -LiteralPath $key) { throw 'Missing EVENTS signing credentials.' }
        $random = [Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
        ConvertTo-SecureString -AsPlainText -Force $random | Export-Clixml -LiteralPath $secret -NoClobber
        $random=$null
    }
    $env:EVENTS_SIGNING_TEMP = [Net.NetworkCredential]::new('',(Import-Clixml -LiteralPath $secret)).Password
    try {
        if (!(Test-Path -LiteralPath $key)) {
            keytool -genkeypair -keystore $key -storetype PKCS12 -storepass:env EVENTS_SIGNING_TEMP -alias events -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Heatwave EVENTS Local Preview"
        }
        java -jar "$tools\lib\apksigner.jar" sign --ks $key --ks-key-alias events --ks-pass env:EVENTS_SIGNING_TEMP --v4-signing-enabled false --out "$work\signed.apk" "$work\aligned.apk"
    } finally { Remove-Item -LiteralPath Env:\EVENTS_SIGNING_TEMP }
    $verify = java -jar "$tools\lib\apksigner.jar" verify --verbose --print-certs "$work\signed.apk"
    & "$tools\zipalign.exe" -c 4 "$work\signed.apk"
    $badging = & "$tools\aapt.exe" dump badging "$work\signed.apk"
    if (!$badging[0].Contains("name='com.heatwave.tennis.events'") -or !($badging -match 'TennisActivity')) {throw 'Unexpected APK identity.'}
    $zip = [IO.Compression.ZipFile]::OpenRead("$work\signed.apk")
    try {
        if (!$zip.GetEntry('classes.dex')) {throw 'Missing classes.dex'}
        $stream = $zip.GetEntry('assets/index.html').Open()
        try { $embeddedHash = (Get-FileHash -InputStream $stream -Algorithm SHA256).Hash } finally { $stream.Dispose() }
    } finally { $zip.Dispose() }
    if ($webHash -ne $embeddedHash -or $webHash -ne (Get-FileHash -LiteralPath $html).Hash) {throw 'HTML changed during packaging.'}
    $apkHash = (Get-FileHash -LiteralPath "$work\signed.apk").Hash
    $receipt = Join-Path $work 'last-build.txt'
    if (Test-Path -LiteralPath $apk) {
        if (!(Test-Path -LiteralPath $receipt) -or (Get-Content -LiteralPath $receipt -Raw).Trim() -ne (Get-FileHash -LiteralPath $apk).Hash) {throw 'Existing output does not belong to this build.'}
    }
    Copy-Item -LiteralPath "$work\signed.apk" -Destination $apk -Force
    if ($apkHash -ne (Get-FileHash -LiteralPath $apk).Hash) {throw 'Output verification failed.'}
    $apkHash | Set-Content -LiteralPath $receipt -Encoding ascii
    @("APK SHA256 $apkHash","HTML SHA256 $embeddedHash","APK bytes $((Get-Item -LiteralPath $apk).Length)",'zipalign -c 4 passed',$verify,($badging | Select-Object -First 15)) | Tee-Object -FilePath "$PSScriptRoot\verification.txt"
} finally { Pop-Location }
