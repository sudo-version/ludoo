# Publishing Ludoo v1.0.18 to Google Play Console

Publishing to **Google Play Console does not need the old Google Cloud project**. Play Console hosts
your app; the only thing you upload is a signed Android App Bundle (`.aab`). You keep the exact same
Play listing, package name and closed testers.

| Field | Value |
| :--- | :--- |
| App name | **Ludoo** |
| Package (applicationId) | **`com.ludoo.game`** — must stay identical for updates |
| Version | **`versionCode 20`** / **`versionName "1.0.18"`** |
| SDK levels | `minSdk 24` / `targetSdk 36` |
| Play App Bundle | `ludoo-release.aab` (project root) |
| Test APK | `ludoo-release.apk` (project root, same signing key) |

> Next update after this one: `versionCode 21` / `versionName "1.0.19"`.

---

## 1. Upload key — original devbox key (no reset needed)

Google Play uses **Play App Signing**: Google holds the app-signing key (so existing testers keep
updating seamlessly), while you sign each upload with your **upload key**.

The `ludoo-release.aab` / `ludoo-release.apk` in this folder are signed with the **original upload
key from the Antigravity devbox** — the same key already registered on the Play listing, so you can
upload directly and **no upload-key reset is required**.

| Item | Value |
| :--- | :--- |
| Key alias | `ludoo-upload` |
| Certificate DN | `CN=Ludoo, O=Ludoo Games, C=IN` |
| Certificate SHA-256 | `44:AE:66:D5:68:90:C2:21:19:58:06:B9:1A:58:A3:84:9A:92:8A:88:9C:49:0B:94:5E:A0:31:CA:8E:D0:59:0C` |
| Keystore (project) | `keystore/ludoo-upload-original.jks` |
| Credentials (project) | `android/keystore.properties` (git-ignored — never commit or share) |
| Backup copy | `C:\Users\suhai\Downloads\ludoo-upload-key-BACKUP\original-devbox-key\` (move to a password manager / encrypted drive) |

> A spare replacement key was generated earlier (`keystore/ludoo-upload.jks`, SHA-256 `9F:55:96:…:4D:A1`)
> and lives only in the backup folder. It is **not** needed while the original key is available; using
> it would require a Play Console upload-key reset.

---

## 2. Backend URL baked into the app

The `.aab` in the project root is built against the live Ludoo backend on Render:
**`https://ludoo-9mss.onrender.com`** (see `README.md`). It works online immediately, and all offline
modes work without any network. If you later deploy to a different URL, rebuild with it:

```bash
# from the project root
VITE_SERVER_URL=https://your-ludoo-host.example.com npm run build
npx cap sync android
cd android && ./gradlew bundleRelease assembleRelease --no-daemon --init-script mirror.init.gradle
```

(Remove `--init-script mirror.init.gradle` on a normal network. JDK 21 is required by Capacitor 7.6.)

Outputs (copy to project root):
```bash
cp android/app/build/outputs/bundle/release/app-release.aab ludoo-release.aab
cp android/app/build/outputs/apk/release/app-release.apk ludoo-release.apk
```

The app works offline (vs AI, Pass & Play, Quantum) even if the backend is unreachable.

---

## 3. Upload to Play Console (Closed testing → Production)

1. Play Console → **Ludoo → Test and release → Testing → Closed testing**.
2. **Create new release** (or *New release* on your closed track).
3. Accept Play App Signing if prompted → **Upload** `ludoo-release.aab`.
   - If Play rejects it with *"Your upload key doesn't match…"*, complete the upload key reset in Step 1 first.
4. Release name: `1.0.18 (20)`; release notes, e.g.:
   > New in 1.0.18: a gorgeous high-end Ludo board, premium dice skins, coins + daily bonus,
   > 3-player online matchmaking, landing/capture effects and extra security hardening.
   > (Includes everything from 1.0.17: offline match resume, Smart Move Hints, XP/Level tiers,
   > 14 achievements, faster match endings and new reactions.)
5. **Next → Save → Review release → Start rollout to Closed testing**.
6. Install the update from the Play testing link on a test device and check:
   - Home screen, vs AI match, Profile (Level card + achievements), Victory XP screen.
   - Online Quick Match with a second device/tester, Friends room code.
7. When the closed test looks good: **Test and release → Production → Create new release**, pick the
   same bundle (or promote the closed release) and roll out.

---

## 4. Store listing / policy items that must stay valid

- **Privacy policy URL**: must be publicly reachable. The live server serves it at
  **`https://ludoo-9mss.onrender.com/privacy`** (and `/terms`). The existing
  `https://ludooo.cloud.run/privacy` also remains live as a fallback until you update the listing.
- **Data safety**: unchanged — username + anonymous random player token (for username lock and
  reconnects), local-only stats, no ads, no third-party analytics/tracking. Declare no data
  collection/sharing beyond what is already declared in your closed-testing form.
- **App access**: no login required (no credentials to provide).
- **Ads / IAP**: none.
- **Screenshots**: optional, but nice to refresh with the new Profile progression & Victory screens
  (390×844 taken at `C:\Users\suhai\AppData\Local\Temp\opencode\qa\shots\` during QA are temporary;
  capture fresh ones from the release APK or web app).

---

## 5. Backups & future builds

- Back up `keystore/ludoo-upload.jks` **and** the passwords from `android/keystore.properties`.
  Keep using the same upload key for every future update (or repeat the upload-key reset).
- For each new version: bump `versionCode` / `versionName` in `android/app/build.gradle`, rebuild
  (`npm run test`, `VITE_SERVER_URL=… npm run build`, `npx cap sync android`,
  `./gradlew bundleRelease`), upload the new `.aab`.
- Verify the signed bundle/APK locally (JDK / Android build-tools):
  ```bash
  jarsigner -verify ludoo-release.aab
  apksigner verify --print-certs ludoo-release.apk
  ```
