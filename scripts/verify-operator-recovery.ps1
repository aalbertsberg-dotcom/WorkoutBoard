# Local-only verification of the already-restored December 30 recovery DB.
# Does not extract, re-import, modify production, or start any app services.
param([string]$Root='C:\Users\aalbe\Documents\Dev\WorkSet')
$ErrorActionPreference='Stop'
$Container='supabase_db_workset-recovery-20261230'
$Archive=Join-Path $Root 'Production-Backup-20261230-094439.7z'
$SevenZip='C:\Program Files\7-Zip\7z.exe'
$Repo=Split-Path $PSScriptRoot -Parent
$Checks=@('production-deletion-initial-preflight.sql','detached-restriction-review-preflight.sql','historical-backup-retirement-preflight.sql','restored-snapshot-permissions.sql')
function DockerChecked {
    & docker @args
    if ($LASTEXITCODE -ne 0) { throw 'Local Docker command failed' }
}
$Recorded=@(Import-Csv "$Archive.sha256.csv")
if ($Recorded.Count -ne 1 -or (Get-FileHash $Archive -Algorithm SHA256).Hash -ne $Recorded[0].Hash) { throw 'Archive hash differs' }
if ((Get-Item $Archive).Length -ne 388176) { throw 'Unexpected encrypted archive length' }
& $SevenZip t "$Archive"
if ($LASTEXITCODE -ne 0) { throw 'Archive verification failed' }
if ("$(DockerChecked inspect --format '{{.State.Running}}' $Container)".Trim() -ne 'false') { throw 'Recovery container must be stopped initially' }
if ("$(DockerChecked inspect --format '{{len .NetworkSettings.Networks}}' $Container)".Trim() -ne '0') { throw 'Recovery container is not isolated' }
$Started=$false
try {
    DockerChecked start $Container | Out-Null
    $Started=$true
    if ("$(DockerChecked inspect --format '{{len .NetworkSettings.Networks}}' $Container)".Trim() -ne '0') { throw 'Recovery network isolation failed' }
    $Ready=$false
    for($i=0;$i -lt 30;$i++){
        & docker exec $Container pg_isready -q -U postgres -d postgres
        if($LASTEXITCODE -eq 0){$Ready=$true;break}
        Start-Sleep -Seconds 1
    }
    if(!$Ready){throw 'Local database did not start'}
    $Cron=DockerChecked exec $Container psql -X -U postgres -d postgres -Atc 'SHOW cron.launch_active_jobs;'
    if("$Cron".Trim() -ne 'off'){throw 'Scheduled jobs are not disabled'}
    foreach($Check in $Checks){
        $File=Join-Path $Repo "docs\release-review\$Check"
        DockerChecked cp $File "${Container}:/tmp/$Check" | Out-Null
        DockerChecked exec $Container psql -X -U postgres -d postgres -v ON_ERROR_STOP=1 -f "/tmp/$Check"
        Write-Host "PASS: $Check"
    }
    Write-Host 'PASS: exact read-only restored snapshot permission checks'
}
finally{
    if($Started){ & docker stop $Container | Out-Null }
}
