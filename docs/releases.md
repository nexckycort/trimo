# Releases

Every merge to `main` that touches the app runs [`mobile-release.yml`](../.github/workflows/mobile-release.yml):

- **OTA update** when Play (and TestFlight, once iOS ships) already has a build with the current native fingerprint.
- **Store build** otherwise: `eas build --local` on a GitHub runner (`ubuntu-latest` for Android, `macos-latest` for iOS), then `eas submit` to the Play internal track and to TestFlight.

Tags record what shipped: `mobile/vM.N.O` numbers releases (builds bump `N`, OTAs bump `O`), and `mobile-android-build/<fingerprint>` / `mobile-ios-build/<fingerprint>` record which fingerprints reached each store.

To force a build or an OTA: `gh workflow run mobile-release.yml --ref main -f mode=build` (or `mode=update`).

## Turning on iOS

iOS builds run only while the `IOS_RELEASE` repository variable is `true`, so an incomplete Apple setup never blocks Android releases. One-time setup:

1. Join the Apple Developer Program.
2. In App Store Connect, create an API key (Users and Access → Integrations → App Store Connect API) with the **App Manager** role. Keep the `.p8` file, the Key ID and the Issuer ID.
3. From `apps/mobile`, as an owner of the `vornway` Expo account:
   ```sh
   eas credentials --platform ios
   ```
   - **production → App Store Connect: Manage your API Key**: upload the key and set it for EAS Submit.
   - **production → Build Credentials: set up all the required credentials**: EAS creates the distribution certificate, the provisioning profile and the `com.vornway.trimo` bundle ID.
4. Create the app in App Store Connect (My Apps → New App) with the `com.vornway.trimo` bundle ID.
5. Turn the pipeline on and ship the first build:
   ```sh
   gh variable set IOS_RELEASE --body true
   gh workflow run mobile-release.yml --ref main -f mode=build
   ```
