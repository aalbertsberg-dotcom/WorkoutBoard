# WorkSet Android APK updates

The web/PWA and Android APK have different update mechanisms. Web uses
`version.json` and Refresh WorkSet. Android must install a newer signed APK
through Android's installer, with explicit user approval.

## Test APK

The workflow **Build WorkSet Android (testing)** uploads an artifact named
`WorkSet-Android-Test`. It contains exactly one file, `WorkSet.apk`.
An explicit commit changing only the Android build request marker (`.github/android-build-request.txt`) also requests this test workflow; normal web changes do not build an APK.
Debug-signed artifacts may have a different signing certificate on every
GitHub runner. They cannot always replace an installed debug APK.

### Public preview builds (no login needed)
An explicitly requested test build publishes an **Android Preview prerelease**
on the repository's public GitHub Releases page once tests and APK assembly pass.
The file is named **WorkSet.apk** and is visible to anyone, including visitors
who do not have WorkSet or GitHub accounts.
The public landing page at `/WorkoutBoard/android/` prefers the stable
signed release if available; otherwise it links to the newest preview APK.

**Preview APKs are for testing.** They use Android debug signing and may use
a different certificate from other test builds. Installing a newer preview over
an earlier preview may fail; removing an older app may delete any unsynced
local workout data. Sign in, sync and back up data before uninstalling.
Never describe a preview as the stable updateable build.

Sync data before removing an old debug install. Unsynced local entries may
be lost if uninstalling becomes necessary.

## Public Android installation (no WorkSet or GitHub account required)

The public entry point is **https://aalbertsberg-dotcom.github.io/WorkoutBoard/android/**.
It is a static page copied from `public/android/index.html` at deploy time.
The signed-out WorkSet sign-in page links directly to it, and signed-in
Settings also links to it. Anyone can view this page and download
`WorkSet.apk` **once a verified signed GitHub Release is published**.
If no stable APK exists, the page exposes the latest **public preview** APK
when that prerelease finishes publishing. An Actions artifact by itself
is not a reliable public, anonymous distribution mechanism.

Downloading/installing the APK is public; accessing personal WorkSet
training data still requires creating an account or signing in.
Do not publish debug APKs or rotating debug signatures as the stable app.

## Stable signed APK channel — one-time Windows setup

The private Android signing key **must be retained permanently** so future APKs
can update in place. No GitHub connector here can create repository secrets,
so this one-time setup runs on the **owner's Windows computer**.

**Prerequisites:** GitHub CLI (`gh`, signed into the account with repository
Actions/secrets write access) and JDK 21 (`keytool`). Install with
`winget install GitHub.cli` and `winget install Microsoft.OpenJDK.21` if missing,
then reopen PowerShell. Check `gh auth status` and `keytool -help`.

The safe one-time setup script is
[`scripts/setup-android-signing.ps1`](../scripts/setup-android-signing.ps1).
Download/review it locally and run:

```powershell
iwr https://raw.githubusercontent.com/aalbertsberg-dotcom/WorkoutBoard/main/scripts/setup-android-signing.ps1 -OutFile "$env:TEMP\setup-android-signing.ps1"
powershell -NoProfile -ExecutionPolicy Bypass -File "$env:TEMP\setup-android-signing.ps1"
```

The script:
1. Uses an existing private `~/.workset-signing/WorkSet-release.p12` or creates
   one **outside the repository**, never overwriting an existing key.
2. Prompts locally for a strong password (no credentials in command-line flags,
   Git commits, logs or chat), validates the keystore and securely supplies it
   to `gh secret set` over standard input.
3. Configures these four **GitHub Actions secrets**:
   `WORKSET_ANDROID_KEYSTORE_BASE64`,
   `WORKSET_ANDROID_KEYSTORE_PASSWORD`,
   `WORKSET_ANDROID_KEY_ALIAS`, and
   `WORKSET_ANDROID_KEY_PASSWORD`.
4. Requires confirmation that the key **and its password** have been backed up
   off the PC before starting `Publish WorkSet Android (signed release)`.
   Use `-ConfigureOnly` to configure secrets without dispatching a release.

The release workflow checks all secrets; runs tests and the native Android
build, signs with PKCS12, verifies APK signature/package ID/version code,
uploads exactly `WorkSet.apk`, publishes a **public official GitHub Release**
and verifies its SHA-256 digest. It doesn't expose or commit the signing key.
The WorkSet `/WorkoutBoard/android/` page automatically prefers this signed
release over public previews. All users can download without a GitHub/WorkSet
login; personal app data still needs a WorkSet account.

**Never generate a new key after the first official release.** Losing it means
you cannot install updates over previously signed WorkSet APKs.
Keep a secure off-PC copy of the `.p12` and its password. The old
debug-signed preview may require one-time uninstall/reinstall to switch to
the stable certificate; sync workouts and back up first.

A dedicated CI check also runs release packaging with a disposable CI test
key **without publishing that APK**, so permanent signing mechanics can be
tested before the owner's private key is configured.

## Requesting an official signed Android update

After the first stable release, keep the existing private signing key and the
four Actions secrets. **Do not generate a new key** for subsequent versions.

The `Publish WorkSet Android (signed release)` workflow can be started from
GitHub Actions → Run workflow, or by an intentional change to
`.github/android-release-request.txt` on `main`. The request-file trigger
publishes only when that file changes, not on ordinary web commits.

Each signed release increments its Android build code, reuses the same signing
certificate, and publishes exactly one official `WorkSet.apk`. The Android
app's Settings → Check APK updates → Download & install updates in place,
without uninstalling the stable APK. User approval is always required.

**Android Back exit confirmation:** at Today root (no workout or modal
active), Android system Back shows **Exit WorkSet?** with **Stay** and
**Exit WorkSet**. Other tabs go to Today first, drill-in screens navigate
back normally, and workout cancellation has its own protection. Back on
the exit confirmation dismisses it; no data is changed by pressing Stay.

## In-app Android updates

Me → Settings & Account → **Check APK updates** checks the latest published release. If its
Android version code is newer, the button **Download & install** appears.
The updater accepts only the official WorkSet GitHub APK URL, requires the
GitHub-provided SHA-256 digest, verifies the downloaded file, and opens
Android's installer. Android may request "Allow from this source" first.
No silent installation, no automatic deletion of training data.

The old debug APK may require one-time uninstall/reinstall to switch to the
persistent release signature. Sync/backup data first. Thereafter, the same
package ID `com.workset.mobile` and signing key allow in-place updates.

## Native system bar fix and rollback

`scripts/prepare-android-native.mjs` restores native Java/plugin/manifest
changes every time Capacitor generates the Android project. Samsung's
system-navigation inset is measured in native code and applied to the bottom
navigation and content. The web and iPhone layouts are unchanged.

Test Today, Me, Plan, Board, Food, keyboard, three-button system navigation,
gesture navigation, and landscape rotation on an actual Samsung.

For rollback, restore source from the snapshot branch and publish a **newer**
signed Android build; Android does not accept older version codes as updates.
