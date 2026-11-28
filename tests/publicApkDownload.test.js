import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const load = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');

test('public Android download is a standalone no-login page', () => {
  const page = load('public/android/index.html');
  assert.match(page, /WorkSet for Android/);
  assert.match(page, /api\.github\.com\/repos\/aalbertsberg-dotcom\/WorkoutBoard\/releases/);
  assert.match(page, /apiRoot \+ '\/latest'/);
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
  assert.match(appControls, /Download Android App \(\.apk\)/);
  assert.match(appControls, /href=\{import\.meta\.env\.BASE_URL\+'android\/'\}/);
});

test('public fallback is clearly marked preview and warns before uninstalling', () => {
  const page = load('public/android/index.html');
  assert.match(page, /android-preview-v/);
  assert.match(page, /per_page=20/);
  assert.match(page, /Download WorkSet\.apk \(Preview\)/);
  assert.match(page, /future APK updates may require uninstalling/);
  assert.match(page, /validAsset\(latest, false\)/);
});

test('preview APK is publicly published only after the Android build succeeds', () => {
  const workflow = load('.github/workflows/android-debug.yml');
  assert.match(workflow, /assembleDebug/);
  assert.match(workflow, /gh release create "\$TAG" WorkSet\.apk --prerelease/);
  assert.match(workflow, /contents: write/);
});
