# MoniMata mobile app

The app is being rebuilt from scratch, shipping as 0.9.0: every screen of the Figma redesign (file `2KHwoRpRqLjea5NiwTlv6l`, page "Ploished screens") and the flows it implies, plus every legacy feature that still fits. Figma guides layout and the design system; it isn't a blueprint of every flow. The project shell is kept (Expo config, EAS, Metro, assets, identifiers); the UI and data code are replaced.

MoniMata budgets the YNAB way but works differently, for the Nigerian market: transactions arrive on their own (bank alert emails forwarded from Gmail, receipt and statement uploads), auto-categorisation predicts their category, and the user confirms it in Review. The app keeps the user on track through Nudges even when it isn't opened. Accounts are savings, current and cash; there are no Payees, loans or open-banking links.

- **Vocabulary:** name things with the terms in the root `GLOSSARY.md`, in code, UI copy and commits. Where the API uses a different name (e.g. `tbb`), convert it at the API layer.
- **Decisions:** read `docs/adr/` before changing how data flows, how platform UI is built, or what may import what.
- **Roadmap:** the team's own notes are in the private `monimata-admin` repo, in `docs/product`. Read `roadmap.md` there before starting a step: its screens, its API work and its open decisions. This repo is public: plans, store setup and other internal documents don't go in it.
- **Design inventory:** read `docs/figma-audit.md` before building a screen or a `src/ui` component. It maps every building block to its layer and lists what each feature needs from the API.

## Rebuild progress

Update this list as each step lands.

1. [x] Decision records, glossary, this file
2. [x] Figma audit: tag every component as native control, native navigation, or branded custom
3. [x] Shell: tag `mobile-v1-archive`, delete legacy code, upgrade the Expo SDK in place, development build running on Android (iOS device build waits on Apple account recovery; the iOS simulator build compiles)
4. [x] Tokens, theme, `Text` / `Icon` / `Switch`, lint boundaries and the `/dev/ui-gallery` screen
   - [x] 4b. Foundation components from `docs/figma-audit.md`: primitives (Button, TextField, Chip, SegmentedPill, Amount, progress, Avatar, Card and others) and patterns (ListGroup / ListRow, ChipGroup, EmptyState, Sheet on `@expo/ui` BottomSheet)
5. [x] Data layer: API client, auth store, encrypted cache, query keys, `/dev/data` screen
6. [x] API foundations: Plan entity and membership (ADR 0005), activity double-count fix, sync removal
   - [x] 6a. Remove `/sync`; recurring transactions come from a daily job and the recurring-rule routes
   - [x] 6b. Budget figures calculated on read: Activity from transactions, Available month by month, YNAB's Ready to Assign
   - [x] 6c. Plan entity and membership: routes under `/plans/{plan_id}`, the API creates plans, the auth hub stops seeding categories
