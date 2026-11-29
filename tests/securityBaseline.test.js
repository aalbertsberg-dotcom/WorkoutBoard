import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {join} from 'node:path';

const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
const filesIn = (dir) => readdirSync(new URL('../'+dir,import.meta.url),{withFileTypes:true})
  .flatMap(entry=>entry.isDirectory()
    ? filesIn(dir+entry.name+'/')
    : /\\.(?:jsx?|tsx?)$/.test(entry.name)?[dir+entry.name]:[]);

test('frontend uses a Supabase publishable key, never a privileged service-role key',()=>{
  const client=read('src/supabase.js');
  assert.match(client,/VITE_SUPABASE_PUBLISHABLE_KEY/);
  assert.doesNotMatch(client,/SERVICE_ROLE_KEY|sb_secret_/i);
  for(const name of filesIn('src/')){
    const source=read(name);
    assert.doesNotMatch(source,/VITE_SUPABASE_SERVICE_ROLE_KEY|SUPABASE_SERVICE_ROLE_KEY|sb_secret_[a-z0-9]+/i,
      'Never ship Supabase admin secrets in browser source: '+name);
  }
});

test('offline session mirror never stores credentials or authentication tokens',()=>{
  const source=read('src/offline.js');
  const start=source.indexOf('export function saveOfflineSession(session)');
  const end=source.indexOf('export const readOfflineSession',start);
  assert.ok(start>=0&&end>start,'Expected cached offline profile function');
  const saved=source.slice(start,end);
  assert.match(saved,/user\.id/);
  assert.doesNotMatch(saved,/access_token|refresh_token|password|encrypted_password|session\.access_token/i);
});

test('training backup does not export Supabase Auth passwords or sessions',()=>{
  const source=read('src/accountBackup.js');
  const start=source.indexOf('export const ACCOUNT_BACKUP_TABLES=');
  const end=source.indexOf('const isObject=',start);
  assert.ok(start>=0&&end>start);
  const tables=source.slice(start,end);
  assert.doesNotMatch(tables,/auth\.users|auth\.sessions|encrypted_password|user_credentials/i);
  assert.match(tables,/workout_logs/);
  assert.match(tables,/nutrition_entries/);
});
