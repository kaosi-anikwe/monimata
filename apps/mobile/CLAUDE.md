# MoniMata mobile app

The app is being rebuilt from scratch against the Figma redesign (file `2KHwoRpRqLjea5NiwTlv6l`, page "Ploished screens"), shipping as 0.9.0. The project shell is kept (Expo config, EAS, Metro, assets, identifiers); the UI and data code are replaced. Every design feature ships in 0.9.0.

- **Vocabulary:** name things with the terms in the root `GLOSSARY.md`, in code, UI copy and commits. Where the API uses a different name (e.g. `tbb`), convert it at the API layer.
- **Decisions:** read `docs/adr/` before changing how data flows, how platform UI is built, or what may import what.
- **Design inventory:** read `docs/figma-audit.md` before building a screen or a `src/ui` component. It maps every building block to its layer and lists what each feature needs from the API.

## Rebuild progress

Update this list as each step lands.

1. [x] Decision records, glossary, this file
2. [x] Figma audit: tag every component as native control, native navigation, or branded custom
3. [ ] Shell: tag `mobile-v1-archive`, delete legacy code, upgrade the Expo SDK in place, development build running on iOS and Android
4. [ ] Tokens and the `/dev/ui-gallery` screen
5. [ ] Data layer: API client, auth store, encrypted cache, query keys
6. [ ] API foundations: Plan entity and membership (ADR 0005), activity double-count fix, sync removal
7. [ ] Features in order, each with its own API routes: auth, Plan, Transactions, Accounts, Reflect, Profile / Settings / Help, onboarding questionnaire, MoniMata Together and multiple plans, linked bank accounts, subscriptions

## Legacy code

Until step 3, the v1 app lives in `app/`, `components/`, `hooks/`, `lib/`, `store/`, `services/`, `database/`, `types/`, `utils/`. After step 3 it exists only at the tag `mobile-v1-archive`, checked out read-only at `../monimata-v1`. New code goes in `src/`. Treat v1 as reference: port a piece of logic deliberately, into its new home, with tests.

## Layout

```
src/
├── app/        # Expo Router routes only: each file renders a screen from src/features
├── ui/         # Design system: tokens/, primitives/, patterns/, public index.ts
├── features/   # One folder per domain: screens/, components/, hooks/, api/
└── lib/        # Cross-cutting: API client, query client, storage, Sentry
```

Imports flow `app → features → ui / lib`. Only `src/ui` touches `@expo/ui` or has per-platform files (ADR 0004). A component starts in its feature and moves to `src/ui/patterns` once two or three features use it.

## Building a `src/ui` component

Take the first rung that fits the Figma component:

1. **Universal `@expo/ui`** when it covers the control and accepts the brand tokens.
2. **Platform split**: a shared `Component.types.ts` contract with `.ios.tsx` and `.android.tsx` implementations, when the platforms need different idioms (ADR 0003).
3. **Custom React Native** (`Pressable`/`View`/`Text`, Reanimated, `expo-haptics`) when the design is heavily branded and a native control would fight it.

Wrap a group of related native controls (a form section, a settings list) in a single `<Host>`. Repeating rows in long lists are React Native views; a `<Host>` there is reserved for the interactive control or overlay a row opens.

Styling reads from `src/ui/tokens`, so every colour, size and spacing value has a token name. Tokens start from the Figma "MoniMata Brand" variables plus the values the screens actually use. Figma has light mode only; the dark set is ours to design, keeping the brand greens and meeting contrast. Text uses Manrope on both platforms. Icons go through `<Icon>`, backed by Untitled UI icons; categories show the emoji the user picked; SF Symbols and Material icons appear only inside native menus and sheets.

A component is done when it appears in `/dev/ui-gallery`, has been checked on iOS and Android in light and dark mode and at the largest text size, and has a component test.

## Data and state

- **Server data** lives in React Query, fetched through the typed client generated from the API into `@monimata/shared-types`. Pass every query parameter the screen depends on explicitly.
- **Budget figures** come from the API, never from a calculation in the app (ADR 0002).
- **App state** (session, preferences, selected month, filters) lives in small Zustand stores.
- **Persistence:** the query cache and stores persist to encrypted MMKV, keyed by user and plan (ADR 0005). Reads work offline from the cache; a change made offline fails with a clear message (ADR 0001).
- **Logout or user switch** erases everything belonging to the user. Device settings (theme, welcome screens seen) are kept.
- **Access:** screens ask a single access hook whether a feature is available. It allows everything until subscriptions are built.

## API changes

An API change lands in the same PR as the screen that needs it: the FastAPI route, its pytest test, and regenerated shared types. There are no released clients, so routes and defaults can change freely; raise the API's minimum app version when a change breaks older builds.

## Testing

- Unit tests for stores and data hooks, with MSW serving responses typed from the generated API types.
- A component test for every `src/ui` component.
- Maestro end-to-end flows for log in, assign money, add a transaction and recategorise, added as each flow is built.

## A screen is done when

- it matches its Figma frame (link the node in the PR),
- it is checked on iOS and Android, in light and dark mode, and at the largest text size,
- loading, empty, error and offline states are handled,
- controls have accessibility labels,
- and its hooks and flows have the tests above.

## Workflow

Short-lived feature branches off `main`, one PR each, with typecheck, lint and tests passing in CI.
