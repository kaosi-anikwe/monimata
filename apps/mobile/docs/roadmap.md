# Roadmap to 0.9.0

The app is done when every Figma screen and the flows it implies are built, and every feature of the legacy app that still fits MoniMata is carried over. Figma shows the layout and the design system, not every flow: where a step departs from a frame, its section says so. Each step is one branch and one PR, and ships its API routes with its screens.

Steps 7a–7i are done (onboarding, auth, paywall, the Plan, Nudges, moving money, categories, targets and Spotlight). Open decisions are numbered from Q133 and listed at the end; a step doesn't start while one of its decisions is open.

## 7j. Accounts

The Accounts tab and everything about an account except where its transactions come from (7k).

- **Screens:** Accounts `140:40250` (accounts, total net worth), Account detail `146:40912` (balance, its transactions with search, actions), Add account `160:43742` and search results `160:43922` (supported banks with logos, then cash), Unlinked account form `115:31489`, Select account type `115:31522` (savings, current, cash only), Account added `160:45623`, Edit account `151:41846` (rename, exclude from net worth, close), Reconcile balance `147:41361`. The Plan's empty state `74:19540` gains Add account.
- **Legacy:** accounts tab (rename, update balance, reconcile, exclude from net worth, delete).
- **API:** a cash account needs no bank or account number; account types are savings, current and cash; close and reopen; a logo for each supported bank (Q133).
- **Departures:** no loans, credit cards or other debt (added if users ask); no open-banking link.
- **Waiting lines:** tapping a transaction on account detail opens it (7l).

## 7k. Bank alerts and statements

"Link to bank" means forwarding the bank's alert emails from Gmail to the user's MoniMata address; there is no open-banking partner.

