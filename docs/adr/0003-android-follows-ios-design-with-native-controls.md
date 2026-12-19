# Android uses the iOS-designed branded layouts with native platform controls

The Figma redesign only has iOS screens. Android uses the same branded layouts, and the native controls inside them (switches, pickers, sheets, menus, navigation chrome) render as SwiftUI on iOS and Jetpack Compose / Material 3 on Android. This gives one set of screens to design and maintain while each platform's controls behave the way its users expect. A component gets separate `.ios.tsx` / `.android.tsx` files only when the shared version feels wrong on one platform.

## Considered Options

- **A separate Android design in Figma, built per platform.** Rejected: roughly doubles design and build work for a small team.
- **The iOS look copied exactly on Android.** Rejected: Android users get controls that look and behave unlike the rest of their phone.
