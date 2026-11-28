import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const load = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('public Android download is a standalone no-login page', () => {
  const page = load('public/android/index.html');
  assert.match(page, /WorkSet for Android/);
  assert.match(page, /api\.github\.com\/repos\/aalbertsberg-dotcom\/WorkoutBoard\/releases\/latest/);
  assert.match(page, /releases\/download\//);
  assert.match(page, /sha256:/);
  assert.match(page, /WorkSet\.apk/);
  assert.doesNotMatch(page, /supabase\.auth|signInWithPassword|window\.location\.replace\(['"]\/login/i);
});

test('logged-out sign in screen exposes the public Android download', () => {
  const app = load('src/App.jsx');
  assert.match(app, /function AuthScreen\(\)/);
  assert.match(app, /auth-android-download/);
  assert.match(app, /href=\{import\.meta\.env\.BASE_URL\+'android\/'\}/);
});

test('logged-in web Settings points to the same public download page', () => {
  const appControls = load('src/productFeatures.jsx');
  assert.match(appControls, /Public Android download page/);
  assert.match(appControls, /href=\{import\.meta\.env\.BASE_URL\+'android\/'\}/);
});
