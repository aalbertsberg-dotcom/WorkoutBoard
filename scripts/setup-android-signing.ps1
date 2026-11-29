#Requires -Version 5.1
<#
 WorkSet Android: one-time signing setup for Windows.
 Run locally, never in a cloud console. Do not paste the signing password,
 keystore contents or base64 into chat or a public repository.
#>
[CmdletBinding()]
param([switch]$ConfigureOnly)

Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
$repo='aalbertsberg-dotcom/WorkoutBoard'
$alias='workset'
$signingDir=Join-Path $HOME '.workset-signing'
$keystore=Join-Path $signingDir 'WorkSet-release.p12'

function Get-Exe([string]$name){
  # Multiple Java installations can produce multiple Get-Command matches.
  # Invoke only one executable path; prefer a Java 21 keytool for Android.
  $commands=@(Get-Command $name -CommandType Application -ErrorAction SilentlyContinue)
  if($commands.Count -gt 0){
    if($name -eq 'keytool'){
      $java21=@($commands | Where-Object { $_.Source -match '(?i)(jdk[-\\.]?21|jdk-21|jdk21)' })
      if($java21.Count -gt 0){return [string]$java21[0].Source}
    }
    return [string]$commands[0].Source
  }
  if($name -eq 'keytool' -and $env:JAVA_HOME){
    $candidate=Join-Path $env:JAVA_HOME 'bin\keytool.exe'
    if(Test-Path $candidate){return $candidate}
  }
  throw "$name is required. Install GitHub CLI (winget install GitHub.cli) and JDK 21 (winget install Microsoft.OpenJDK.21), then reopen PowerShell."
}
function Reveal-SecureString([System.Security.SecureString]$value){
  $ptr=[Runtime.InteropServices.Marshal]::SecureStringToBSTR($value)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
function Set-Secret([string]$name,[string]$value){
  # No secrets in command arguments, local files or PowerShell history.
  # gh secret set reads the unmodified value from redirected standard input.
  $psi=New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName=$script:ghExe
  $psi.Arguments="secret set $name -R $repo"
  $psi.UseShellExecute=$false
  $psi.CreateNoWindow=$true
  $psi.RedirectStandardInput=$true
  $psi.RedirectStandardOutput=$true
  $psi.RedirectStandardError=$true
  $proc=[System.Diagnostics.Process]::Start($psi)
  try{
    $proc.StandardInput.Write($value)
    $proc.StandardInput.Close()
    $null=$proc.StandardOutput.ReadToEnd()
    $errorText=$proc.StandardError.ReadToEnd()
    $proc.WaitForExit()
    if($proc.ExitCode -ne 0){throw "Could not save $name in GitHub Actions: $errorText"}
    Write-Host "Configured $name."
  }finally{$proc.Dispose()}
}
$ghExe=Get-Exe 'gh'
$keytoolExe=Get-Exe 'keytool'
# PowerShell 5.1 can promote native stderr from a failed gh auth status into
# a terminating NativeCommandError. Inspect its exit code through Process instead.
function Test-GitHubAuth {
  $psi=New-Object System.Diagnostics.ProcessStartInfo
  $psi.FileName=$script:ghExe
  $psi.Arguments='auth status -h github.com'
  $psi.UseShellExecute=$false
  $psi.CreateNoWindow=$true
  $psi.RedirectStandardOutput=$true
  $psi.RedirectStandardError=$true
  $proc=[System.Diagnostics.Process]::Start($psi)
  try{
    $null=$proc.StandardOutput.ReadToEnd()
    $null=$proc.StandardError.ReadToEnd()
    $proc.WaitForExit()
    return ($proc.ExitCode -eq 0)
  }finally{$proc.Dispose()}
}
if(-not (Test-GitHubAuth)){
  Write-Host 'Sign in to GitHub CLI using your own GitHub account.'
  & $ghExe auth login -h github.com -w
  if($LASTEXITCODE -ne 0 -or -not (Test-GitHubAuth)){
    throw 'GitHub authentication was not completed.'
  }
}
# Never silently regenerate the signer if a stable release already exists.
$stableTag=''
try {
  $stableTag=& $ghExe api "repos/$repo/releases/latest" --jq '.tag_name' 2>$null
  if($LASTEXITCODE -ne 0){$stableTag=''}
} catch { $stableTag='' }
if($stableTag -match '^android-v\d+$' -and -not (Test-Path $keystore)){
  throw "A stable release ($stableTag) already exists, but the original local keystore is missing. Recover the original signing key; do not generate a replacement."
}
New-Item -ItemType Directory -Force -Path $signingDir | Out-Null
Write-Host ''
Write-Host 'Private signing key path:' $keystore
if(Test-Path $keystore){Write-Host 'Existing signer found; it will NOT be overwritten.'}
else{Write-Host 'A long-term signing key will be generated outside the repository.'}
Write-Host 'Choose a signing password (14+ characters) and keep it in your password manager.'
$one=Reveal-SecureString (Read-Host 'Signing password' -AsSecureString)
$two=Reveal-SecureString (Read-Host 'Confirm signing password' -AsSecureString)
if($one -cne $two){throw 'Signing passwords did not match. Nothing was published.'}
if($one.Length -lt 14){throw 'Use a signing password with at least 14 characters.'}
$two=$null
$env:WORKSET_SIGNING_PASSWORD=$one
try{
  if(-not (Test-Path $keystore)){
    $keytoolArguments=@('-genkeypair','-keystore',$keystore,'-storetype','PKCS12','-alias',$alias,'-keyalg','RSA','-keysize','3072','-validity','10000','-dname','CN=WorkSet Android Signing, O=WorkSet','-storepass:env','WORKSET_SIGNING_PASSWORD','-keypass:env','WORKSET_SIGNING_PASSWORD','-noprompt')
    & $keytoolExe @keytoolArguments
    if($LASTEXITCODE -ne 0 -or -not (Test-Path $keystore)){throw 'Could not create Android signing key.'}
  }
  & $keytoolExe -list -keystore $keystore -storetype PKCS12 -alias $alias -storepass:env WORKSET_SIGNING_PASSWORD 1>$null 2>$null
  if($LASTEXITCODE -ne 0){throw 'The existing signing key cannot be opened with this password.'}
}finally{
  Remove-Item Env:\WORKSET_SIGNING_PASSWORD -ErrorAction SilentlyContinue
}
Write-Host ''
Write-Host 'Saving the signer and password as private GitHub Actions secrets.'
$keystoreB64=[Convert]::ToBase64String([IO.File]::ReadAllBytes($keystore))
Set-Secret 'WORKSET_ANDROID_KEYSTORE_BASE64' $keystoreB64
Set-Secret 'WORKSET_ANDROID_KEYSTORE_PASSWORD' $one
Set-Secret 'WORKSET_ANDROID_KEY_ALIAS' $alias
Set-Secret 'WORKSET_ANDROID_KEY_PASSWORD' $one
$keystoreB64=$null
$one=$null
Write-Host ''
Write-Host 'Keep this ONE signing key for all future WorkSet APK updates.'
Write-Host "Back up $keystore securely off this PC, and save its password in your password manager."
if($ConfigureOnly){
  Write-Host 'Signing secrets configured. No release started.'
  exit 0
}
$confirmed=Read-Host 'Have you backed up both the key and the password? Type YES to publish'
if($confirmed -cne 'YES'){
  Write-Host 'Signing secrets are configured. No public release was started.'
  Write-Host "When ready: gh workflow run android-release.yml -R $repo --ref main"
  exit 0
}
Write-Host 'Starting the official WorkSet Android signed release from main.'
& $ghExe workflow run android-release.yml -R $repo --ref main
if($LASTEXITCODE -ne 0){throw 'Could not start the signed release workflow.'}
Write-Host "Release status: https://github.com/$repo/actions/workflows/android-release.yml"
Write-Host 'After the workflow passes, the existing WorkSet download page automatically serves the signed release.'
Write-Host 'Older debug-signed preview APKs may require a one-time uninstall after syncing and backing up.'
