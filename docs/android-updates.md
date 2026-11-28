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

## Stable signed APK channel

Use the workflow **Publish WorkSet Android (signed release)**. Keep the same
Android signing key forever; never place it in GitHub source or this chat.

Configure these four repository Actions secrets:
- `WORKSET_ANDROID_KEYSTORE_BASE64` — JKS keystore Base64
- `WORKSET_ANDROID_KEYSTORE_PASSWORD` — keystore password
- `WORKSET_ANDROID_KEY_ALIAS` — alias
- `WORKSET_ANDROID_KEY_PASSWORD` — private key password

Generate a signing key on your own PC using Java's `keytool`:

    keytool -genkeypair -v -keystore WorkSet-release.jks -alias workset -keyalg RSA -keysize 3072 -validity 10000

Encode locally with PowerShell, then paste the output only into the GitHub
secret input:

    [Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\Secure\WorkSet-release.jks"))

Keep a secure backup of the original key and both passwords. The workflow
refuses to publish unless all secrets are configured. It creates a signed,
verified GitHub Release with exactly one APK asset: `WorkSet.apk`.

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
