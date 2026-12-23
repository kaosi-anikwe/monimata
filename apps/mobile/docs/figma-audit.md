# Figma audit

Audit of the redesign (Figma file `2KHwoRpRqLjea5NiwTlv6l`, page "Ploished screens", 72 screens) against the rebuild's decisions. It lists every building block the screens use, which layer builds it, and what the design asks of the API. Step 4 (tokens and `src/ui`) and step 7 (features) work from this list.

Layers, from `apps/mobile/CLAUDE.md`:

- **Native navigation**: Expo Router tabs, stacks, headers and modals. Bottom sheets are native controls instead: `Sheet` in `src/ui` presents `@expo/ui`'s `BottomSheet` (SwiftUI on iOS, Material 3 on Android) with our content inside.
- **Native control**: `@expo/ui` (SwiftUI on iOS, Compose on Android), or a system API such as the keyboard or share sheet.
- **Branded custom**: React Native views in `src/ui`, built to match Figma.

## What the file contains

- **Polished screens are the source of truth.** They are mostly loose frames. Of the Components page, only the onboarding option row, chips, the overspent banner, the intro pager and the auth field and button are used. The Components page's tab bar (5 tabs) and budget row are older than the polished screens and should be treated as outdated.
- **Colours.** One variable collection, "MoniMata Brand", with 21 colours in **Light mode only**:

  | Group         | Variables                                                                                                     |
  | ------------- | ------------------------------------------------------------------------------------------------------------- |
  | Backgrounds   | `background` #f5f9f0, `surface` #eef9e4, `surfaceElevated` #e0f2d0, `surfaceHigh` #cae8b4, `card` #ffffff     |
  | Brand         | `brand` #2d6a2d, `brandBright` #4caf50, `lime` #a8e063, `darkGreen` #0d1f0d, `darkGreenMid` #1a3a1a           |
  | Text          | `textPrimary` #0d1f0d, `textSecondary` #3d5c3d, `textMeta` #7a9a7a, `textTertiary` #b0c8b0, `onBrand` #ffffff |
  | Borders       | `border` #2d6a2d1f, `borderStrong` #2d6a2d40                                                                  |
  | Budget states | `warning` #9a6200, `warningSurface` #fff1d6, `danger` #c62f2f, `dangerSurface` #fde7e7                        |

  Most fills in the screens are raw values rather than bound variables. Where variables are bound, several come from the Untitled UI kit (`text-tertiary` #535862, `border-secondary` #e9eaeb) and the Apple iOS kit (`Border` #dadada, `Background/Primary`), not from MoniMata Brand.

- **Type.** App text is **Manrope** (Regular, Medium, SemiBold) as raw text properties. The only text style is the Apple kit's SF Pro Text, used by the status bar. There is no MoniMata type scale as variables or styles. The app uses Material 3's type scale instead; `typography.md` maps Figma's text to it by role.
- **Spacing and radius.** No variables. Values are raw per frame.
- **Icons.** Mostly **Untitled UI** icons (`chevron-right`, `home-05`, `bell-01`, `coins-stacked-03`, `bank`, `wallet-02` and about 60 more), with a few Phosphor, Hugeicons and Streamline icons mixed in. Category chips and onboarding options use **emoji** (🛒, 🚗, 💡).
- **System chrome.** The status bar, home indicator, keyboards and tab bar come from Apple's iOS UI kit. They are drawn by the OS and are not built.

## Navigation

| Figma                                                                                                                                                                            | Layer             | Notes                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tab bar: **Plan, Accounts, Reflect**, plus a separate round **+** button                                                                                                         | Native navigation | iOS 26 tab bar. The separate button sits where iOS puts a search tab; check in step 3 that native tabs can host a non-search action there. On Android it becomes a Material bottom bar, with **+** as a floating action button. |
| Header: back chevron, centred title, trailing action (Edit, Save, ⋯, settings gear, filter)                                                                                      | Native navigation | Stack header.                                                                                                                                                                                                                   |
| Plan header: avatar + greeting, "+ Assign", bell, ⋯                                                                                                                              | Branded custom    | Not a standard header. The ⋯ opens a native menu.                                                                                                                                                                               |
| Bottom sheets: month picker, filter views, review transactions, top priorities, cover overspending, new category, choose payee / account / category, add account, filter, invite | Native control    | `Sheet` (`@expo/ui` `BottomSheet`): native detents, grab handle, scrim and back gesture; opened by state.                                                                                                                       |
| Confirmation sheets with illustrations: delete transaction, hide group, reconcile                                                                                                | Native control    | `Sheet` with branded content.                                                                                                                                                                                                   |
| Success screens: transaction added, account added, your plan is ready                                                                                                            | Native navigation | Full-screen modal with a branded body.                                                                                                                                                                                          |
| Segmented pills: Categories / Spotlight, Overview / Activity, Month / Preset, All / Assigned / Moved, All / Cleared / Uncleared, Outflow / Incoming                              | Branded custom    | Green fill pill. A native segmented control would not match the brand. Built once and reused.                                                                                                                                   |

## Native controls

| Figma                                                                                                                              | Control                                                                                                                  | Screens                                    |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| "Cleared" toggle                                                                                                                   | Switch, brand tint                                                                                                       | Add details, Transaction detail            |
| ⋯ menus (Open plan / Edit / Filter; Reconcile / Hide reconciled / Link to bank / Edit account; Hide group / Delete group / Rename) | Context menu. System icons are used here.                                                                                | Plan, Account detail, Edit plan            |
| Date fields ("Needed by", "Date")                                                                                                  | Date picker, compact                                                                                                     | Add details, targets                       |
| Month picker sheet                                                                                                                 | Branded 12-month grid with a year switcher, replacing the day calendar in Figma (a plan month needs only month and year) | Plan                                       |
| Amount entry (Add transaction, Monthly income)                                                                                     | System number pad with a branded amount display above it                                                                 | Add transaction, Monthly income            |
| Text entry                                                                                                                         | System keyboard                                                                                                          | Forms                                      |
| Reorder list with drag handles                                                                                                     | List with move support (SwiftUI `onMove`; check Compose)                                                                 | Reorder                                    |
| Settings, Profile, Plan settings, App icon picker: grouped rows with icons and chevrons                                            | Form / Section                                                                                                           | Profile, Settings, Plan settings, App icon |
| FAQ rows that expand                                                                                                               | Disclosure group                                                                                                         | Help center                                |
| Invite: Share, Copy link                                                                                                           | Share sheet and clipboard                                                                                                | MoniMata together                          |
| Apple sign-in                                                                                                                      | Apple's own sign-in button (required by App Store rules)                                                                 | Create account, Sign in                    |
| Google sign-in                                                                                                                     | Google sign-in SDK; button can be branded                                                                                | Create account, Sign in                    |
| Alternate app icons                                                                                                                | Native alternate-icon API (config plugin)                                                                                | App icon                                   |

## Branded custom components

Grouped by where they first appear. "Reused" means two or more features use it, so it goes in `src/ui`.

**Foundations (reused everywhere)**

- **Button**: primary (black pill, full width), secondary (outline pill), small (black pill with icon, e.g. "+ Add Account", "+ Assign"), chip-style (e.g. "Edit"). Haptics on press.
- **Text field**: floating label inside a rounded field, optional trailing icon (eye, calendar, chevron). Used as a tappable "select" row too.
- **Search field**: magnifier, rounded grey fill.
- **Chip**: selectable, with emoji, single and multi select, in labelled chip groups.
- **Option row**: full-width selectable row with emoji (onboarding multi-select, "Next I would like to").
- **Card / grouped list**: white rounded card holding rows with hairline dividers.
- **List row**: leading icon tile, title and subtitle, trailing amount or chevron or check.
- **Amount**: naira formatting with sign and colour (inflow green, outflow default, overspent danger).
- **Icon**: one component backed by Untitled UI icons. Categories show their emoji instead.
- **Avatar** and avatar stack.
- **Empty state**: illustration, title, body, action.
- **Progress bar** and **progress ring**.
- **Segmented pill** (see Navigation).
- **Sheet content scaffold**: title, subtitle, body, pinned bottom button.

**Plan (Budget)**

- Balance header: "Your balance · Nov 2026 ⌄", **Ready to Assign** amount with show/hide eye.
- Category group card (title, Available, illustration) and category row with state: Funded, Underfunded ("6,500 more need"), Not assigned yet, Overspent. Leading progress ring, trailing amount pill.
- "Everyday spendings" gauge (semicircle) with striped progress bars per category.
- New-transactions card ("3 new transactions", Review transactions).
- Needs-attention row and overspent banner.
- Top priorities list (Spotlight) and its empty state.
- Filter views chip grid with counts (All, Underfunded, Overfunded, Money available, Snoozed).
- Edit plan summary card ("Cost to be me", Monthly income, Monthly targets).
- Category detail: stat tiles (Assigned, Activity, Carried over), target card (dark green, % and progress), action tiles (Assign, Move money), recent activity rows.
- Target form: big amount, needed-by date, reason, duration chips, refill vs set-aside options, loan payoff timeline.
- Cover overspending: source category list with Available, amount progress.
- Recent moves list (from / to, grouped by day).

**Transactions**

- Amount entry display with Outflow / Incoming pill.
- Add details form rows (Payee, Account, Category, Date, Cleared).
- Payee picker (recents, add payee), account picker, category chip picker.
- Transaction detail.
- Success screen with summary card ("Groceries has ₦35,000 left").

**Accounts**

- Net worth summary card with ring (Cash, Loans).
- Account rows grouped (Cash, loans), loan row with progress, closed-accounts row.
- Account detail: cost-to-be-me / cleared tiles, filter pills, transaction list grouped by day.
- Loan overview: left-to-pay ring, create-target prompt, loan details list. Loan activity list.
- Add account: bank search with "Popular in Nigeria" list, account type chip groups, unlinked-account form.

**Reflect (Reports)**

- Spending breakdown card with stacked bar and legend.
- Net worth card with assets and debts tiles.
- Bar chart with tooltip (monthly spend, net worth trend), by-category list with percentages.

**Onboarding and auth**

- Splash, welcome hero, intro carousel with pager dots and illustrated cards.
- Questionnaire screens with progress bar, option rows, chip groups.
- "Building your plan" progress with checklist, generated plan preview, plan currency.
- Create account / sign in with password rules checklist.
- Trial paywall timeline.

**Profile, settings, help**

- Profile header (avatar, plan members, stat tiles: Accounts, Age of money, Net worth).
- MoniMata Together (members, progress, invite).
- Help center tiles (Watch, Read, Listen), support button, FAQs.

**Charts and illustrations.** Charts (gauge, stacked bar, bar chart with tooltip, rings) are drawn with Skia or SVG. Illustrations and the 3D logo are exported from Figma as images.

## What the design needs from the API

Checked against `apps/api` on 2026-12-19; `roadmap.md` has the current scope. The API has no plan entity: every table is keyed on the user. Auth, profile and subscription fields live in the private auth service and were not checked.

| Design feature                                                                                                                     | Screens                                                       | API today                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Budget view, assign, move money, hide / reorder / create categories, targets (monthly, weekly, yearly, by date, refill, set aside) | Plan, Edit plan, category detail, targets, cover overspending | Supported, with the gaps already planned in step 6 (bulk reorder, auto-assign preview).                                       |
| Nudges list, read and dismiss                                                                                                      | Bell on Plan                                                  | Supported.                                                                                                                    |
| Age of money                                                                                                                       | Profile                                                       | Supported, as balance ÷ average daily spend.                                                                                  |
| Spending breakdown by month, category trend                                                                                        | Reflect                                                       | Supported for a single month. No "Preset" ranges.                                                                             |
| Articles                                                                                                                           | Help center ("Read")                                          | Supported (CMS posts).                                                                                                        |
| New-transactions review                                                                                                            | Plan, Review transactions                                     | Partial: review queue and confirm-category exist. No separate "approved" state.                                               |
| Reconcile                                                                                                                          | Account detail                                                | Partial: adjusts the balance. No cleared flag, no locking, no "hide reconciled".                                              |
| Account types (current, savings, cash, mobile money, credit card, line of credit, mortgage, loans, other debt)                     | Add account, select account type                              | Partial: free-text type, only SAVINGS and CURRENT in use. Accounts need a bank and NUBAN, so a cash account can't be created. |
| Closed accounts                                                                                                                    | Accounts                                                      | Partial: soft delete only. No close, reopen or list closed.                                                                   |
| Net worth: assets vs debts, trend over time                                                                                        | Accounts, Reflect, Networth                                   | Partial: current total only. No liabilities, no history series.                                                               |
| Bank search ("Popular in Nigeria", banks and wallets)                                                                              | Add account                                                   | Partial: fixed list of 6 email-parser banks, no type, no search.                                                              |
| Payees (choose, add, recents)                                                                                                      | Add details                                                   | Missing: narration only.                                                                                                      |
| Loan details (original balance, APR, minimum payment, interest paid, payoff timeline, loan target)                                 | Car loan, Rent target                                         | Missing.                                                                                                                      |
| History of moves and assignments                                                                                                   | Recent moves, category detail                                 | Missing: assigned amounts are overwritten in place.                                                                           |
| Snoozed categories                                                                                                                 | Filter views                                                  | Missing.                                                                                                                      |
| Top priorities (user-picked categories)                                                                                            | Spotlight                                                     | Missing.                                                                                                                      |
| Category emoji                                                                                                                     | Chips, pickers, onboarding                                    | Done (7c): `emoji` on categories, set on create and update, seeded with the starter plan.                                     |
| Onboarding answers and a generated starter plan; "how did you hear about us"                                                       | Onboarding                                                    | Done (7c): `POST /plan-templates` previews the plan; `POST /plans` with `onboarding` creates it and keeps the answers.        |
| Plan entity: name, open plan, delete plan, fresh start                                                                             | Plan menu, Plan settings                                      | Missing.                                                                                                                      |
| Shared plans (up to 5 people, invites, share link)                                                                                 | MoniMata together, Profile                                    | Missing.                                                                                                                      |
| Plan currency, number and date format                                                                                              | Plan settings, onboarding                                     | Missing: currency per account only.                                                                                           |
| Linked bank accounts via an open-banking partner, "Link to bank"                                                                   | Add account, Account detail                                   | Missing: transactions arrive by email bank alerts only.                                                                       |
| Video lessons, audio tips, FAQs, support chat                                                                                      | Help center                                                   | Missing.                                                                                                                      |
| Trial, paywall, subscriptions                                                                                                      | Onboarding, Profile, Settings                                 | Not in this repo (private auth service).                                                                                      |
| Google and Apple sign-in                                                                                                           | Create account, Sign in                                       | Not in this repo (private auth service).                                                                                      |
| Alternate app icons                                                                                                                | App icon                                                      | App-only, no API needed.                                                                                                      |

## Decisions from the audit

- **Everything in the design ships in 0.9.0**, including the features the API lacks today, except what `roadmap.md` drops: loans and other debt, Payees, and open-banking links (revised after 7i). Each feature's API work lands with its screens.
- **Plan** is the domain term, and the API gains a Plan entity with membership now (ADR 0005). 0.9.0 supports shared and multiple plans.
- **Navigation follows the design, with one more tab**: Plan, Transactions (Q240), Accounts, Reflect, plus a **+** button for adding a transaction (a floating action button on Android). Help is reached from Profile, and Profile from the avatar on Plan. The Transactions tab lists and searches the whole Plan's; account and category detail list their own.
- **Icons** are Untitled UI, used through the `@untitledui/icons` npm package (MIT per Untitled UI's licence agreement) and never copied into the repo. Categories carry a user-chosen emoji stored by the API.
- **Text** is Manrope on both platforms.
- **Dark mode** ships without a Figma design: we design the dark token set, keeping the brand and meeting contrast.
- **Tokens** are extracted from the screens in step 4. Untitled UI and Apple-kit greys are mapped onto the nearest brand tokens; the Figma file is updated later.
- **The month picker** picks a month and year from a 12-month grid.
- **Spotlight** shows the user's **Top Priorities** and the categories that need attention.

## Decisions still needed

Each is needed before its feature is built, not before the shell, tokens or data layer.

| Decision                                                                                                                            | Needed before                   |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Open-banking partner for linked accounts, and whether email Bank Alerts stay alongside it                                           | Linked bank accounts            |
| Billing: App Store / Play in-app purchase directly or through a service, and how the private auth service learns about entitlements | Subscriptions and trial paywall |
| Google and Apple sign-in support in the private auth service                                                                        | Auth                            |
| Which currencies a plan can use, and how amounts in non-kobo currencies are stored                                                  | Plan settings, onboarding       |
| Where video lessons and audio tips are hosted (the CMS already serves articles), and which support-chat provider to use             | Help                            |
| How shared-plan members see each other's changes live (the API already has a WebSocket channel)                                     | MoniMata Together               |
