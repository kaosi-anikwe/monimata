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

## Checks

```bash
npm run typecheck
npm run lint
npm test
```

## Releases

EAS build profiles are in `eas.json`. Pushing a version tag runs `.github/workflows/mobile-release.yml`; see [docs/RELEASING.md](../../docs/RELEASING.md).
