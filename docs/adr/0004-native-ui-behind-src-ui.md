# `@expo/ui` and platform-specific UI live only behind `src/ui`

Only `apps/mobile/src/ui` may import `@expo/ui`, `@expo/ui/swift-ui` or `@expo/ui/jetpack-compose`, or contain per-platform component files. Feature code uses the branded components that `src/ui` exports, and lint rules enforce this. `@expo/ui` is still changing between Expo SDK releases, and the Figma design system will change too. With this boundary, replacing a component's implementation (a React Native view swapped for a native control, or a new platform style) is a change in one file, with no edits across dozens of screens.

## Consequences

- `src/ui` never imports from `src/features`. Lint enforces this direction too.
- A component used by only one feature lives with that feature, and moves into `src/ui` once two or three features use it.
