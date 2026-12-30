# Building a Real Installable SCAVENGER Android APK

A browser/Node web server cannot create a valid signed Android `.apk` binary without the **Android SDK**, **Gradle**, and your **private signing keystore**.  
SCAVENGER now includes a real **Capacitor + Gradle** GitHub Actions workflow (`.github/workflows/build-apk.yml`) that builds an installable APK with the fixed app ID:

- **App ID (`appId`)**: `com.scavenger.intelligence`
- **Version Code**: Always bump higher than your previous release (e.g. `103` → `104`) so Android performs an in-place update and **keeps all user data**.
- **Signing Keystore**: Store your private `.jks` keystore in GitHub Secrets—never commit it to code.

## One-time setup: Keep the same signing key across updates

On a computer (once), create your private release keystore:

```bash
keytool -genkey -v -keystore scavenger-release.jks \
  -keyalg RSA -keysize 2048 -validity 10000 -alias scavenger
```

Encode it as base64:

```bash
base64 -w 0 scavenger-release.jks
```

In your GitHub repository go to **Settings → Secrets and variables → Actions → New repository secret** and add:

1. `ANDROID_KEYSTORE_BASE64` — the base64 text from above
2. `ANDROID_KEYSTORE_PASSWORD` — your keystore password
3. `ANDROID_KEY_ALIAS` — `scavenger`
4. `ANDROID_KEY_PASSWORD` — your key password

Keep a safe offline backup of `scavenger-release.jks`. Losing it means Android will refuse future in-place updates.

## Every release (from your phone or computer)

1. Commit the updated `web/index.html` (from **Download Build Kit (.zip)** or **Download Standalone index.html**) — or push the repo itself.
2. Open the **Actions** tab on GitHub → run **Build SCAVENGER Installable Android APK**.
3. When the green checkmark finishes, scroll to **Artifacts** and download **`SCAVENGER-signed-release-APK`** (or `SCAVENGER-debug-only-APK` if secrets are not configured yet).
4. Open the downloaded `.apk` on your Android phone and tap **Update**.

## Important note on Nearby Chat

Real offline phone-to-phone **Bluetooth / Wi-Fi Direct** requires a native Android Capacitor plugin (Kotlin/Java) and permissions in `AndroidManifest.xml`, followed by testing on two physical Android 13 phones in Airplane Mode with Bluetooth and Wi-Fi re-enabled. The web build currently supports **same-browser tab testing only** and clearly states that native radio transport is not active yet.
