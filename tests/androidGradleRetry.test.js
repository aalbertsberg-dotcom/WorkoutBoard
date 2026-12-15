import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {spawnSync} from 'node:child_process';

const script=resolve('scripts/run-android-gradle.sh');
function run(t,mode){
 const dir=mkdtempSync(join(tmpdir(),'workset-gradle-retry-'));
 t.after(()=>rmSync(dir,{recursive:true,force:true}));
 writeFileSync(join(dir,'gradlew'),[
  '#!/bin/bash',
  'count=0; if [ -f attempts ]; then count=$(cat attempts); fi',
  'count=$((count+1)); printf "%s" "$count" > attempts',
  'printf "%s\\n" "$@" > args',
  'case "$MOCK_MODE" in',
  '  transient) if [ "$count" -lt 3 ]; then echo "Received status code 429 from server"; exit 7; fi ;;',
  '  persistent) echo "429 Too Many Requests"; exit 8 ;;',
  '  compile) echo "Kotlin compilation error"; exit 9 ;;',
  '  mixed) if [ "$count" -eq 1 ]; then echo "HTTP 429"; exit 7; else echo "Compilation error"; exit 9; fi ;;',
  'esac',
  'echo "BUILD SUCCESSFUL"'
 ].join('\n'));
 writeFileSync(join(dir,'sleep'),'#!/bin/bash\nprintf "%s\\n" "$1" >> waits\n',{mode:0o755});
 const result=spawnSync('bash',[script,'assembleRelease'],{cwd:dir,env:{...process.env,MOCK_MODE:mode,PATH:dir+':'+process.env.PATH},encoding:'utf8',timeout:10000});
 assert.ifError(result.error);
 const read=(name)=>{try{return readFileSync(join(dir,name),'utf8').trim()}catch{return ''}};
 assert.equal(read('args'),'--no-daemon\nassembleRelease');
 return {status:result.status,attempts:Number(read('attempts')),waits:read('waits')};
}
const skip=process.platform==='win32'?'Bash workflow runs on Ubuntu':false;
test('Android Gradle transient 429 retries with backoff then succeeds',{skip},t=>{
 assert.deepEqual(run(t,'transient'),{status:0,attempts:3,waits:'30\n60'});
});
test('Android Gradle persistent 429 remains a failed gate after four attempts',{skip},t=>{
 assert.deepEqual(run(t,'persistent'),{status:8,attempts:4,waits:'30\n60\n120'});
});
test('Android Gradle real compile failure is not retried or ignored',{skip},t=>{
 assert.deepEqual(run(t,'compile'),{status:9,attempts:1,waits:''});
});
test('Android Gradle retry stops if a real failure follows a rate limit',{skip},t=>{
 assert.deepEqual(run(t,'mixed'),{status:9,attempts:2,waits:'30'});
});
