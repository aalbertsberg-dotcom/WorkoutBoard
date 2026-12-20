# WorkSet development dependency security review (Issue #148)

Candidate release: 2.16.33. Reviewed December 20, 2026.

Baseline audit (main, run 50679386318): production zero; full dependency tree four advisories: Vite critical, esbuild moderate, sharp high, tar high.

| Package | Baseline | Candidate | Reason |
| --- | --- | --- | --- |
| vite | 5.4.21 | 6.4.6 | Patched 6.x branch; GHSA-p4f5-76q4-ffq7 and related development-server advisories. Retain compatible React plugin. |
| esbuild | 0.21.5 | 0.25.12 | Resolved through Vite; GHSA-67mh-4wv8-2f99. |
| sharp | 0.34.5 | 0.35.6 | Patched native image library chain; GHSA-f88m-g3jw-g9cj, GHSA-rgj7-g3m4-5g8c, GHSA-wq5f-xc86-pv6w. |
| tar | 7.5.24 | 8.0.2 | Patched archive library; includes GHSA-7c32-79xj-j3jp and other tar 7.x advisories. Override only under @capacitor/cli; outside its original declared tar range, requiring native compile verification. |

Node 22 retained in CI; tar 8 requires Node 22 or later. Keep Capacitor 7.6.10, all production dependencies, React plugin, and existing runtime/config unchanged. No forced npm audit fix. Actual npm-generated package.json and package-lock.json from read-only CI resolver run 50686615393 (Node 22, npm install --package-lock-only --ignore-scripts --no-audit --no-fund, then npm ci --ignore-scripts --no-audit --no-fund). Both production and full candidate audits returned zero vulnerabilities. Comparison found no changed non-development lockfile entries other than root version metadata. The temporary resolver workflow is removed from the final PR diff.

Verification: require committed-lock npm ci, production and full npm audit, regression/build checks, mobile/desktop browser smoke, native Android/iOS compatibility and Android Keystore validation. Verify same-commit production deployment and signed APK before marking the release ready. Candidate audit evidence is not a replacement for final committed-lock checks.

No changes to workout logging, sync, GPS, OCR, Auth, deletion gates, email, Simple View, secrets, production data or TestFlight request. Do not enable account deletion, admin deletion or automatic guest cleanup. No dependency warnings hidden or waived.
