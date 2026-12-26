# Publishing Ludoo v1.0.17 to Google Play Console

Publishing to **Google Play Console does not need the old Google Cloud project**. Play Console hosts
your app; the only thing you upload is a signed Android App Bundle (`.aab`). You keep the exact same
Play listing, package name and closed testers.

| Field | Value |
| :--- | :--- |
| App name | **Ludoo** |
| Package (applicationId) | **`com.ludoo.game`** — must stay identical for updates |
| Version | **`versionCode 19`** / **`versionName "1.0.17"`** |
| SDK levels | `minSdk 24` / `targetSdk 36` |
| Play App Bundle | `ludoo-release.aab` (project root) |
| Test APK | `ludoo-release.apk` (project root, same signing key) |

> Next update after this one: `versionCode 20` / `versionName "1.0.18"`.

---

## 1. About the upload key (important)

Google Play uses **Play App Signing**: Google holds the app-signing key (so existing testers keep
updating seamlessly), while you sign each upload with your **upload key**.

- The original upload key was `ludoo-upload.jks` on the old Antigravity devbox (SHA-256
  `44ae66d5…ed0590c`). If you still have that file and its passwords, you can keep using it.
- Otherwise a **new upload key** was generated locally for you:

| Item | Location |
| :--- | :--- |
| New upload keystore | `keystore/ludoo-upload.jks` (alias `ludoo-upload`, `CN=Ludoo, O=Ludoo Games, C=IN`) |
| Passwords / config | `android/keystore.properties` (both files are git-ignored — never commit or share them) |
| Backup copy | `C:\Users\suhai\Downloads\ludoo-upload-key-BACKUP\` (move this to a password manager / encrypted drive!) |
| New upload certificate (public) | SHA-256 `9F:55:96:E3:89:07:E2:DE:32:F1:6B:E6:D1:13:10:18:37:48:DE:3B:BB:84:42:20:FE:54:90:B9:72:D5:4D:A1` |
| Certificate PEM (for the reset form) | `C:\Users\suhai\Downloads\ludoo-upload-key-BACKUP\upload_certificate.pem` |

### If you use the new key, reset the upload key first (one-time)

1. Sign in to [Play Console](https://play.google.com/console) with the Google account that owns **Ludoo**.
2. **Ludoo → Test and release → Setup → App integrity** (older UI: *Release → Setup → App signing*).
3. Under **Play App Signing → Upload key certificate**, choose **Request upload key reset**
   (or *Change upload key*).
4. Choose **Upload a new key** and upload `upload_certificate.pem` from the backup folder.
5. Wait for Google's confirmation (usually minutes to ~2 business days). Existing testers and the
   app-signing key are **not** affected.
6. After the reset is active, upload the new `.aab` (below).

> Alternative if you cannot reset the upload key: publish under a new package id — not recommended,
> because you would lose the current closed-testing progress and testers.

---

## 2. Point the Android app at your backend before building (recommended)

The `.aab` in the project root was built pointing at the current live backend
(`https://ludooo.cloud.run`) so it works online immediately. Once your own Ludoo server is online
(see [`DEPLOY_HOSTING.md`](./DEPLOY_HOSTING.md)), rebuild with your URL so the app no longer depends
on the old hosting:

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
4. Release name: `1.0.17 (19)`; release notes, e.g.:
   > New in 1.0.17: resume unfinished offline matches, Smart Move Hints coach, XP / Level / Tier
   > progression with 14 achievements, Victory XP rewards, smoother animations, native haptics,
   > faster match endings, new quick reactions.
5. **Next → Save → Review release → Start rollout to Closed testing**.
6. Install the update from the Play testing link on a test device and check:
   - Home screen, vs AI match, Profile (Level card + achievements), Victory XP screen.
   - Online Quick Match with a second device/tester, Friends room code.
7. When the closed test looks good: **Test and release → Production → Create new release**, pick the
   same bundle (or promote the closed release) and roll out.

---

## 4. Store listing / policy items that must stay valid

- **Privacy policy URL**: must be publicly reachable. Your new server serves it at
  `https://<your-host>/privacy` (and `/terms`). The existing `https://ludooo.cloud.run/privacy`
  remains live as a fallback until you update the listing.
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
