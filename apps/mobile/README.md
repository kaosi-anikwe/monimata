# MoniMata — Mobile App

Expo client for [MoniMata](../../README.md), a zero-based budgeting app for Nigerians. Bundle ID `ng.monimata` on iOS and Android.

The app is being rebuilt from scratch against the Figma redesign and ships as **0.9.0**. Progress, layout and working rules are in [CLAUDE.md](./CLAUDE.md); the design inventory is in [docs/figma-audit.md](./docs/figma-audit.md); decisions are in [docs/adr](../../docs/adr). The v1 app (0.8.0) is kept at the git tag `mobile-v1-archive`.

## Stack

Expo SDK 58 with Expo Router, `@expo/ui` (SwiftUI on iOS, Jetpack Compose on Android), React Native Reanimated, Sentry, and Manrope (bundled in `assets/fonts`, OFL-1.1). Server data will use TanStack Query against the typed client in `@monimata/shared-types`.

## Running locally

The app uses native modules, so it runs in a development build, not Expo Go.

1. From the repo root: `npm install`.
2. Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL`.
3. Install a development build on a device or simulator, either built locally (`npm run android` / `npm run ios`, which need the Android SDK or Xcode) or with EAS (`eas build --profile development`).
4. Start Metro: `npm start`.

### Testing on iOS with iDroid

[iDroid](https://github.com/tiann/iDroid) runs iOS as an app on an Android phone. It installs unsigned device builds, so this needs neither a Mac nor an Apple account. Simulator builds don't run in it.

1. From `apps/mobile`, build the app: `eas build -p ios --profile development-unsigned`. Download the IPA from the build page and install it in iDroid.
2. On Android 17 and later, turn on iDroid's **Settings → Hardware and permissions → Local network**. Without it, the phone's browser can reach your computer but iDroid can't.
3. In `.env`, set `EXPO_PUBLIC_API_URL` and `EXPO_PUBLIC_CONSOLE_URL` to your computer's address on the network it shares with the phone, then start Metro with `npm start -- --clear`. Do this again whenever the address changes.
4. In the app's launcher, enter `http://<your computer's address>:8081`. If it doesn't connect, open `/status` at that address in Safari inside iDroid; it should say `packager-status:running`.

Build again only after a native change, such as a new native package, an Expo upgrade or an app config change. Other changes reach the installed app through Metro.

## Checks

```bash
npm run typecheck
npm run lint
npm test
```

## Push notifications on Android

Expo sends pushes to Android phones through Firebase, so our Expo project needs a key from ours. Without it, a phone still registers but no push arrives. It's a one-time set-up, needed again only for a new Firebase or Expo project:

1. In the [Firebase console](https://console.firebase.google.com/), add an Android app called `ng.monimata` and save its `google-services.json` in this folder. It holds no secrets.
2. Under **Project settings → Service accounts**, generate a new private key. **Never commit this file.**
3. Upload the key with `eas credentials --platform android`, as Expo's [guide](https://docs.expo.dev/push-notifications/fcm-credentials/) shows.
4. Send yourself a test from [expo.dev/notifications](https://expo.dev/notifications).

## Releases

EAS build profiles are in `eas.json`. Pushing a version tag runs `.github/workflows/mobile-release.yml`; see [docs/RELEASING.md](../../docs/RELEASING.md).
