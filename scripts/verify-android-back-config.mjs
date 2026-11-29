#!/usr/bin/env node
// Fail Android builds if Capacitor suppresses the native system Back event.
// This flag previously caused Samsung Back to exit without a confirmation.
import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
for(const target of [
  'capacitor.config.json',
  'android/app/src/main/assets/capacitor.config.json',
]){
  const file=path.join(root,target);
  if(!fs.existsSync(file))throw Error('Missing native Android config: '+target);
  const config=JSON.parse(fs.readFileSync(file,'utf8'));
  if(config.plugins?.App?.disableBackButtonHandler!==false){
    throw Error(target+': App.disableBackButtonHandler must be false for WorkSet system Back and exit confirmation');
  }
}
console.log('Android system Back dispatch enabled in source AND packaged Capacitor configuration.');
