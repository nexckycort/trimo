# Releases

Each merge to `main` that touches the app triggers [`mobile-release.yml`](../.github/workflows/mobile-release.yml). One run holds the release lock through upload and tagging. The latest pending merge replaces earlier pending runs. Android and iOS can ship differently in the same run. In a mixed release, the OTA uses the next patch number of the existing release and the store build uses the next native number. The OTA is published by its own job, `Publish OTA`: if it fails, no OTA is recorded and the other platform’s build still continues.

- **OTA update** when that platform’s store already has a build with the current native fingerprint. The app looks for it on every cold start without delaying the launch, downloads it in the background and applies it on the next start. Once it is downloaded, the home screen offers to restart. Returning to the home screen checks again at most once an hour.
- **Store build** otherwise: `eas build --local` on a GitHub runner (`ubuntu-latest` for Android, `xcode-27` for iOS), then the upload runs from GitHub too, because `eas submit` waits in Expo's free-tier queue for over an hour: a separate job ([`play-upload.yml`](../.github/workflows/play-upload.yml)), which runs no dependency code, sends the AAB to the Play internal and production tracks in one edit, with short-lived credentials from Google Workload Identity Federation (pool `github-actions` in the `vornway` Google Cloud project, which only trusts listed repositories), and `xcrun altool` sends the IPA to TestFlight.

Tags record what shipped: `mobile/vM.N.O` numbers releases (builds bump `N`, OTAs bump `O`), and `mobile-android-build/<fingerprint>` / `mobile-ios-build/<fingerprint>` record which fingerprints reached each store.

The stores see the `version` in `apps/mobile/app.config.ts`, not the tag. The build number increases automatically (`autoIncrement` in `eas.json`). Once Apple approves a store version, raise the store version before the next TestFlight upload. Increasing the build number alone will fail validation. A new version requires review before it can reach the App Store.

Internal testers get a build at once. Production gets it after Google's review; a newer build replaces one still in review. The release is named after the store version, since the tag is internal.

To force a build or an OTA: `gh workflow run mobile-release.yml --ref main -f mode=build` (or `mode=update`). Add `-f platform=ios` or `-f platform=android` to ship only one store.

To test a build before production, add `-f play-track=internal`: the AAB reaches only Play's internal testers (TestFlight never goes further by itself). Promote it from the Play Console afterwards. A merge that needs a store build always goes to production, so disable the workflow while merging what you want to test (`gh workflow disable mobile-release.yml`), then enable it and dispatch the build.

## Store listings

The listing texts live in `apps/mobile/store`, one folder per language, and are pasted by hand into App Store Connect and the Play Console:

- `google-play/`: `title` (30 characters), `short-description` (80) and `full-description` (4,000). Google indexes the three, and rejects promotional words such as "free" or "no ads" in the title and the short description. `whats-new` (500) is the only file the pipeline sends itself: `play-upload.yml` attaches it to every release as its notes, so update it with each store version.
- `app-store/`: `name` and `subtitle` (30 each), `keywords` (100, comma-separated, no spaces after commas), `promotional-text` (170) and `description` (4,000). Apple searches the name, subtitle and keywords, so a word in one of them is wasted in another. Latin American storefronts read `es-MX` and `en-GB`; the United States reads `en-US` and `es-MX`. The description must not name other platforms or apps.

The promotional text changes at any time; every other App Store field needs a new version and its review. Only describe features that the published build has.

## Turning on iOS

iOS builds run only while the `IOS_RELEASE` repository variable is `true`, so an incomplete Apple setup never blocks Android releases.

The build signs with local credentials (`credentialsSource: local` in `eas.json`) that the workflow writes from repository secrets, and `altool` uploads with the App Store Connect API key. Nothing Apple-related is stored in EAS.

| Secret                                  | What it is                                                                                                            |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `ASC_API_KEY_P8`                        | App Store Connect API key (`.p8`), **App Manager** role. Its Key ID and Issuer ID are in the `build-ios` job's `env`. |
| `IOS_DIST_P12`, `IOS_DIST_P12_PASSWORD` | Apple Distribution certificate and its private key, base64.                                                           |
| `IOS_PROVISIONING_PROFILE`              | App Store provisioning profile for `com.vornway.trimo`, base64.                                                       |

The certificate and the profile expire after a year. To create them (and the bundle ID, the first time), with the `.p8` at hand and `gh` logged in as a repo admin:

```sh
ASC_KEY_ID=Z7X6WNCFJU ASC_ISSUER_ID=d27ac9dc-a627-4efe-9408-d523839c59af ASC_API_KEY_PATH=AuthKey.p8 \
  bun scripts/release/ios-credentials.ts
```

The app itself must exist in App Store Connect (My Apps → New App, bundle ID `com.vornway.trimo`): Apple's API can't create apps.

To ship the first build:

```sh
gh variable set IOS_RELEASE --body true
gh workflow run mobile-release.yml --ref main -f mode=build
```