7. [ ] Features, each with its own API routes, in the roadmap's order
   - [x] 7a. Auth hub: Google and Apple sign-in, generated usernames, password rules (monimata-admin#3)
   - [x] 7b. Onboarding stage and motion: native splash, Welcome, intro, Sign in, Forgot password
   - [x] 7c. Questionnaire, plan template, building and preview, Create account with email verification
   - [x] 7d. Paywall and plan currency (on Android; the Samsung, iOS and real store products are still to check)
   - [x] 7e. App shell and a read-only Plan: native tabs, header, Ready to Assign, month picker, category groups, rings or bars (Q85), hide amounts
   - [x] 7f. Nudges: the Nudges page from the bell, Nudges and Updates, nudge settings, push notifications (Q88–Q97)
   - [x] 7g. Moving money: Assign, move money, cover overspending, the history of moves, undo and redo (Q100–Q105)
   - [x] 7h. Categories: create, rename, hide and delete categories and groups, Edit plan and reorder, snooze, filter views, income sources (Q107–Q116)
   - [x] 7i. Targets and Spotlight: every target type, category detail, Top Priorities, Needs attention, Everyday Spendings (Q117–Q127)
   - [x] 7j. Accounts: savings, current and cash accounts, bank logos, account detail, reconcile, close, net worth (Q182–Q189)
   - [x] 7k. Bank alerts: Set up bank alerts and the filter file, each account's alert status, alerts waiting for an account, tidied descriptions (Q190–Q206)
   - [x] 7k2. Statements: upload, Start Date in place of Clean Cut, duplicate matching, locked values, adjustments that give way to a statement (Q207–Q220)
   - [x] 7l. Transactions: the + button, add, edit, split and transfers, transaction detail, All transactions, live updates (Q221–Q231)
   - [x] 7l2. Repeating transactions, adding offline, reports of misread alerts to the admin console (Q232–Q234)
   - [x] UI fixes: the Transactions tab, Material lists for transactions and nudges, date and time, the + only over the tab bar, the gauge and the amount card (Q235–Q240); then the same contained rows in every other grouped list (Q241), a fade under the clock on the tabs, and the snackbar fading in above the + (Q242–Q243)
   - [x] Sign-ins: one per device, 90 days, and pushes that end with them (Q244–Q245)
   - [x] iOS polish: sheets that scroll, header buttons that are the platform's own, the segmented control in lime glass, plain lists on sheets (Q246–Q247)
   - [x] Smoother scrolling: a wait before a row shows as pressed, no corner masks on iOS, `FlashList` for Transactions (Q248)
   - [x] 7m. Review: grouped review, the card deck, undo, what waits shown on the tabs, the Plan and Spotlight, categories by kind (Q250–Q256)
   - [x] 7m2. Transaction pushes with actions, the native module that draws them on Android, and the evening nudge to review (Q257–Q262)
   - [x] 7m3. The Streak: days with a review count, quiet days and one free day a week keep it, its celebrations in Review, and its sheet (Q263–Q268)
   - [x] 7m4. Undo in Review's header in place of the snackbar, and Confirm on an iPhone's push with the app closed (Q269–Q271)
   - [x] 7n. AI categorisation with the user's own key: one key, Predictions made by themselves, and the page that says what the provider sees (Q273–Q279)
   - [x] 7o. Receipts that fill in the form, a statement's result on its account, quick actions on the app icon (Q280–Q288)
   - [x] 7o2. Sharing images and PDFs from other apps, without leaving them (Q285, Q289–Q291)
   - [x] 7p. Reflect: one way to count spending and income, the tab, the bar chart, and Spending by category and merchant (Q292–Q298)
   - [x] 7p2. Income and spending, Net worth, Age of money and what repeats (Q292, Q296, Q297, Q301)
   - [x] 7p3. Reflect for new users: sorting their history, pairing old transfers, and uploading statements from there (Q299–Q302)
   - [x] 7q. Profile: personal details, appearance, the app lock, About, and signing out (Q303–Q309)
   - [x] 7q2. Plan settings: name, currency, export, fresh start, deleting a plan (Q310)
   - [x] 7q2b. The Streak on the Plan's header, and the eye on every screen that's mostly amounts (Q320, Q321)
   - [x] 7q3. Deleting an account in the app and on the website, and the privacy policy (Q311–Q313, Q316–Q318)
   - [x] 7q3b. Fake bank alerts: only those the bank signed or the user forwarded count (Q319)
   - [x] 7q4. Help: articles and FAQs from Sanity, with videos (Q314, Q315)
   - [x] 7r. Several plans: the Plans page, opening one, a new plan, and nudges and pushes that open their own (Q322, Q327, Q328)
   - [x] 7r2. MoniMata Together, included in the one subscription: inviting, joining, Members, leaving and handing over (Q322–Q326, Q329, Q330, Q332–Q337)
   - [x] 7r3. Sharing day to day: everyone in the Plan told of a transaction until one of them acts on it, who added and confirmed it, and joint accounts recorded once (Q322, Q331)
   - [x] 7s. Widgets: to review with the Streak, Ready to Assign or a category, Top Priorities, Everyday Spendings and quick capture (Q136, Q342–Q344)
   - [x] 7t. Subscriptions: the page on Profile, changing between monthly and yearly, failed payments and the terms (Q345, Q346)
   - [x] 7u. App updates: the page that asks for one, fixes over the air, and a row on Profile when there's a new version (Q349)
   - [x] 7v. Before the launch, a pull request each (Q355–Q372)
     - [x] The targets form: needed by a weekday or a day of the month, and a sheet that closes once saved
     - [x] Underfunded: YNAB's order, with what repeats, one calculation for the Plan and filling, and targets by a date that ask for the right share
     - [x] Monthly income against Cost to be me, and New category in each group's menu
     - [x] The Streak counts adding and editing transactions, and an empty day only keeps it for someone with working bank alerts
     - [x] Onboarding data: anonymous counts through our API, and no answers kept
     - [x] The store listings: words, privacy forms and pictures
     - [x] Auto-assign, in six ways, each showing what it would do
8. [x] Release 0.9.0 (27 December 2026), then 0.9.1 with 7v (29 December 2026), and 0.9.2

## Waiting on later steps

A control ships in the step that builds what it opens (Q80). Each step ticks off its own lines here, and isn't done while one is open.

- [x] Bell in the Plan header, with an unread dot (7f)
- [x] Category Nudges inside the screens they're about (Q20): on category detail and in Spotlight's Needs attention (7i)
- [x] Transaction Nudges on transaction detail (7l, Q20)
- [x] "+ Assign" in the Plan header (7g)
- [x] Overspent banner on the Plan, opening Overspent categories (7g)
- [x] The Plan's banner shows the most urgent problem: assigned more than there is, then overspent, then underfunded targets, with "N more need attention" opening Spotlight (7i, Q130)
- [x] The Plan's banner and Spotlight's Needs attention add bank alerts that have gone quiet (7k, Q130, Q194)
- [x] They add transactions to review, first of all (7m, Q141)
- [x] A badge on the Transactions tab with how many there are to review (7m, Q240)
- [x] Edit and Filter in the Plan's ⋯ menu (7h); the menu itself and its rings or bars switch are in (Q86)
- [x] Switch plan in the Plan's ⋯ menu, and the plan's name on Profile (7r, Q328)
- [x] "Open a new plan for another currency" on Plan settings, where the currency is fixed (7r, Q173)
- [x] Category detail's transactions row (7l, Q117)
- [x] Spotlight's "Review transactions" card (7m, Q123): the first row of Needs attention instead
- [x] iOS: check that swiping a Review card right doesn't go back, and that swiping from the edge still does (7m)
- [x] Add target and Edit target on Edit plan's rows (7i, Q127); the Everyday Spendings gauge is in Spotlight, not Edit plan (Q124)
- [x] Snooze from category detail, through its Edit category sheet (7i, Q116)
- [x] Categories / Spotlight pill on the Plan (7i)
- [x] Tapping a category row opens category detail (7i)
- [x] Category detail's Assign and Move money tiles open `AssignSheet` with `to` / `from` set, and its "N moves" link opens Recent moves filtered to the category (`useMoves(kind, categoryId)`) (7i)
- [x] The Plan's "Start working with real numbers" card opens Add account (7j)
- [x] Its Watch how it works (7q4)
- [x] The **+** button beside the tab bar, a floating button on Android, for adding a transaction (7l, Q77), in the header off the tabs (Q236)
- [ ] iOS: check transaction pushes, once there's a signed build: the stack by account, and Confirm on a push from Expo (`modules/ios-pushes`, 7m2, Q270). On iDroid, with one the app sent itself, Confirm worked with the app closed and in the background, and the push came back when the API couldn't be reached
- [ ] iOS: check sharing from Photos, Files and WhatsApp, once there's a signed build: the card, and that the app's pass reaches the share extension (`modules/sharing/ios`, 7o2)
- [x] iOS: check the app icon's quick actions with the app closed and open, and that Photos and Files open over the receipt sheet (7o)
- [x] iOS: check the + tab, set apart by its search role, opens the add screen without switching tabs, and the date and time pickers under their fields (Q239)
- [x] iOS: check the fade under the clock on the four tabs, and that iOS 26 doesn't draw its own over it (Q242)
- [ ] iOS: check the app lock with Face ID and with a passcode, once there's a signed build (7q): iDroid has neither. Its cover over an open sheet and on leaving the app is checked
- [ ] iOS: check that pushes stop after signing out, and after a sign-in expires (needs a signed build on an iPhone: iDroid can't receive pushes, Q244)
- [x] iOS: check the reports' filter button and sheet, and a long chart scrolling sideways inside its page (7p, 7p2)
- [x] The Accounts tab (7j)
- [x] The Reflect tab shows only its title (7p)
- [x] Reflect lists what repeats, from `/reports/repeats` (7p2, Q232)
- [x] Sign out on Profile opens `SignOutSheet`, which warns about transactions waiting to be sent (7q, Q233)
- [x] Avatar in the Plan header opens Profile (7q)
- [x] Profile shows the Streak and opens `StreakSheet` (7q, Q267)
- [x] The Streak on the picture in the Plan's header, grey until today counts (7q2b, Q320)
- [x] iOS: check the eye in the headers of the reports and a category's transactions, and that it changes when tapped (7q2b)
- [x] The widget with transactions to review shows the Streak too (7s, Q267)
- [ ] iOS: check the widgets, once there's a signed build: each at its sizes, tapping a row, the new day, and that a push updates them with the app closed (`modules/ios-pushes`, 7s)
- [x] iOS: check the Streak's moment, finish and sheet (7m3)
- [x] "Set up alerts" on Account added and in account detail's ⋯ menu, and each account's alert status (7k)
- [x] An alert for a closed account asks to reopen it (7k, Q171, Q198)
- [x] Upload statement on account detail and from the bank's-balance message (7k2, Q146)
- [x] Review asks about possible duplicates a statement added (`possible_duplicate_of`) (7m, Q212)
- [x] The delete confirmation says "If it's on your next statement, it will come back." (7l, Q217)
- [x] A transaction on a statement (`locked`) can't have its amount, date, direction or account edited (7l, Q213)
- [x] Tapping a transaction on account detail opens it (7l)
- [x] Net worth over time, from the Accounts tab's net worth card (7p2)
- [x] Opening a transaction update (a row or its push) opens the transaction; a Nudge's row opens its sheet, with a button there (7l, Q96, Q138)
- [x] Opening a target nudge opens its category's detail (7i, Q96)
- [x] The AI-key update (`ai_credential_invalid`) opens AI predictions (7n)
- [x] Profile has a Notifications row opening the same screen as the Nudges gear (Q96), and an AI predictions row opening `/ai-settings` (7q, Q279)
- [x] Profile's Delete account row (7q3)
- [x] Profile's Account rows lead to managing the subscription (7t)
- [x] iOS: check Delete account: the code sheet, and that there's no going back from "Your account is deleted" (7q3)
- [x] iOS: check Help: its tabs, an answer opening, the share button, an article, and a video's sound stopping when it's left (7q4)
- [ ] iOS: see on a real iPhone, once there's a signed build, whether closing a full-screen video leaves every header's back button out of place, as on iDroid (iOS 27.2, until the app is reopened). If it doesn't, give the player its full-screen button back (`Player.tsx`, 7q4)
- [ ] iOS: check that the website's links to articles, and invites, open the app, once there's a signed build (7q4, 7r2)
- [ ] iOS: check signing in with Apple, for a new user and one who comes back, once there's a signed build (7a)
- [x] Revoke Sign in with Apple when its account is deleted
- [ ] See it revoked: delete an account made with Apple, then look for MoniMata in the Apple account's Sign in with Apple list. Needs the key in the live hub
- [x] With more than one plan, each nudge row names its plan and opening it switches to that plan (7r, Q88)
- [ ] Buy, change and cancel a real subscription on Google Play, once the store is set up (7t)
- [ ] The same on the App Store, once there's a signed build (7t)
- [ ] Send a fix over the air to a release build with the Mobile Update action, and see it on the next open (7u)
- [ ] See Profile's row for a new version, once a phone has an older one from Google Play (7u)

## Legacy code

The v1 app exists only at the tag `mobile-v1-archive`, checked out read-only at `../monimata-v1` (create it with `git worktree add --detach ../monimata-v1 mobile-v1-archive` if missing). New code goes in `src/`. Treat v1 as reference: port a piece of logic deliberately, into its new home, with tests.

## Layout

```
src/
├── app/        # Expo Router routes only: each file renders a screen from src/features
├── ui/         # Design system: tokens/, primitives/, patterns/, hooks/, public index.ts
├── features/   # One folder per domain: screens/, components/, hooks/, api/
└── lib/        # Cross-cutting: API client, query client, storage, Sentry
```

Imports flow `app → features → ui / lib`. Only `src/ui` touches `@expo/ui` or has per-platform files (ADR 0004). Home-screen widgets (`src/features/widgets`) are the exception: their layouts run without the app, so they are Expo UI's own components, a file for each platform, and get everything they show, colours included, as plain data. A component starts in its feature and moves to `src/ui/patterns` once two or three features use it.

## Building a `src/ui` component

Take the first rung that fits the Figma component:

1. **Universal `@expo/ui`** when it covers the control and accepts the brand tokens.
2. **Platform split**: a shared `Component.types.ts` contract with `.ios.tsx` and `.android.tsx` implementations, when the platforms need different idioms (ADR 0003).
3. **Custom React Native** (`Pressable`/`View`/`Text`, Reanimated, `expo-haptics`) when the design is heavily branded and a native control would fight it.

Wrap a group of related native controls (a form section, a settings list) in a single `<Host>`. Repeating rows in long lists are React Native views; a `<Host>` there is reserved for the interactive control or overlay a row opens.

Styling reads from `src/ui/tokens` through `useTheme()`, so every colour, size and spacing value has a token name. Tokens start from the Figma "MoniMata Brand" variables plus the values the screens actually use. Figma has light mode only; the dark set is ours to design, keeping the brand greens and meeting contrast. Dark surfaces, borders and grey text are near-neutral (no green tint), so green marks only brand text, money states, selection and progress. Text colours meet WCAG AA, so some design text colours are swapped for darker brand values (overspent amber text uses `text.warning`, green text uses `text.positive`); the bright colours stay for fills, bars and rings. Text uses Manrope on both platforms, through `<Text variant tone>`; the variants are Material 3's type scale and nothing else, chosen by role, not by the Figma size (`docs/typography.md` maps Figma's text to them, Q99). Icons go through `<Icon>`, backed by Untitled UI icons imported one per path (`import { Home05 } from "@untitledui/icons/Home05"`); categories show the emoji the user picked; SF Symbols and Material icons appear only inside native menus and sheets. A header's buttons come from `headerActions`, never a hand-written `headerRight`: native bar items on iOS, which draws its own glass around them, and Material's plain icon buttons on Android. Their icons are the same Untitled UI ones, drawn as images by `scripts/native-icons.mjs`; run it after adding one.

A component is done when it appears in `/dev/ui-gallery`, has been checked on Android in light and dark mode and at the largest text size, and has a component test. On iOS it is checked when it could differ there in a way tests can't show (native controls, `.ios` files, sheets, headers, the keyboard, gestures).

## Data and state

- **Server data** lives in React Query. Features build their queries in `features/<x>/api/` on `apiQuery(path, init)` from `@/lib/api/client`, typed from `@monimata/shared-types`. The key is `["get", path, init]`, so pass every parameter the screen depends on in `init`; `apiKey(path)` invalidates every query on a route. Changes are `apiRequest(method, path, init)` as a `mutationFn`.
- **Live updates:** while the app is open, `useLiveUpdates` (`@/lib/live`) listens on the API's WebSocket and invalidates the queries behind each name it sends (`transactions`, `budget`, `accounts`, `nudges`, `plan`). A new query that such a change moves needs its key in `QUERIES` there; an API route that changes data calls `notify_plan`.
- **Errors:** every failed request throws an `ApiError` (`@/lib/api/errors`). Branch on its `kind`; show `errorMessage(error)`.
- **Budget figures** come from the API, never from a calculation in the app (ADR 0002).
- **App state** (session, preferences, selected month, filters) lives in small Zustand stores.
- **Session:** `@/lib/auth/session` (`useSession`, `signIn`, `requestSignUp` / `completeSignUp`, `signOut`, `useCurrentUser`). The session also holds the current `planId`; the app's routes need one, so a signed-in user without a plan stays in onboarding, which creates it. The app opens signed in from the cache and signs out only when the auth hub rejects the refresh token, never for being offline. The hub is a private repo, so its request types are hand-written in `src/lib/auth/types.ts`.
- **Several plans:** the app shows one at a time. Open another with `openPlan(id)` (`@/features/plan/switching`), which goes to this month, clears the last plan's snackbars and says "Switched to …"; take the user off pages about the last plan yourself (`router.dismissTo("/")`). Anything that leads to a plan's data from outside it, like a nudge or a push, calls it first with that `plan_id`. The tabs stay mounted, so each one's route wraps its screen in `<PerPlan>`, which starts it afresh. A list that mixes plans names them with `usePlanNames()`, which is empty while there's only one.
- **Shared plans** (`@/features/together`): a plan's `role` says whether the user owns it, and `is_locked` that its owner has stopped paying. `useHasAccess()` is true with access to any plan; for making or owning one, use `useHasOwnAccess()`. After anything that gives or takes away a plan, the token has to say so: `joinedPlan()` and `leavePlan()` (`@/lib/auth/session`) ask for a new one. `/together` and `/join` are routes of the root layout, outside the paywall. An invite's link opens `/join`, signed in or not; `keepInvite` holds it on the phone while they sign up. Going to a page of the app has to wait until the root layout lets the app in: `useOpenJoinedPlan` does that after joining from onboarding.
- **Persistence:** the query cache and stores persist to encrypted MMKV, keyed by user, and by plan once ADR 0005 lands. `meta: { persist: false }` keeps a query out of the cache. When a saved response changes shape, add one to `SAVED_SHAPE` (`@/lib/query/persistence`), or builds of the same version open with the old one and crash. Reads work offline from the cache; a change made offline fails at once with an `offline` `ApiError` (ADR 0001).
- **Adding a transaction is the one change that waits.** One that can't reach the API goes into `features/transactions/waiting.ts`, in the user's store, and `useSendWaiting` sends it once online. The app makes its id, so a copy sent twice is added once. No figure counts it before then: keep it out of any total the app shows. Anything that signs out opens `SignOutSheet`, since signing out erases what's waiting: a row always does, and a button that says it (the paywall's) goes through `useSignOut`, which skips it when nothing waits.
- **Logout or user switch** erases everything belonging to the user. Device settings (light or dark, welcome screens seen) are kept, in `deviceStorage()`.
- **Crash reports** (`@/lib/crashes`) go to Sentry from release builds, and say nothing about the user. `crashReport` builds each one from a list of what's allowed: the kind of error, where in our code, the versions and the phone's model. An error's words are left out unless the JavaScript engine wrote them, so to tell one of our own errors from another, give it a `code` (`ERR_LIKE_THIS`). A crash in native code doesn't pass through it: never put a user's data in an exception's message in `modules/`. Requests that fail aren't reported. Nothing else is sent to Sentry: no `captureMessage`, user, tags or breadcrumbs.
- **Deleting the account** is a route of the root layout (`/delete-account`), outside the paywall, which leads to it: nobody pays to leave or to take their data out, so `GET /plans` and a plan's export answer without a subscription. `signOut("deleted")` erases the phone, and `endedBecause` keeps the page up to say it's done.
- **Help** (`@/features/help`) is public: `/help/[slug]` is a route of the root layout too, because the website's links to articles open it for anyone (`+native-intent.ts`), over the app or over onboarding (the root layout's `anchor`, and `useHomeBehind`). Its words come from Sanity through the API's `/help`, so change them there. Lead to an article with `articleHref(slug)`.
- **App lock** (`@/lib/lock/appLock`) asks for the phone's own unlock on opening and after a minute away. `AppLockCover`, mounted once in the root layout, draws over sheets, menus and dialogs (`Cover` in `src/ui`), so a new screen has nothing to do for it.
- **Access (Q73):** nothing works without a running trial or subscription. The auth hub's access token carries `acc` (when access ends); `useHasAccess()` from `@/lib/auth/session` reads it, and the root layout keeps a user without access on the paywall. The API refuses with 402 (`subscriptionRequired`), which makes the session ask the hub again (`recheckAccess`). Purchases go through RevenueCat (`@/lib/purchases`, the user is the hub user id; keep `react-native-purchases` on 11 while iOS builds use CocoaPods, which 12 dropped); access counts once the hub has confirmed them, never from the store's word alone.
- **Money (ADR 0006):** amounts are milliunits of the plan's currency. Show them with `<Amount amount currency>` and `usePlanCurrency()`; format elsewhere with `formatMoney` from `@/lib/money/format`. `<Amount>` follows the hide-amounts setting (`@/lib/preferences/amounts`, Q83), so show every amount through it, including inside a sentence (nest it in `<Text>`). Where it can't go (a sheet's subtitle, a chip or button, a screen-reader label), use `useMoneyText(currency)` from `@/lib/money/useMoneyText`: `shown` gives dots and `spoken` says "amount hidden" while it's on; leave the amount out where the words read fine without it. A snackbar message that says an amount is a function of the setting (`AmountMessage`), so it follows the eye after it was written. One exception: what's in an editable field shows, and so does text in the same sheet that repeats it ("Assign ₦2,500.00"). A screen that's mostly amounts has the eye (Q321): `<HideAmounts>` beside its main figure or its title, or `useHideAmountsAction()` in its header. It's one setting for the whole app; smaller pages and sheets only follow it. Amounts are typed in `<AmountField>`, which adds the thousands commas.
- **Local backend:** the API and the auth hub run in Docker (`apps/api/README.md`); `.env.example` has the local URLs. `/dev/data` checks sign-in, the cache and offline behaviour on a phone, and `/dev/streak` replays the Streak's celebrations, which otherwise come once a day.

## API changes

An API change lands in the same PR as the screen that needs it: the FastAPI route, its pytest test, and regenerated shared types. Phones keep old versions of the app, and the API is deployed before the app that needs it. So a change must keep working for the oldest version `MIN_APP_VERSION` lets in: add routes, fields and optional parameters; don't remove, rename or newly require them. When an old version really can't work with a change, raise `MIN_APP_VERSION`, once the new one is in the stores: older ones then show a page that leads there (`UpgradeCover`). The auth hub has no such check, so its changes must always keep old versions working.

A fix with only JavaScript or images can go to phones without a store build (Mobile Update in GitHub Actions; [docs/RELEASING.md](../../docs/RELEASING.md)). Anything native needs a store build: a package with native code, a config plugin, `modules/`, `app.json`.

## Testing

- Unit tests for stores and data hooks, with MSW serving responses typed from the generated API types. `src/test/` has the MSW server and typed `api` handlers, a fake auth hub that rotates refresh tokens like the real one, and `launchApp()`, which restarts the app with its keychain and MMKV files kept.
- A component test for every `src/ui` component.
- Maestro end-to-end flows in `.maestro/` for signing in, adding a transaction, assigning money and Review, run on a device before a release (`.maestro/README.md`). They find things by `testID`, or by what the user reads.

## A screen is done when

Figma is the starting point, not the last word. Every screen keeps the app's minimalist look (few surfaces, key figures as body-size label–amount rows, colour only where it means something) and follows Material 3's principles: its type scale, an 8 dp spacing grid, touch targets of at least 48 dp, one clear hierarchy per screen, and motion that explains a change. Where a frame conflicts with these, the screen follows them and the PR says so.

- it matches its Figma frame, or departs from it for a reason the PR states (link the node in the PR),
- it is checked on Android, and on iOS where it could differ there, in light and dark mode, and at the largest text size,
- loading, empty, error and offline states are handled,
- controls have accessibility labels, and a screen reader hears what changed: where a screen changes in place, `useReadOut` takes it to the new title or card; a label that replaces a row's text includes its amounts; a bar or picture beside its own words gets an empty label or is hidden,
- it animates where motion helps the user follow what changed (Reanimated, haptics),
- and its hooks and flows have the tests above.

## Workflow

Short-lived feature branches off `main`, one PR each, with formatting, lint, typecheck and tests passing in CI (`.github/workflows/mobile-ci.yml`). Prettier owns formatting (`npm run format`); the repo's `pre-commit` hook runs it on staged files, after a one-time `uvx pre-commit install`.
