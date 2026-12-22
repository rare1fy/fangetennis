$ErrorActionPreference="Stop"
$PSNativeCommandUseErrorActionPreference=$true
Set-Location $PSScriptRoot
$sdk=if($env:ANDROID_HOME){$env:ANDROID_HOME}else{'C:\Program Files (x86)\Android\android-sdk'}
$bt="$sdk\build-tools\32.0.0"
$jar="$sdk\platforms\android-33\android.jar"
$apk="..\HeatwaveTennis-10.0.6.apk"
New-Item -Type Directory -Force out/classes,out/assets,out/dex |Out-Null
Push-Location ../TennisV8
try {node build.cjs} finally {Pop-Location}
node prepare.cjs
javac -encoding UTF-8 -source 8 -target 8 -classpath "$jar" -d out/classes TennisActivity.java TennisLink.java
$classes=(Get-ChildItem out/classes -Recurse -Filter *.class).FullName
java -cp "$bt\lib\d8.jar" com.android.tools.r8.D8 --min-api 26 --lib "$jar" --output out/dex $classes
& "$bt\aapt.exe" package -f -M AndroidManifest.xml -S res -A out/assets -I "$jar" -F out/app.apk
Push-Location out/dex
try { & "$bt\aapt.exe" add ../app.apk classes.dex } finally {Pop-Location}
& "$bt\zipalign.exe" -f 4 out/app.apk out/aligned.apk
$vault="$env:LOCALAPPDATA\HeatwaveTennis\signing"
New-Item -Type Directory -Force $vault|Out-Null
$key="$vault\preview.p12"
if(!(Test-Path "$vault\secret.xml")){
 if(Test-Path $key){throw "Missing signing secret"}
 $password=[Convert]::ToBase64String([Security.Cryptography.RandomNumberGenerator]::GetBytes(32))
 ConvertTo-SecureString -AsPlainText -Force $password | Export-Clixml "$vault\secret.xml"
}
$env:TENNIS_PASS=[Net.NetworkCredential]::new('',(Import-Clixml "$vault\secret.xml")).Password
try{
 if(!(Test-Path $key)){
 keytool -genkeypair -keystore $key -storetype PKCS12 -storepass:env TENNIS_PASS -alias preview -keyalg RSA -keysize 3072 -validity 10000 -dname "CN=Heatwave Tennis Preview"
 }
 java -jar "$bt\lib\apksigner.jar" sign --ks $key --ks-pass env:TENNIS_PASS --v4-signing-enabled false --out $apk out/aligned.apk
}finally{Remove-Item Env:\TENNIS_PASS}
java -jar "$bt\lib\apksigner.jar" verify --verbose $apk
& "$bt\zipalign.exe" -c 4 $apk
& "$bt\aapt.exe" dump badging $apk |Select-Object -First 10