- **Screens:** a forwarding guide reached from Add account and account detail (the address to copy, Gmail's forwarding steps, the filter for the user's banks); each account's alert status (Q134); Upload statement on account detail.
- **Legacy:** Gmail filter setup, statement upload sheet, the forwarding promo on the accounts tab.
- **API:** exists (`/accounts/gmail-filter`, `/webhooks/bank-alerts` with Gmail's verification relay, `/uploads/statement`); add what Q134 needs.
- **Closes:** the banner's and Needs attention's "bank alerts have gone quiet".

## 7l. Transactions

Adding and editing a transaction, its detail, and transactions inside the screens they belong to.

- **Screens:** the **+** button (a floating button on Android), Add transaction `127:36693` and Add details `127:38006` (amount, money in or out, account, category, date, description, memo), Choose account `127:39471`, Choose category `127:39577`, Transaction added `135:2505`, transaction detail `127:39688`, Delete transaction `127:40040`; split a transaction; repeat a transaction (Q140).
- **Money in and money out** are unmistakable while adding and editing: colour, sign and an arrow change together, animated as the user switches.
- **Detail rules (legacy):** a transaction from a bank alert, receipt or statement is read-only except its category and memo; a manual one is fully editable and deletable.
- **Legacy:** add transaction, transaction detail, split transaction, category transactions, live updates over the WebSocket (`useJobEvents`, Q97).
- **Departures:** no Payees (`127:38541` is not built). The description holds the merchant as the bank wrote it; auto-categorisation and merchant grouping read it.
- **Closes:** the + button, category detail's transactions row, transaction Nudges on detail, opening a transaction nudge or update, and Q137's transaction list.

## 7m. Categorise

The core loop, and MoniMata's main departure from YNAB: transactions arrive on their own with a predicted category, and the user confirms them quickly. It must feel effortless and a little like a game: haptics, motion and a sense of progress throughout.

- **Uncategorised transactions** are always visible (Q141): the Plan's banner, Spotlight's Review transactions card (Figma `106:23268`), a nudge, and the widget (7s).
- **Grouped review:** transactions with similar descriptions form a group, shown with the predicted category, assigned in one tap; tapping the group shows its transactions.
- **Card deck:** when nothing groups any more, one card at a time with its prediction: swipe right accepts, swipe left sends it to the back, and the category can be chosen by hand.
- **Streak** (Q135) and a finishing moment when nothing is left.
- **Legacy:** `categorize-blitz` (grouped review), `cluster-detail`, `categorize-queue` (card deck), `CategorizationProgress`.
- **API:** exists (`/transactions/clusters`, `/clusters/categorize`, `/review-queue`, `/{id}/confirm-category`, the categorisation tiers in `services/categorization`); the streak is new.

## 7n. AI categorisation

The last tier of the categorisation pipeline, with the user's own AI key.

- **Screens:** AI settings (providers Gemini, OpenAI and Anthropic, add and remove a key, run AI categorisation, usage).
- **Legacy:** `ai-settings`.
- **API:** exists (`/ai/credentials`, `/ai` usage).
- **Closes:** the AI-key update (`ai_credential_invalid`) opens AI settings.

## 7o. Receipts, sharing and quick actions

Ways to capture a transaction from outside the app.

- **Receipts:** upload an image or PDF (camera, photos or files); processed in the background, the transaction arrives by WebSocket and push.
- **Sharing:** images and PDFs shared to MoniMata from any app become a receipt upload (`expo-share-intent`).
- **Quick actions:** Add transaction and Upload receipt on the app icon (`expo-quick-actions`).
- **Legacy:** `upload-receipt`, the share intent and quick actions in the root layout.
- **API:** exists (`/uploads/receipt`).

## 7p. Reflect

The Reflect tab, porting the legacy reports into the new design. Every chart is interactive (touch to read a value, change the range) and animates as its data changes (Q139).

- **Screens:** Reflect `160:45156` (summary of the month, age of money, account balances), Spending breakdown `172:45876` and `183:46315`, Net worth `183:46610`, and from legacy: income and expenses, category trend, top merchants, budget performance, cash flow, recurring commitments.
- **Legacy:** every screen in `(reports)`.
- **API:** exists (`/reports/*`); add month presets and a net worth history series.
- **Closes:** the Reflect tab.

## 7q. Profile, Settings and Help

- **Screens:** Profile `183:48675` (edit profile, age of money, streak), Settings `183:46194` (notifications, AI settings, app lock, sign out), Plan settings `183:47216` (name, currency, number and date formats, fresh start, delete), App icon `183:46958` (alternate icons), Help center `183:48126` (articles, videos, audio tips, FAQs, support), About (version, open-source licence and source link).
- **Legacy:** profile, edit profile, biometric app lock, knowledge hub, about.
- **Decisions:** where videos and audio tips are hosted, and the support-chat provider.
- **Closes:** the avatar opens Profile, Settings' Notifications row, the Plan's "Watch how it works".

## 7r. Multiple plans and MoniMata Together

- **Screens:** Open plan in the Plan's ⋯ menu, switching plans, MoniMata together `183:48278` (invite up to 5 people, share link).
- **Decision:** how members see each other's changes live (the WebSocket from 7l).
- **Closes:** Open plan, nudge rows naming their plan.

## 7s. Widgets

Home-screen widgets (Q136): the app keeps working when it isn't open.

## 7t. Subscriptions

Real store products, managing the subscription from Profile, and 7d's open checks on the Samsung and iOS.

## 8. Release 0.9.0

Maestro flows (sign in, assign, add a transaction, categorise), the iOS pass (blocked on Apple account recovery), a Samsung pass, an accessibility sweep, the API's minimum app version, store builds.

## Figma frames already built

Onboarding and auth `42:6709` to `74:19496` (7a–7d); Home `42:6292`, Spotlight `74:20213`, its empty states `115:35106` and `115:35606`, Month picker `74:21437` (7e, 7i); Recent moves `107:24033`, Overspent categories `109:24545`, Cover overspending `110:25020` and `110:25585`, Categories recent moves `115:31004` (7g); Filter view `100:22721`, Edit plan `110:26202`, Monthly income `110:26748`, New category `110:27910`, Reorder `112:29528`, Hide group `112:29945` (7h); category detail `115:30538`, target `115:31139` (7i).

Not built: the loan target `115:32858` and Car loan `156:42570`, `156:42869` (no loans), Choose payee `127:38541` (no Payees).

## Legacy features

Every legacy screen, and where it lands. The legacy app is at `../monimata-v1/apps/mobile/app`.

| Legacy                                                                    | Lands in                                 |
| ------------------------------------------------------------------------- | ---------------------------------------- |
| `(auth)/*`: welcome, sign in, register, forgot and reset password         | Done (7a–7c)                             |
| `(auth)/onboarding`, `budget-seed`                                        | Done (7c)                                |
| `(tabs)/budget`, `(budget)/budget-edit`, `(budget)/target/[categoryId]`   | Done (7e–7i)                             |
| `(tabs)/nudges`, `(profile)/notification-settings`                        | Done (7f); the nudge detail sheet (Q138) |
| `(tabs)/index`: home dashboard (balance, month in and out, streak card)   | Plan and Reflect; streak in 7m           |
| `(tabs)/accounts`, `(profile)/bank-accounts`                              | 7j, statement upload in 7k               |
| `(profile)/gmail-filter`                                                  | 7k                                       |
| `(tabs)/transactions`: every transaction, search and filters              | 7l (Q137)                                |
| `(transactions)/add-transaction`, `transaction/[id]`, `split-transaction` | 7l                                       |
| `(transactions)/category-transactions`                                    | 7l                                       |
| `(transactions)/categorize-blitz`, `cluster-detail`, `categorize-queue`   | 7m                                       |
| `(profile)/ai-settings`                                                   | 7n                                       |
| `(transactions)/upload-receipt`, share intent, quick actions              | 7o                                       |
| `(reports)/*`                                                             | 7p                                       |
| `(profile)/profile`, `edit-profile`, `hub/*`, `about`, biometric lock     | 7q                                       |

## Decisions still needed

Each has a recommended answer; replace it with the decision once it's made.

- **Q133 Bank logos** (7j). Recommended: source a logo once for each supported bank, host it with the API, and return `logo_url` from `GET /accounts/supported-banks`; the app shows a lettered tile when there's none. Community lists of Nigerian bank logos exist, but none is a dependable runtime service.
- **Q134 Is an account still receiving its alerts?** (7k). Recommended: judge by evidence instead of a stored "linked" flag. Gmail's forwarding-verification email (already caught by the webhook) shows setup started, the first alert from that bank confirms it works, and afterwards the account shows when its last alert arrived. When an account is quiet for much longer than its usual gap, it says so and a nudge suggests checking the forwarding.
- **Q135 Streak** (7m). Recommended: count the days that end with nothing left to categorise (a day with no new transactions keeps the streak), never days the app was opened, since MoniMata works without being opened. Forgiving: one missed day a week is covered. Shown when the review finishes, on Profile and on the widget; a nudge when it's about to break.
- **Q136 Widgets** (7s). Recommended: `expo-widgets` (SwiftUI and Jetpack Compose through Expo UI), Android first while iOS is blocked. Four widgets: transactions to categorise with the streak (opens the review), Ready to Assign or a chosen category's Available, Top Priorities, and quick capture (Add transaction, Upload receipt). They follow hide amounts.
- **Q137 Every transaction in one list** (7l). Recommended: an "All transactions" screen from the Accounts tab (search, and All, Uncategorised, In, Out, by account), not a tab; account and category detail show their own.
- **Q138 Nudge detail** (7l). Recommended: bring back legacy's detail sheet: tapping a nudge shows why it was sent and what to do, with a button to the screen it's about.
- **Q139 Charts** (7p). Recommended: Victory Native XL, on React Native Skia and Reanimated, for touch to read a value and animated changes.
- **Q140 Repeating transactions** (7l). Recommended: "Repeats" on Add details, changed or stopped from the transaction's detail, listed in Reflect's recurring commitments.
- **Q141 Uncategorised transactions in the Plan's banner** (7m). Recommended: first, ahead of assigning more than there is, because every other figure depends on transactions being categorised.
