# Roadmap to 0.9.0

The app is done when every Figma screen and the flows it implies are built, and every feature of the legacy app that still fits MoniMata is carried over. Figma shows the layout and the design system, not every flow: where a step departs from a frame, its section says so. Each step is one branch and one PR, and ships its API routes with its screens.

Steps 7a–7i are done (onboarding, auth, paywall, the Plan, Nudges, moving money, categories, targets and Spotlight). Decisions up to Q234 are made and written into the steps they shape; new ones are numbered from Q235, and a step doesn't start while one of its decisions is open. Terms are the root `GLOSSARY.md`'s.

## How money behaves

Rules that several steps build on. Each step implements the parts it touches.

- **What counts (Q152, ADR 0008):** an **Account**'s **Start Date** decides what counts in the **Plan**. **Transactions** before it are history: kept for **Reports** and to teach predictions, categorised automatically where MoniMata can, never counted and never in **Review**. From the **Start Date** on, every **Transaction** counts, whatever its source. What happened earlier on the **Start Date** itself is already in the starting balance, so it's history too, unless the user added it by hand. A **Statement** never moves the **Start Date** or the starting balance (Q211).
- **Predictions (Q143, ADR 0007):** the user's own rule files a **Transaction** without asking, but only while every choice they made for that **Merchant** agreed; once their choices differ, the latest one becomes a **Prediction** (Q161). Every other category MoniMata chooses is a **Prediction**: it counts in its **Category**'s **Activity** at once and waits in **Review**. Changing a confirmed **Transaction**'s **Category** updates the rule, never past **Transactions**, and offers to change that **Merchant**'s others still in **Review**.
- **Bank charges (Q158):** transfer fees and their VAT, SMS alert fees, card maintenance and the ₦50 levy are recognised by their **Description** and filed in the templates' new "Bank charges" **Category** without asking, because a charge means the same for everyone. If that **Category** is deleted, they become **Predictions**.
- **Category Kinds (Q167):** each template **Category** carries a **Category Kind** that survives renaming, and the merchant list and keyword rules file **Merchants** under kinds. Today they file them under names the templates no longer create ("Food & Dining", "Airtime & Data"), matched by name with a fuzzy fallback. A **Plan** has at most one **Category** of each kind; a **Category** the user creates has none.
- **Income and Refunds (Q144, Q157):** money coming in is **Income** by default. It comes up in **Review** only when it looks like a **Refund** (a **Merchant** the user has spent with, or a **Description** that says reversal, with the reversed debit's **Category** predicted) or like half of a **Transfer**.
- **Uncategorised spending** lowers **Ready to Assign** until it's categorised (Q145).
- **Transfers (Q142):** MoniMata pairs a debit and a credit between two **Accounts** in the **Plan** (same amount, opposite directions, close in time) and suggests the **Transfer** in **Review**. The user can also mark one by hand, including "Withdrawn to cash". Marking a **Transfer** whose other half hasn't arrived records that half on the other **Account**; when its **Bank Alert** comes, it matches instead of adding a second one.
- **Duplicates (Q147, Q212):** a **Transaction** from a **Statement** or **Receipt** matches an existing one with the same bank reference. When either has none, it's matched on **Account**, amount, direction and date (within a day). A certain match updates the existing **Transaction**; one that could be any of several is added and flagged in **Review**. Two of the same amount and two rows for them pair up, nearest day and words first. A **Bank Alert** that arrives after a **Statement** already listed its **Transaction** is dropped. The same matching lets a **Bank Alert** take the place of a repeating **Transaction** recorded in the last 3 days (same **Account** and direction, amount within 10%; it keeps the **Category** and **Memo** and takes the alert's amount: Q159), and records a joint **Account**'s **Transaction** once when both **Members** forward it (Q154).
- **Correcting a Transaction (Q156, Q175):** a **Transaction** from a **Bank Alert** or **Receipt** can have its amount, date, direction and **Account** corrected, because parsers misread. A **Statement**'s **Transactions** are locked, and when a **Statement** covers an alert's **Transaction**, the **Statement**'s values replace the alert's. The **Description** stays as the bank wrote it, since grouping and rules read it. Edit transaction can fill in the right values from a **Receipt**, read for this **Transaction** without matching (Q283). MoniMata keeps no log of what it misread: that would be the user's data, read by us. Nothing is remembered about a deleted **Transaction** either, so a later **Statement** that lists it brings it back, and the delete confirmation says so (Q214, Q217). **Transactions** the user added are fully editable.
- **The bank's balance (Q146, Q156):** when the balance the bank states and MoniMata's disagree, the **Account** says so ("OPay says ₦X. Some alerts haven't arrived, and your next statement will add them.") and offers a **Statement** upload or **Reconcile** (Q219). The likely cause is a missed **Bank Alert**, not a misread amount, so no **Transaction** is questioned over it (Q216). A **Statement** that brings in what an earlier **Reconcile** stood in for shrinks or removes that adjustment, so nothing counts twice (Q220).
- **Currency (Q155, Q173):** a **Plan** has one currency, and only **Accounts** in it can be added. Add account pre-selects it and warns when the user picks another: a domiciliary account belongs in a **Plan** in its own currency. The **Plan**'s currency can change while it has no **Transactions**; its empty **Accounts** follow it. Parsers read each alert's currency, and an alert in a currency none of the user's **Plans** use is held like any other alert MoniMata can't place (Q199).
- **What MoniMata keeps:** no alert emails, **Receipts** or **Statements**, only the **Transactions** read from them, and held alerts' details for up to 30 days (Q153, Q165, Q179).

## 7j. Accounts

The Accounts tab and everything about an account except where its transactions come from (7k).

- **Screens:** Accounts `140:40250` (accounts, total net worth), Account detail `146:40912` (balance, its transactions with search, actions), Add account `160:43742` and search results `160:43922` (supported banks with logos, then cash), Unlinked account form `115:31489`, Select account type `115:31522` (savings, current, cash only), Account added `160:45623`, Edit account `151:41846` (rename, exclude from net worth, close), Reconcile balance `147:41361`. The Plan's empty state `74:19540` gains Add account.
- **Bank logos (Q133, Q151):** each bank's folder in `apps/api/app/services/ingestion/banks/` holds its logo beside its parsers (`logo.svg`, or a 256 px PNG when the bank has no clean SVG), taken from the bank's own site or press kit. The API serves it at `GET /banks/{slug}/logo`, and supported banks and accounts return a `logo_url` carrying the file's hash. The app shows it through `expo-image`, cached on disk; a bank without one gets a lettered tile.
- **One account, one plan (Q154):** an account number can be in only one **Plan** the user belongs to; adding it again says which **Plan** has it.
- **Currency** as in "How money behaves" (Q155, Q173).
- **Start Date** (Q152): an account starts counting on the day it's added, with the balance the user enters.
- **The bank's balance** (Q146): the mismatch message and its two ways out, Statement import (7k2) and Reconcile.
- **Close and delete (Q171):** Close is the usual action. It needs a zero balance (offering to move what's left as a **Transfer** or record it as an adjustment), keeps the account's **Transactions** in the **Plan** and in Reports, and moves it to a Closed section where it can be reopened; an alert for a closed account asks to reopen it. Delete is for an account added by mistake: it removes the account and its **Transactions**, after a warning that says how many and that past months will change. Today the API's delete only hides an account.
- **Legacy:** accounts tab (rename, update balance, reconcile, exclude from net worth, delete).
- **API:** a cash account needs no bank or account number; account types are savings, current and cash; the currency and one-plan rules; Start Date; close, reopen and delete; logos.
- **Departures:** no loans, credit cards or other debt (added if users ask); no open-banking link; no tracking accounts in another currency.
- **Waiting lines:** tapping a transaction on account detail opens it (7l).

## 7k. Bank alerts

"Link to bank" means forwarding the bank's alert emails from Gmail to the user's **Forwarding Address**; there is no open-banking partner. Statements moved to 7k2 (Q190).

- **Screens:** Set up bank alerts, reached from the Accounts tab's card, Account added and account detail's ⋯ menu: the **Forwarding Address** with Copy, the banks to forward, Save filter file, three Gmail steps and "Read the full guide" (Q192, Q204). Each account's alert status. "Alerts waiting for an account" on the Accounts tab. No Figma frame covers these.
- **The filter file (Q191, Q203):** the user ticks banks (their accounts' banks are ticked to start with), and Save filter file opens the share sheet with one Gmail filter XML holding a filter for each. Importing a file avoids typing or pasting mistakes. The screen says the file only forwards the banks picked, and to save a new one when a bank is added later. Every bank the API reads alerts from is listed (Q202).
- **Where to do it (Q192, Q204):** Gmail's forwarding and filter import need a computer, or Chrome's desktop mode on a phone; the screen says so and links to the guide in Help.
- **Alert status (Q134, Q194):** judged by evidence. Not set up; Waiting for its first alert (Gmail asked to forward); working ("Last alert 2 days ago"); quiet, when no alert has come for three times the usual gap of the last 20 alerts and at least 4 days. A quiet spell sends one Update. Account detail shows the status under its balance; an Accounts row shows only a problem; while nothing is set up, one card on the Accounts tab asks instead of every row. The Plan's banner and Needs attention say "Bank alerts have gone quiet", after overspending and before targets.
- **Alerts MoniMata can't place (Q153, Q195–Q199):** held for 30 days, then dropped, and listed on the Accounts tab under "Alerts waiting for an account", one row per bank and account digits, with one Update when the first arrives. An unknown account's row opens Add account with the bank set; its number must end in the alert's digits (Q206). When a held alert states a balance, the account starts on the first one's day with the balance before it, and the held alerts are its history; otherwise the user types today's balance and they arrive as history before the Start Date. An alert that could be either of two accounts asks which (Q197). One for a closed account waits until it's reopened (Q198). One in another currency is held like any other (Q199). Forget drops a row's alerts.
- **Descriptions (Q155, Q162, Q205):** each bank's own cleaner turns its narration into the description shown (OPay's and FirstBank's from real alerts: channel prefixes, references, bank names, the counterparty and a note); a word in capitals is title-cased. The narration is kept as received. Text from a bank with no cleaner loses only what is never a name: how the money moved ("NIP/", "TRF FROM", "POS") and long reference numbers.
- **Usernames (Q201):** a **Forwarding Address** is the username, so usernames can't change.
- **Legacy:** Gmail filter setup, the forwarding promo on the accounts tab.
- **API:** `/alerts/forwarding`, `/alerts/held` (list, assign, forget), `from_alerts` on adding an account, each account's `alerts` status, `display_name` on transactions, a daily job for quiet accounts and expired held alerts, Gmail's verification marking setup started, and the budget counting only transactions from an account's Start Date.
- **Departures:** bank charges are 7m.
- **Closes:** the banner's and Needs attention's "bank alerts have gone quiet".

## 7k2. Statements

Most statements arrive by themselves, as PDFs in the emails the user's bank already sends and Gmail forwards. Uploading one is the fallback.

- **Upload statement (Q207, Q209):** in account detail's ⋯ menu and on the bank's-balance message, for banks whose statements MoniMata reads. PDF only, with no bank to pick. A statement for another account is refused at once: "This statement is for ••1234, not this account." Finding the account from the statement stays for sharing a PDF to the app (7o2).
- **Reading it (Q208):** in the background. Account detail says "Reading your statement…" under the balance until it's done, then one Update opens the account with what came in: "12 added, 85 already here, 40 from before the starting balance".
- **A PDF that won't open (Q210):** no password is asked for. MoniMata tries the password the bank makes from the account number; when that fails it says so, on the screen for an upload and as an Update for an emailed one.
- **Matching, locked values, the bank's balance and adjustments** from "How money behaves" (Q211–Q214, Q216–Q220). A statement's amount, date, direction and balance replace the alert's and lock; category, memo, splits, Transfer link and the first description stay (Q213).
- **No correction log (Q215, Q218, dropped):** seeing what parsers get wrong would mean reading users' transactions. Reports the user chooses to send take its place (7l2).
- **OPay "Mobile Data" rows** were stored as money in, because the description's "Mobile" was taken for the channel column. They're money out; uploading the statement again corrects old ones.
- **API:** `account_id` on `/uploads/statement`; `statement_reading`, `reads_statements` and `bank_balance_from` on accounts; `locked`, `counts` and `possible_duplicate_of` on transactions; a start moment in place of the start day.
- **Departures:** no Figma frame covers these.

## 7l. Transactions

Adding and editing a transaction, its detail, and transactions inside the screens they belong to. Repeats, adding offline and reports are 7l2 (Q221).

- **The + button (Q225, Q236):** a floating button on the tabs, where the tab bar shows; elsewhere a + in the header, on account and category detail and a category's transactions, with that **Account** or **Category** already filled in.
- **Adding (Q222, Q223):** one screen in place of Figma's amount sheet `127:36693`, details page `127:38006` and pickers `127:39471`, `127:39577`: the amount at the top with the keypad open, then account, category, date, description and memo. A tap in a picker chooses and closes it. The category picker can also make a new **Category**, in a row named after what was searched for, and then chooses it; that holds wherever the picker opens, **Review** included. Only the amount and the account are required; the account starts as the last one used. MoniMata suggests a **Category** from the **Description**, and saving accepts it. Without a **Category**, money out waits in **Review**; without a **Description**, a row shows its **Category**'s name. Dates in the future are refused.
- **Money in and money out** are unmistakable while adding and editing: colour, sign and an arrow change together, animated as the user switches. **Transfer** is the third choice (Q230): From and To in place of the **Category**.
- **Added (Q224):** a snackbar, "₦10,000.00 spent. Groceries has ₦35,000.00 left", with Undo, in place of Figma's `135:2505`.
- **Transaction detail (Q226), `127:39688`:** **Category** and **Memo** change in place; Edit holds the rest; ⋯ holds Split, Mark as transfer and Delete. One a **Statement** lists says "Confirmed by your OPay statement", and its amount, date, direction and **Account** can't be edited. Editing follows "Correcting a Transaction". Its Nudges show here.
- **Splits (Q228):** money out only, from the top of the category picker (so while adding too) or from ⋯. Each line has a **Category** and an amount, with what's left to split until it reaches zero.
- **Deleting (Q229), `127:40040`:** a sheet confirms it, without the illustration. For an **Account** whose **Statements** MoniMata reads it adds "If it's on your next statement, it will come back."
- **Transfers (Q142, Q230, Q231):** marking one links the matching **Transaction** in the other **Account** (same amount, opposite direction, within a day), asks when there are several, and records that half when there's none. "Withdrawn to cash" creates a cash **Account** when there isn't one. A **Bank Alert** or **Statement** row takes a recorded half's place. Deleting or unmarking a **Transfer** removes a half MoniMata recorded; one from the bank stays as an ordinary **Transaction**.
- **How a Merchant is shown (Q162):** a row's title is the merchant list's display name when it knows the **Merchant**, otherwise the bank-cleaned **Description**; transaction detail shows the full **Description**. **Merchants** can't be renamed (that would bring Payees back); the user's own words go in the **Memo**. The merchant list gains its display names here rather than in 7m.
- **Every transaction in one list (Q137, Q240):** search, and All, In, Out, by account. What waits in **Review** has a card at the top (Q255). First a screen from the Accounts tab, now the Transactions tab; account and category detail show their own.
- **Nudge detail (Q138):** bring back legacy's detail sheet: tapping a nudge shows why it was sent and what to do, with a button to the screen it's about.
- **Live updates (Q97):** the API tells the app over a WebSocket what changed. The access token is the connection's first message, not part of its address, which servers log.
- **Legacy:** add transaction, transaction detail, split transaction, category transactions, `useJobEvents`.
- **Departures:** no Payees (`127:38541` is not built) and no Cleared switch. The legacy rule that a bank's transaction is read-only except its category and memo is replaced by Q156.
- **Closes:** the + button, category detail's transactions row, transaction Nudges on detail, opening a transaction nudge or update.

## 7l2. Repeats, adding offline and reports

- **Repeating transactions (Q140, Q159, Q232):** "Repeats" on the add screen (every day, week, 2 weeks, month or year, with an optional end date), changed or stopped from the transaction's detail, listed in Reflect's recurring commitments. Each new one copies the latest, so a changed amount or **Category** carries on without asking which ones to change. A matching **Bank Alert** takes a repeat's place.
- **Adding offline (Q164, Q233, ADR 0001):** a transaction the user adds while offline is queued: shown as "Waiting to send" at the top of its **Account** and of the Transactions tab, counted in no figure until the API has it, and sent when the phone is back online. It can be edited or deleted while it waits. One the API refuses stays, with "Couldn't send" and the reason. Signing out warns that waiting ones would be lost. The app makes each one's id, so the API can ignore a second copy. Every other change still needs a connection. Update `apps/mobile/CLAUDE.md`'s Data and state section when it lands.
- **Reports of misread alerts (Q234), in place of a log (Q215, Q218):** after the user corrects a **Bank Alert**'s amount, date or direction, the snackbar offers "Report". A sheet shows everything that would be sent: the bank, which detail was wrong, and the app version. No amount, **Description** or **Account**, and no link to the user. Nothing is sent unless they choose to, and nothing is counted automatically.
- **Where reports go (Q234):** the admin console owns them. The app sends one with a POST to the console, which it already talks to for signing in, so the public API never sees or stores a report. The console keeps them in a table of its own, checks that the sender is signed in without recording who it was, and gets a page listing reports by bank and detail. The table, the route and the page are a PR in `monimata-admin`.
- **How a repeat goes on:** the schedule counts from the transaction's own day, so one on the 31st falls on the last day of shorter months. Days already past when it's set are left alone, and one due today is added at once. Stopping it, closing its **Account** or deleting its last **Transaction** ends it; what it added stays. Deleting one offers "Delete and stop repeating". **Transfers** repeat as both halves.
- **What takes a repeat's place:** an alert or **Statement** row for the same amount in the same **Account**, within 3 days of its day, unless both name a **Merchant** and they differ. It keeps the user's own words and **Category**. A payment the bank reported first is used instead of adding one, but not when the repeat names a **Merchant** the payment doesn't, or the user filed the payment under another **Category**.
- **API:** `repeat`, `id` and `replaces` on `/transactions/manual` and `/transactions/transfers`; `PUT` and `DELETE /transactions/{id}/repeat` in place of `/recurring-rules`; `repeat` on transaction detail; `stop_repeat` on delete.
- **Departures:** no Figma frame covers these. The list of repeats waits for Reflect (7p).

## UI fixes after 7l2

- **The Transactions tab (Q240):** the tabs are Plan, Transactions, Accounts and Reflect. After the Plan, **Transactions** are what users check most, so they are one tap away instead of a row under the accounts. A departure from Figma, which has three tabs. A category's transactions in a month stay a screen on top of category detail (`/category/[id]/transactions`).
  - The tab keeps its search while the user is on another one, but a link to it (a nudge, "See why") starts it afresh, so an old search never hides what the link is for.
  - Android names every tab, not only the selected one, and keeps the names' size at large text, as Material's own bar and iOS's do.
  - "To review" leaves out the adjustments MoniMata records itself, which belong to Ready to Assign.
- **Lists (Q238):** **Transactions**, what's waiting to be sent, Nudges and Updates, and Spotlight's Needs attention (its problems, then its Nudges, as one list) follow Material 3's contained list (`ListItem`), since its guideline is "use gaps for contained lists" and dividers only for uncontained ones: each row is its own container, 2 from the next, with 16 corners at the ends of a day and 4 between its rows, all rounding to 16 while pressed. A round 40 container leads each (the **Category**'s emoji, or an icon for a **Transfer**, a split, Ready to Assign and what's to review), and rows are at least 72 high with two lines and 88 with three. Text is cut to those lines; a tap shows all of it. Amounts stay at body size, where Material's trailing text is 11.
- **Every other grouped list (Q241):** accounts, details, settings, pickers, Edit plan, Recent moves and Reorder have the same contained rows (`ListRow` and `SettingRow` in a `ListGroup`), in place of outlined cards with dividers. Their text isn't cut short. The chosen row of a picker, and the account picked out in the net worth bar, is tinted with wide corners all round, Material's selected state. On a sheet, lists are plain (see "iOS polish"). What isn't only a list stays an outlined card: the Plan's categories and Top priorities with their progress bars, the net worth bar, the spending gauge, and how Available adds up.
- **Under the clock (Q242):** on the four tabs, which have no header bar, what scrolls under the status bar fades into the screen's colour (`StatusBarFade`), 1.2 times the bar's height, as Android's guide draws it for Compose. Android's own view for it (`GradientProtection`) has no React Native package. iOS 26 is said to draw its own only under a bar, so iOS gets the same fade.
- **The snackbar above the + (Q243):** it stays above the button, as Material places it, but no longer rises past it: it fades in where it sits, growing from 80%, and goes the same way. Without a floating button under it, it still rises from the bottom edge.
- **Switching to dark:** list rows change colour with the screen behind them; they used to fade on their own and turn dark first.
- **Date and time (Q237):** side by side when adding and editing, starting at now. A later time today is refused, as a later day already was. A **Transaction** added by hand shows its time.
- **iOS's + (Q239):** a tab of its own with the search role, which iOS 26 sets apart from the others, as in Figma. It opens the add screen instead of switching tabs. To check once iOS builds work.
- **Fixed (Q235):** the Everyday Spendings gauge has equal gaps of 4, with a share too small to show drawn as a dot; the amount card fades straight to its new colour; its empty "0" sits level with the currency sign.

## Sign-ins, before 7m

- **Each device has its own (Q244):** the auth hub kept one refresh token per user, so signing in on a second phone signed both out, and erased what was waiting to be sent. Now each sign-in is a session of its own, with nothing stored about the device. Signing out ends one; a password reset ends them all, which is also what to do about a lost phone.
- **How long it lasts (Q245):** 90 days after the app last refreshed it, since MoniMata works without being opened. The web console keeps 7, for its admin access.
- **Kept through a crash (Q249):** Redis, where the hub keeps sign-ins, writes them to disk as they change, so a crash or a restart signs nobody out (monimata-admin#9).
- **A lost answer:** when the hub's answer to a refresh doesn't arrive, the old refresh token still works, so a bad connection no longer signs anyone out.
- **Pushes end with the sign-in:** at any sign-out, an expired one included, the phone gives up its push token. The API can't be told once a sign-in has expired, so its pushes used to keep coming. Signed out offline, the phone does it at its next start.

## iOS polish (Q246–Q248)

Found by running the app in iDroid. The rule behind it: lean on the platform's own controls, and keep our branding where they allow it.

- **Header buttons (Q246):** the platform's own, icons only, with no circle of ours (`headerActions`). iOS puts a header's buttons in one glass pill, which our outlined circles fought with. The icons stay Untitled UI. Android has Material's plain icon buttons. The Plan's own header isn't a navigation bar and keeps its outlined ones.
- **The segmented control on iOS (Q247):** ours, on liquid glass, the chosen segment tinted lime. Apple's own would force its font and a white label on lime. Where there is no glass (before iOS 26, and on the first iOS 26 betas) it is flat, as on Android.
- **Plain lists on sheets:** a sheet is a container already, so a list on one has none of its own: rows run from edge to edge, with hairlines that start at the text, and the chosen one has a check but no tint. The sheet sees to it, for every `ListGroup` and `ListRow` on it. On a screen, `<ListGroup plain>` does the same.
- **The Plan greets by first name:** the full name was cut short, and too formal.
- **Scrolling (Q248):** in iDroid, Transactions scrolled at about 46 frames a second, against 88 for a list of Apple's. Three changes, measured with over 400 rows by switching between versions inside one running app. In iDroid, on a phone already slowed by heat, they took it from 25–26 frames a second to 33–37; the row changes alone reached 29–31. The rest of the figures are the emulator's:
  - **A touch rests 100 ms on a row before it shows as pressed**, Android's own wait inside anything that scrolls. Before, nearly every fling marked the row it began on, and the animation took a fifth of the JavaScript thread. This holds for every contained list.
  - **Rows aren't cut to their corners on iOS**, where uneven corners need a mask, drawn off-screen again for every frame. Android's ripple still needs the cut.
  - **Transactions is a `FlashList`**, which uses rows again as they scroll off. Its slowest frames take about half as long (the 95th percentile 55 ms, from 100) and JavaScript is held up about 40% less. A typical frame is no faster, and the very fastest flings can show a short gap before rows arrive (3–7% of the list, on a slow processor), which `FlatList` never did. None showed in iDroid. The other lists are short, and stay `FlatList`.

## 7m. Review

The core loop, and MoniMata's main departure from YNAB: **Transactions** arrive on their own with a **Prediction**, and the user confirms them quickly in **Review** (Q160). **Review** holds **Predictions** to confirm, uncategorised **Transactions**, possible **Transfers**, **Refunds** and duplicates, and alerts to place. It must feel effortless and a little like a game: haptics, motion and a sense of progress throughout.

Four pull requests (Q250): **7m** is Review itself, **7m2** the pushes and the nudge, **7m3** the Streak, and **7m4** Undo in Review's header and Confirm on an iPhone with the app closed (Q269–Q271, described with what they change).

### 7m: Review itself (Q250–Q256)

- **Always visible (Q141, Q240, Q255):** a badge on the Transactions tab with how many there are to review; a "12 to review" card at the top of that tab, in place of the To review filter; the Plan's banner, before its problems; and the first row of Spotlight's Needs attention, in place of Figma's own card (`106:23268`). The widget comes in 7s.
- **A full screen (Q254),** not Figma's sheet: it's a place to work through, with an end.
- **Groups first:** **Transactions** of the same **Merchant** with the same **Prediction**, settled in one tap. Tapping one shows them, to leave some out or choose another **Category**. "Confirm all" confirms every group that has a **Prediction**. Two have the same **Merchant** when the merchant list or the cleaned **Description** says so, never because the spelling is similar.
- **Then a deck of cards** for the rest, one question each: which **Category**, whether it's a **Transfer** or a **Refund**, whether two are the same payment. Swiping right says yes, left is for later. Buttons do the same, and screen readers have only those. A line above the deck says cards can be swiped until the user has done it, and the first card that goes both ways leans each way once.
- **Everything can be undone (Q269):** a button in Review's header takes back the last answer or card put off, then the one before, for as long as Review is open. What comes back goes on top, from the side it left. An answer there shows no snackbar, which moved under the next card every few seconds and had to be caught in time; only what goes wrong is said. Confirming anywhere else still has a snackbar with Undo. A wrong tap corrected later replaces that choice, so the user's rule is worked out from what stands.
- **A Category the Plan doesn't have (Q252):** when a **Merchant**'s **Category Kind** is missing, Review offers to add it. Nothing is made until it's tapped. If the user files that kind's **Merchants** under one **Category** of their own ("Chop money"), that is where the next one is predicted instead.
- **Added by hand, then reported (Q251):** a **Bank Alert** takes the place of a **Transaction** added by hand with the same **Account**, amount and direction within a day, unless the two name different **Merchants**. The user's **Category**, **Memo** and words stay. When several could match, or the alert came first, Review asks "Is this the same payment?".
- **Refunds (Q253):** a reversal goes back where it was spent, as a **Prediction**. Other money in from someone the user has paid stays in Ready to Assign while Review asks.
- **Cash withdrawn (Q256):** a **Transfer** is suggested only when the Plan has a cash **Account**. Otherwise it's spending like any other.
- **Outside Review:** a **Prediction** reads "Eating out?" in lists. A **Transaction**'s own screen confirms it, or opens Review at its card. Changing a **Category** there offers to file the same **Merchant**'s others.
- **The merchant list (Q162, Q167):** stays a hand-edited file grown by pull request, from what we notice ourselves and from support. Its entries have a **Category Kind** and a display name. No report reads across users' **Descriptions**.

### 7m2: Pushes and the nudge (Q257–Q262)

- **Pushes (Q148, Q163, Q168, Q257):** every **Transaction** that arrives without the user sends one: **Bank Alerts**, and repeats MoniMata records. None for what the user adds, and a statement keeps its single push. Pushes for the same account stack under one notification (a group on Android, a thread on iOS).
- **What it says (Q177, Q260):** "₦5,000.00 at Shoprite", then "Groceries? ₦35,000.00 left this month." in the user's voice, never the bank balance. Each phone tells the API its hide-amounts setting with its push token, and while it's on, that phone's pushes leave amounts out.
- **Buttons:** Confirm and Change for a **Prediction**, Choose category for spending without one, Assign for **Income**, Change for one filed by the user's rule or as a bank charge. A **Transfer**'s says where the money went. One with a question for Review opens it at that card.
- **Confirm (Q259, Q270):** it works with the app closed; the push goes away, or says it didn't go through and can be tried again. On Android the app's own code answers it, signed in. On iOS a native module (`modules/ios-pushes`) does, with a pass that came in the push. JavaScript can do it there too: on iDroid it confirmed with the app closed, in 8 seconds on a development build against 1 for the module. But `expo-notifications` tells iOS it's done at once, so a real iPhone may pause the app first, and the module asks iOS for the time (Q272). The pass allows only that, for a week, and goes only to iPhones. Signing out takes the pushes off the phone.
- **The other buttons open the app (Q271):** choosing a **Category** takes the whole list, and assigning takes the Plan.
- **Quiet hours (Q258):** what comes in during them arrives as one push when they end, which opens Review if any of it needs the user. A single one gets its own push.
- **Not in Updates (Q261):** the **Transaction** is the record. Notifications has a "Transactions" switch.
- **The evening nudge (Q141, Q262):** at 19:00, when **Transactions** wait in Review and at most once a day. It stops after three evenings without an answer, until the user next reviews something.
- **On Android, a native module** (`modules/android-pushes`) has expo-notifications draw every push. While the app isn't on screen Firebase draws it instead, with no buttons and no stacking. The ways without one are worse: a push sent as data only, with its title inside, shows nothing through Expo's push service (tried on the emulator), and having JavaScript draw each push starts the whole app for every one.

### 7m3: Streak

- **What counts (Q135, Q263, Q264; widened by Q358 and Q359, under 7v):** one review counts the day, however many still wait, as in Bunpro and WaniKani: someone with hundreds from their first **Statement** isn't made to clear them. Opening the app never counts. A **Streak** starts with the first review, and again the same way after a break. A quiet day, when nothing waited in **Review** at its end or all that did came in after 19:00, keeps a **Streak** without adding to it, and doesn't use the free day: nothing was done, and nothing could be. **Bank Alerts** waiting for an **Account** don't hold a day back, undoing an answer doesn't take the day away, and acting from a push counts.
- **The free day (Q265):** one missed day a week, Monday to Sunday, keeps the **Streak** without adding to it, on its own. A second that week ends it, and nothing is pushed about that.
- **Where it shows (Q267, Q268, Q320):** in **Review**, and as a number on the user's picture in the **Plan**'s header. There its flame is grey until the day counts, and nothing else is said about it: no banner, no warning. Without a **Streak** the picture is on its own. In **Review** the day's first answer shows it for a moment above the buttons, without stopping the next answer or covering what it asks; finishing **Review** celebrates it in full, with more for 7, 30, 100 and 365 days. Nothing on the Transactions tab: a money app shouldn't press it on people. Profile (7q) and the widget (7s) are its other places; `/dev/streak` has it, with each celebration to replay.
- **The sheet (Q169):** this week, the best **Streak**, the free day and the rules, each beside the mark its days have in the week. It says to review each day, never that one review is enough. A tap on the moment opens it, and it opens by itself the first time a **Streak** starts.
- **The evening nudge (Q266):** names the **Streak** ("Review today to keep your 12-day streak"), isn't sent on a day that already counts, and goes out whatever the daily limit, which is now 5 by default.
- **Stored** as one row a day in the API's `streak_days`, on the user's clock; the numbers are worked out from them. The auth hub's `users.streak`, which counted sign-ins, is dropped, so everyone starts from zero.

## 7n. AI categorisation

The last tier of the categorisation pipeline, with the user's own AI key.

- **Screen:** AI predictions (`/ai-settings`). Without a key: what it does, the providers (Gemini, OpenAI, Claude) and what they see. With one: when it was added, how many **Transactions** it filed this month, a link to the provider's usage page, replace and remove. No Figma frame: it's built from the settings pages' parts.
- **What the provider sees (Q176, Q275):** each **Transaction**'s tidied **Description**, without what's left of account and reference numbers, and the **Plan**'s category names; never amounts, balances, dates, accounts or **Memos**. Only what came from a bank is sent, never what the user typed. The names of people in **Descriptions** aren't filtered out, since telling them apart would go wrong, and the page says so before a key is added.
- **One key (Q273):** adding another replaces it. It's checked with a real, made-up question first, which shows the key, its credit and the model all work.
- **It runs by itself (Q274):** on each new **Transaction** nothing else could place, and once on what's waiting when a key is added. No button, and no message when it's done.
- **Google's free plan (Q276):** the sheet says that Google uses what it's sent, and that people there may read it, before a Gemini key is added.
- **Models (Q277):** one small one for each provider, named in `llm.py`, so they change without an app update.
- **Usage (Q278):** a count for the month and the provider's own page. The table of tokens per **Transaction** is gone.
- **A key that stops:** a refused one isn't used again until it's replaced. One without credit is tried with each new **Transaction**, and works through what waited once there is some. One Update either way, which opens the page.
- **Where it's found (Q279):** Profile, and that Update.
- **Legacy:** `ai-settings`, without its "Run AI" and token figures.

## 7o. Receipts and quick actions

- **Fill in from a receipt (Q280, Q281, Q283):** a row on Add transaction and Edit transaction. The user picks a screenshot from Photos or a PDF from Files (no camera, Q282), it's read while they wait, and the form fills in for them to check and save. Nothing is added before they do. On Edit it's read for that **Transaction**: it corrects what was misread, and replaces "Something's wrong" (Q175, Q227).
- **Whose it is (Q287):** a **Receipt** comes from the payer's bank as often as the user's, so both sides are looked for among the **Plan**'s **Accounts**, whatever their bank. Both the user's own: it fills in a **Transfer**. Neither: "This receipt isn't for an account in your plan. Add that account first." The app never names the banks it can read. One that can't be read leaves the form to fill in by hand. A PDF that only holds a picture is read like a screenshot.
- **Already there (Q284):** it opens that **Transaction** and says "You already have this one." When it could be any of several, it can still be saved, and **Review** asks. A **Bank Alert** or **Statement** that arrives after a **Receipt** takes its place, as it does one added by hand.
- **What's kept (Q179):** the **Transaction** says it came from a **Receipt**. The file itself isn't kept or attached.
- **A Statement's result (Q288):** the account page says how it went once it's read ("12 added, 85 already here"), and its push doesn't show over that page. The Update counts as read.
- **Quick actions (Q286):** Add transaction, Upload receipt and Review, from holding the app's icon. Each is a link into the app (`plugins/withShortcuts.js`). iOS gives the pressed item to native code only, so `modules/ios-shortcuts` follows its link; there's no third-party package.
- **Legacy:** `upload-receipt` and the quick actions in the root layout.

## 7o2. Sharing to MoniMata

- **Without leaving the other app:** Share, MoniMata, "Sent to MoniMata", and the user stays where they were. It's read in the background, and a push says what was added or why not.
- **What can be shared (Q285, Q291):** images and PDFs up to 5 MB, 10 at a time. MoniMata tells a **Receipt** from a **Statement**, and finds its **Account** in any **Plan** the user is in. A **Receipt**'s **Transaction** is added as a **Bank Alert**'s is, with no other check (Q289), and both sides the user's make a **Transfer**. A **Statement** goes to its **Account**.
- **The push:** one for each file. For a new **Transaction** it's the usual one, with its buttons. Otherwise an Update: it's already there, its **Account** isn't in the **Plan** or is closed, or the file can't be read. These go at once, in quiet hours and with their switches off too, because the user is waiting for them. So does a **Statement**'s result, uploaded in the app or shared.
- **In place of the sign-in:** only the app's JavaScript has that, and it isn't running. The app leaves the phone an upload pass each time it opens (`@/lib/sharing`), which can only give MoniMata a file. It lasts 90 days, like a sign-in, and goes at sign-out. Without one: "Open MoniMata and sign in, then share it again."
- **Android** (`modules/sharing/android`): a share target with no screen copies the file and shows the message, and a background job sends it. Offline, it waits: "MoniMata will get it when you're back online". It has to be native: a share otherwise opens the app, which is what `expo-sharing` does with it.
- **iOS (Q290)** (`modules/sharing/ios`, added to the Xcode project by `plugins/withShareExtension.js`): a share extension of our own. iOS always shows one's own screen, so ours is a small card that sends the file, says "Sent to MoniMata" and closes. Offline, it says so and can try again. The pass is in an App Group, so it can only be tested with a signed build.
- **Legacy:** the share intent in the root layout.

## 7p. Reflect

The **Reports**, on the Reflect tab. In three PRs: 7p has the figures, the tab, the chart and Spending; 7p2 the other **Reports**; 7p3 what a new user needs to get something from them.

- **The Reports (Q292):** Spending, Income and spending, Net worth, Age of money, and what repeats. Budget performance is dropped, since the Plan and Spotlight show it, and so are the daily and weekly cash flow. The share of **Income** kept and the average spending a day carry over from legacy. From YNAB: **Income** by who paid it, monthly averages, and a plain verdict ("On average, you're spending less than you make.").
- **What counts:** the same in every **Report** (`app/services/reports.py`). **Income** is money in without a **Category**. Spending is everything with a **Category**, plus money out without one, so a refund given a **Category** comes off it. A split counts by its lines. **Transfers**, starting balances and the adjustments MoniMata records itself are neither. History before an **Account**'s **Start Date** counts (Q152).
- **The tab:** this month's **Income**, spending and what's left over as plain rows, each compared with the same days of last month (Q294: "₦12,000 less than by 26 Nov"), then a card for each **Report**, which opens it full screen.
- **A Report's screen (Q293, Q297):** a range (6 months, 1 year, All), a bar for each month, the figures as rows, and an "Understanding…" part in plain words. It opens on this month. Tapping a bar shows that month, and tapping it again shows them all together. A dashed line marks the monthly average, which leaves out this month and the first one, since neither is whole.
- **Spending:** by **Category** or by **Merchant**. Tapping one opens its own chart with its **Transactions**.
- **Filter (Q295):** one sheet with **Categories** and **Accounts**, on Spending and on Income and spending. It clears when the user leaves.
- **Charts (Q297, in place of Q139):** our own bars, drawn with views and Reanimated (`BarChart`). Victory Native needs a newer Skia than Expo SDK 58 has, and the bars are all we need.
- **Departures from Figma** (`160:45156`, `172:45876`, `183:46315`): the bars are tapped in place of a tooltip, and the range replaces Month and Preset. The month and its arrows are gone, since the chart is how a month is chosen. No Assets and Debts tiles: figures are rows, and MoniMata has no loans.
- **Closes:** the Reflect tab.

### 7p2: the other Reports

- **The tab:** its first card is Income and spending, this month against last, and opens that **Report**. Net worth, Age of money and what repeats have a card each. Net worth's stays away until an **Account** counts in it, and Repeats' until something does.
- **Income and spending (Q292, Q297):** two bars a month, lime for **Income** and slate for spending, with a thin curve for what's left over, which goes below zero. Spending a day and the share of **Income** kept go under the figures they come from. Under the chart: the monthly average with its verdict, and who paid. Below zero the chart ends just past the lowest value, so a small dip leaves the bars their room. Tapping a payer opens what they paid. It takes in the legacy cash flow. **Income** has no **Category**, so a filter by **Category** narrows only the spending, and what's left over isn't shown with one.
- **Net worth (Q301)** (`183:46610`): a bar for what the user has at the end of each month, and a red one with a curve for the net only when an **Account** is overdrawn. What it changed by is under the total, away from the chart's figures. It goes back as far as the **Statements** do, by the balances the bank printed. An **Account** nothing is known about yet is "Not known", and what it already held when it joined isn't counted as a gain. The Accounts tab's net worth card opens it.
- **Age of money (Q296):** the YNAB way: how long money sat before it was spent, oldest first, averaged over the last 10 payments. The **Plan**'s **Accounts** are one pot. Money spent before it came in is 0 days old, which keeps a sliver on the chart so it doesn't look like a month that isn't known.
- **Letting a bar go:** months of Net worth and Age of money don't add up, so tapping the chosen bar again comes back to now.
- **What repeats (Q232):** from `/reports/repeats`: what goes out and comes in each month, and each one with its next day, soonest first. Tapping one opens its latest **Transaction**.
- **Departures from Figma** (`183:46610`): no Assets and Debts tiles, since figures are rows and MoniMata has no loans, and bars are tapped in place of a tooltip.
- **Closes:** "Reflect lists what repeats" and "Net worth over time".

### 7p3: Reflect for new users

- **Sort your history (Q299):** a row on Spending opens **Review**'s grouped list for past **Transactions**, by **Merchant**. Each answer teaches a rule, and the user's AI key helps. It never touches the Plan, the **Streak**, **Review**'s badge or **Nudges**. Only money out without a **Category** is asked about, since a **Prediction** there is taken as it is and money in is **Income**. Every **Merchant** is in the list, even with one **Transaction**, the one most was spent with first. An answer in **Review** files the same **Merchant**'s history too, and never the other way round.
- **Old transfers (Q300):** paired by themselves when exactly one matches: the same amount, opposite ways, between the user's own **Accounts**, within a day. When several could, "Sort your history" asks. It can be undone on the **Transaction**. Past money out never pairs with money in that counts, which would take that out of the **Plan**.
- **Uploading a Statement (Q302):** Reflect offers it until there are three months to show ("See further back. Upload a bank statement."), finding the **Account** from the file as sharing does. Account added offers it beside Set up alerts.

## 7q. Profile, plan settings, deleting an account and Help

Four PRs (Q303).

### 7q: Profile

- **One page (Q304):** Profile `183:48675` and Settings `183:46194` are one page, opened by the avatar on the Plan, with nothing in it twice. The **Streak** and Age of money are its first rows; the Accounts and Net worth tiles are on the tabs already. Then what's about the app (Notifications, AI predictions, Appearance, App lock, About) and what's about the account (Personal details, Sign out).
- **Personal details (Q305):** the name; the email, which moves only after a code sent to the new address comes back, and the old address is told; and the password, set with an emailed code, so it works for someone who signs in with Google or Apple. Setting it ends the sign-ins on other phones. The username is shown as the **Forwarding Address** and never changes, since the user's Gmail filter sends to it. No phone number, which the auth hub forgets, and no photo.
- **Appearance (Q306):** as the phone is set, light or dark. It's given to the platform, so native menus, sheets and the keyboard follow it.
- **App lock (Q307):** off until turned on. The phone's own fingerprint, face or PIN, asked for at once when the app opens, after a minute away, and on coming back to it still locked. Dismissing it leaves an Unlock button and Sign out, which is also how someone gets to another account. The app is covered while it isn't in front, and `modules/android-app-switcher` keeps its picture out of Android's app switcher, which takes it before JavaScript hears of leaving. It belongs to the user on that phone, and signing out ends it.
- **Sign out** always asks from Profile, where the row is easy to tap by mistake.
- **About:** a full page, as in the legacy app: the logo and tagline, the version, the source code and its licence, the terms and privacy policy, and who makes it: Desktop Technologies Limited, a private company registered in Nigeria (Q316).
- **Left out:** alternate app icons (Q308, `183:46958`), and number and date formats (Q309).
- **Closes:** the avatar opens Profile, its Notifications and AI predictions rows, the **Streak**'s row, Sign out.

### 7q2: Plan settings

`183:47216`, from the **Plan**'s ⋯ menu: the **Plan**'s name and currency, export, fresh start and deleting it.

- **Export transactions (Q165):** a CSV of the **Plan**'s **Transactions**, for the Data Protection Act's right to take your data. Every **Member** can take it. It says whether each one counts in the **Plan**, and each part of a **Split** has its own row. The phone keeps the file only until the next export, the app's next start or signing out.
- **Plan currency (Q173):** changeable while the **Plan** has no **Transactions**, otherwise shown as fixed. "Open a new plan for another currency" is there when it's fixed (7r).
- **Fresh start (Q180):** happens inside the same **Plan**. Every account's **Start Date** moves to that moment with its current balance, so everything before becomes history (in **Reports**, no longer counted, out of **Review**); assigned money is cleared, and **Ready to Assign** becomes the accounts' total. Categories, **Targets**, repeats, **Members** and the user's rules stay. Net worth keeps its past, since an account remembers its first **Start Date**. Undo has nothing left to undo, and the **Plan**'s earlier **Nudges** are marked as read. A warning sheet confirms it. Only the **Owner** can, there's no undo, and the warning offers the export first (Q310).
- **Deleting a Plan (Q310):** only the **Owner** can. Deleting the only one leads to the questionnaire, which makes another. A phone that shows a **Plan** deleted on another one moves to the user's next **Plan**, or to the questionnaire.

### 7q2b: The Streak on the Plan, and the eye everywhere

- **The Streak (Q320):** a small badge on the lower edge of the user's picture in the **Plan**'s header, so the greeting and name keep their room on a narrow phone. The flame is grey until today counts, everywhere the **Streak** is shown (Profile and its sheet too). A tap still opens Profile, which has the rest.
- **The eye (Q321):** one setting, as before, now on every screen that's mostly amounts: beside the figure on the **Plan**, Accounts, an **Account** and a **Category**; beside the title on Transactions and Reflect; and in the header of each report and of a **Category**'s transactions. Age of money has none, since it shows days. No privacy levels: hiding some amounts and not others is one more thing to set up and to get wrong.

### 7q3: Deleting an account

- **Delete account (Q165, Q318), as built:** one page, from Profile and from the paywall. It says what goes, then offers what to do first: export each **Plan**, a fresh start instead, and cancelling a store subscription that still renews. The reason for leaving is one row with a menu, on "Rather not say" until it's changed. A code emailed to the user confirms it: someone who signs in with Google or Apple has no password to ask for. Afterwards the phone is signed out and erased, and the same page says it's done and what's left to stop.
- **How it deletes:** the auth hub checks the code, has RevenueCat forget the customer, has the API erase the **Plans** only they belong to (`POST /erasure`, with a one-minute token only the hub can sign), then removes the user, and everything keyed to them goes with the row. If a step fails, the account is still there and the same code works again. A shared **Plan** stays with its other **Members**; when its owner leaves, the **Member** who has been there longest becomes the owner, of those who have a subscription of their own if any do, so it doesn't lock (7r2).
- **The paywall, on the way:** it waits until it knows what to offer, where a new account used to see "Subscribe" for a moment before its free trial. Someone whose subscription has ended is told so when they sign in on another phone, too, and isn't offered a second trial.
- **On the website (Q317):** Google Play also wants a page that works without the app. The website's delete-account page (`monimata-web`, `src/pages/delete-account.astro`) becomes a form in two steps: the email, then the code the auth hub sends to it, typed on the same page. The site stays static and public: a small script calls the auth hub, and nothing in it is secret. The hub gives the same answer whether or not the email has an account, limits how often it can be asked, and allows the site's address (`CORS_ORIGINS`). The form it replaces posted to a placeholder address, and its copy described bank connections and goals MoniMata doesn't have.
- **What the page lists:** what is stored (the auth hub's name, email, username and sign-in; **Plans** and **Members**, categories, **Targets**, assigned money and moves, **Accounts** with encrypted account numbers, **Transactions**, the user's rules and the fingerprints of their **Descriptions**, Nudges, push tokens, questionnaire answers, the encrypted AI key and how many **Transactions** it filed this month, subscription status, held alerts for up to 30 days, and reports of misread alerts, which name no one), what isn't (alert emails, **Receipts**, **Statements**), the third parties (Sentry, RevenueCat and the stores, Expo, Apple and Google push), the 30 days, the store subscription and shared **Plans**.
- **When (Q311):** at once, after a page saying what goes and a confirmation. The paywall leads there too, and to the export, so nobody has to pay to leave: the export route answers without a subscription. Backups are gone within 30 days.
- **Usernames (Q312):** a deleted one is never given out again, since alerts may still be forwarded to it. Only a one-way fingerprint is kept, and the policy says so. The page reminds the user to remove their Gmail filter. Alerts that still come are dropped quietly: the API answers 200, so neither Cloudflare nor Sentry sees an error, and the address isn't logged.
- **Reason for leaving (Q313):** one tap from a short list, and it can be skipped. Kept only as how many people gave each reason in a month, tied to no one, with no free text.
- **The email worker:** its reports to Sentry leave out who an alert was from and to, and Cloudflare keeps no log or trace of each email, since those name both.
- **Apple:** revoking Sign in with Apple needs a key from the Apple account, which waits on its recovery.
- **Privacy policy (Q174):** rewritten from the same list in the same website PR. The one it replaces said MoniMata doesn't collect bank account numbers, listed a phone number, date of birth and school nobody stores, and left out **Bank Alerts**, **Receipts**, **Statements**, the AI provider and the third parties. It says the servers are in the United Kingdom, and who hosts them (Q316): they move there before launch.
- **Fake alerts (Q319), in a PR of its own (7q3b, built):** anyone who knows a user's alert address can email it a made-up alert, and neither the sender nor the text of an email proves who wrote it. An alert counts only with the bank's own signature (DKIM), or when the user forwarded it from the address they sign in with. Cloudflare checks signatures as an email arrives and writes the result on top; the worker passes that on, and the API decides (`apps/api/README.md`, "Who sent an alert"). Anything else is dropped without a word to the user or to whoever wrote it. A real OPay alert keeps its signature through a Gmail filter's forwarding. The other banks haven't been seen signed yet, though all publish a policy against forged mail (DMARC): if one's alerts come unsigned, Sentry says which bank.
  - **Left as it is:** someone could forward a genuine alert of their own, about a real payment on their account, to another user's address. It would wait in that user's Review like any alert, or be held for an account they don't have.
  - **For Help (7q4):** an alert forwarded by hand has to come from the address the user signs in with.

### 7q4: Help

- **Help center** `183:48126`, opened from Profile, in tabs (Q314): **Watch** has the videos, **Read** the guides and the blog's posts with their covers and reading times, and **Support** a card to write to us, then the **FAQs**, each opening to its answer. Watch and Read lead with one large picture: the latest video, and the guide to start with. YNAB's layout, in place of the frame's coloured tiles. A tab shows once it has something in it, so Watch comes with the first video. **Listen** goes between Read and Support when there are podcasts.
- **An article is drawn by the app** from Sanity's raw content, with its own text and components, so it follows dark mode and large text and can be read offline once loaded. Its margins are 24 dp, wider than a page of cards, which keeps a line within Material's 40 to 60 characters. The API (`/help`) turns Portable Text into a short list of blocks the app knows, and drops anything else, so a new kind of block can't break an older app. A picture opens larger in the browser.
- **Videos** are on YouTube and play in the app; the player is the only web view. Those under Watch are Sanity's own type, `video` (title, link, description, date), and each has a page that plays it at once. An article can have videos inside it too, which load only once they're tapped. Offline, a video says it needs a connection. On an iPhone the player has no full-screen button, since closing it left every header's back button out of place on iDroid; Open in YouTube is under it.
- **On the website too:** each article links to the same one there, to open or to share. Another article's link opens in the app, and one the app doesn't have offers the website's page.
- **MoniMata links open the app:** `monimata.ng/guides/…` and `/blog/…` open the article when the app's installed (App Links and Universal Links), signed in or not, with the app or the welcome screen behind it to go back to. The website serves a file for each platform. Android's lists the certificate of the releases on GitHub; Google Play signs with its own, so that one is added at store release (step 8).
- **FAQs:** the hub's schema has Show on Website and Show on Mobile. The app shows only those marked for it, and the website leaves out only those marked not for it.
- **The Streak article (Q169)** is written in Sanity.
- **The Plan's "Watch how it works"** opens Getting Started. It says "Read" until that article has a video.
- **Support (Q315):** by email to support@monimata.ng, with the app's version already in it; where there's no email app, the address is copied. support@ and privacy@ reach the team's own inbox. BrainText answering customers from the same articles comes after, as its own step.
- **Closes:** the Plan's "Watch how it works".

## 7r. Several plans

One PR each for several **Plans** (7r), **MoniMata Together** (7r2) and sharing day to day (7r3) (Q322).

- **The Plans page (Q328):** opened by Switch plan in the Plan's ⋯ menu and by the **Plan**'s name on Profile. It lists every **Plan** with its currency, the open one checked; tapping another opens it on this month. The Plan's header doesn't name the **Plan**: nobody should have to remember which one they're in to find the way out of it.
- **A new plan (Q327):** a name, a currency, and either the open **Plan**'s categories, without its **Targets** or money, or a basic set. No questionnaire.
- **Another currency (Q173):** where a **Plan**'s currency is fixed, Plan settings offers "Open a new plan for another currency". Add account offers the **Plan** the user has in the account's currency, or a new one, and keeps what was typed.
- **Nudges and pushes (Q88):** with several **Plans**, each **Nudge** names its own. What it leads to opens in that **Plan**, and so does a push and its buttons, apart from Confirm, which leaves the user where they are.
- **Switching:** each tab starts afresh, the selected one at once and the others when next shown. On the emulator's development build, with every tab in use, that holds the app up for about 1.8 seconds, against 3.3 with all four together.
- **Closes:** Open plan, nudge rows naming their plan, a new plan for another currency.

## 7r2. MoniMata Together

- **Screens:** `183:48278`: the people in the **Plan**, inviting someone, sharing the link. It opens from Plan settings, since it's about one **Plan**; Figma has it on Profile. It's a page rather than a sheet, without Figma's bar of places taken, and the phone's share sheet does both Share and Copy link.
- **How many (Q324, Q333):** the **Owner** and up to three people they invite, counted across all the **Owner**'s **Plans**. Figma shows five in all.
- **One subscription (Q334):** inviting people is part of the MoniMata subscription, with nothing more to buy, as in YNAB. This replaces the separate Together subscription of Q172 and Q323. The free trial includes it too (Q335); if it ends without a payment, everyone loses access, as when a subscription ends.
- **Who pays (Q172, Q325):** the **Owner**'s subscription gives every **Member** access to the shared **Plan** and no other: a private one needs their own subscription. The auth hub grants it: its access token has `acc`, when access from any of them ends, and `own`, when their own does.
- **What each sees (Q336):** only the **Plans** they were given access to. Paying for someone shows nothing of the **Plans** they have themselves.
- **Sharing another Plan (Q337):** with someone who's in one already, the **Owner** picks their name instead of sending a link. They get an Update to say yes to, and still count once.
- **Inviting (Q326):** one link per person, used once, good for 7 days, which the **Owner** can cancel. For someone without the app it opens a page on the website, `/join`, and they tap it again once it's installed. That page can't know who the invite is from, so the picture a chat shows with it is the same for all of them (`public/images/invite.png`, a placeholder for now).
- **Joining:** the page says that everyone in the **Plan** sees all its **Accounts** and **Transactions**. It skips the questionnaire and the paywall. An **Account** the joiner already has in their own **Plan** (Q332) is named there; joining closes it in theirs, and its alerts go to the shared one. Someone who isn't signed in signs up or in first, and the phone keeps the invite until they have.
- **Roles (Q178):** the **Owner** pays, invites and removes **Members**, can delete the **Plan**, and can hand it over before leaving, only to a **Member** with a subscription of their own (Q329). Every **Member** can do everything else: assign, review, add accounts, edit categories and **Targets**. When a **Member** leaves or is removed, the accounts they added are closed in the shared **Plan** (Q171) and are free to add to their own (Q154).
- **When the Owner's subscription ends (Q330):** every **Member** is told so plainly, and what they can do about it. The **Plan** locks for everyone: the Plans page says whose subscription ended, and any **Member** can still export it. The **Owner** can still hand it to a **Member** who pays (Q337).
- **With one Plan locked and another not (Q337):** the app opens the one that isn't. Someone in a shared **Plan** without a subscription of their own sees their own **Plan** locked, and New plan explains why they need one and leads to it. The paywall then says what they came for, "A plan of your own" or "Open … again"; that a subscription ended is only on the page that locks someone out.
- **One open plan per Account:** an **Account** is open in one **Plan** at a time. Closed in one, it can be added to another; reopening it is refused while it's open elsewhere.

## 7r3. Sharing day to day

- **Review together (Q170):** **Review** belongs to the **Plan**, so either **Member** can clear it, and a **Transaction**'s details show who added it and who confirmed it, once the **Plan** has more than one person in it. Only the one who answered can undo it. A person's **Streak** counts a day when they review something in any **Plan** they belong to. It's quiet when nothing waited in all of them, whoever cleared it.
- **Who hears of it (Q170, Q331):** every **Member** gets a shared account's transaction pushes; when one acts on it, it disappears from everyone's phones, their own included. A memo alone doesn't count while it still waits in **Review**. The morning's summary of a night's transactions stays, since it's about several. A file someone shares answers only them. **Nudges** go only to the person who spent.
- **Joint accounts (Q154):** a joint account lives in the shared **Plan**, and its **Transactions** are recorded once when both **Members** forward its alerts: by the bank's reference, or for alerts without one, such as charges, the same amount, moment and balance.
- **AI categorisation:** each person's key sees only the **Transactions** that came from them.
- **Seeing each other's changes:** the WebSocket from 7l.

## 7s. Widgets

Home-screen widgets: the app keeps working when it isn't open.

- **Widgets (Q136):** `expo-widgets` (SwiftUI and Jetpack Compose through Expo UI), built for iOS and Android together, tested on Android first and on iOS once the Apple account is back. Five: transactions to review with the **Streak** (opens **Review**), **Ready to Assign** or a chosen category's **Available**, **Top Priorities**, Everyday Spendings, and quick capture (Add transaction, Upload receipt). They show the **Plan** that's open in the app.
- **The category (Q342):** chosen on the Widgets page, from Profile, on both platforms: one for each **Plan**, whichever phone it is. An iPhone could ask on the widget itself, but Android couldn't.
- **Up to date with the app closed (Q343):** a transaction's push, or one being taken back, starts the app's JavaScript to read their figures again, only when there's a widget on the home screen. iOS decides when that happens. Someone who turned transaction pushes off sees changes the next time they open the app.
- **Amounts always show (Q344, changed):** whatever hide amounts and App lock say. The app locks as soon as it's left, so a widget that followed it would always be hiding its figures, and someone who forgot they hide amounts would have a widget that says nothing. The Widgets page says so.
- **Background:** solid, 90%, 80% or 70%, on the Widgets page, for all of them, on Android only: an iPhone puts its own background behind a see-through one. See-through, all text is in the main colour, which keeps a contrast of 4.5:1 over any wallpaper down to 70%; red, amber and grey don't.
- **Type:** Material 3's scale, by role as in `typography.md`: a widget's figure is `headlineSmall`, a count on its own `displaySmall`, a row's name `bodyLarge` and its amount `bodyMedium`.
- **Pictures in Android's widget picker:** `assets/widgets`, drawn by the widgets themselves with sample figures. Take them again when a widget's design changes.
- **A new month:** last month's amounts give way to "It's a new month. Open MoniMata to see it.", and the flame goes grey at midnight. iOS is told the days ahead; Android draws the widgets again every hour.
- **No gauge:** Android's widgets can't draw one, so Everyday Spendings has what's left and a bar for each category, on both.

## 7t. Subscriptions

Real store products, managing the subscription from Profile, and 7d's open checks on the Samsung and iOS. How the stores are set up, and what to check: [subscriptions.md](subscriptions.md). One subscription, monthly or yearly, which includes **MoniMata Together** (Q334).

- **Once a subscription ends (Q338, built):** the API stops working in the **Owner**'s **Plans** at once, with an hour's margin in case word of a renewal is late. Forwarded alerts and statements aren't recorded or held, and there are no pushes, **Nudges**, evening reminder, "gone quiet" Update or AI filing. Repeats still come in, without a push, and what waits in a locked **Plan** doesn't cost a **Streak**. An alert that could be for a locked **Plan** or an open one is still asked about, never guessed. A statement fills the gap afterwards, and the locked **Plan**'s sheet and the paywall say so.
- **Price (Q345, Q346):** ₦1,000 a month or ₦10,000 a year, converted by the store for other countries, with a month free on either.
- **Subscription, on Profile:** whether it's monthly or yearly, when it renews or ends, and what a trial will cost. Cancelling and paying another way are done in the store, which it opens. Someone covered by another's subscription is told whose.
- **Changing between monthly and yearly:** in the app on Android, since Google Play has no page for it; on Apple's page for an App Store one. One rule for both ways: it changes at once, and nothing is charged until the day it would have renewed.
- **A payment that fails:** said as that, with the day it must be fixed by, not as a cancellation.
- **The terms:** rewritten on the website, in the privacy policy's style.

## 7u. App updates

Before the first release, because a build without the first two can't be given them later.

- **An update that's needed:** the API answers 426 to versions below `MIN_APP_VERSION`, and one page covers the whole app (`UpgradeCover`), with a button to where this copy came from. For changes an old version can't work with, never to hurry people. Transactions waiting to be sent stay on the phone and go after the update; the page says so.
- **What the API checks:** every request that names a version, so new routes can't be forgotten. One without a version isn't the app's: webhooks, the auth hub, and the iPhone's own code for pushes and shared files, which have no page to show. The auth hub has no check: signing in must always work, and the app's first request to the API after it brings up the page.
- **Fixes over the air:** `expo-updates` with EAS Update sends JavaScript and images without a store review, from the Mobile Update action in GitHub. `runtimeVersion` is the fingerprint of the native code, so an update reaches only the builds it fits. It's taken the next time the app opens, never under the user. Free up to 1,000 phones a month that download one, then $19 a month for 3,000.
- **A new version, not needed:** a row on Profile that leads to the store, and no pop-up. On Android only Google Play can say whether there's one for this phone, through a small native module (`modules/android-play-updates`). On iOS Apple's public lookup says it.
- **Testers with the APK from GitHub:** it's signed differently from Play's, so Play can't update it. Their page leads to GitHub's releases, and they get fixes over the air. They get no row on Profile.
- **The API after release:** the rule is in `CLAUDE.md`, API changes.

## 7v. Before the launch

What using the app turned up (Q355–Q369). Seven pieces, a pull request each: the targets form, Underfunded, income against Cost to be me, the **Streak**, onboarding data, the store listings, and the other ways to fill.

- **The targets form (Q356):** a weekly **Target** is needed by a day from Monday to Sunday, a monthly one by the 1st to the 31st or the last day, and only yearly ones and ones by a date have a calendar. The days of the month open under the row as a grid, since a menu of 32 fills the screen. Without a choice it's Sunday, or the last day; the 29th to 31st are the last day of a shorter month. Saving or removing one closes the sheet at once.
- **Underfunded (Q360):** what a **Category** needs is worked out in one place, and the **Plan** shows it and filling moves it, so they agree. It's the least that gives its **Target** what it asks, covers overspending, and pays the **Repeats** still due this month, with or without a **Target**. A **Target**'s money is there to pay its **Repeats**, so the two aren't added together. Overspent **Categories** are filled first, then what's needed by a day this month, soonest first (a weekly **Target** once for each week), then monthly **Targets** needed by the last day, then those of later months; two alike go in the **Plan**'s order. YNAB's step for credit cards has nothing to do here. Snoozing quiets a **Category**'s **Repeats** too, but not overspending.
- **Saving by a date:** a yearly **Target**, or one by a date, asks for an equal share each month and nothing more once it has it. Setting another amount aside counts what earlier months assigned since the last one, and a yearly one whose date has passed goes on to next year's. One by a date asks for nothing once its month is over, until it gets a new date (Q365).
- **Income (Q357):** Edit plan compares the Monthly income the user typed with Cost to be me: "Left over" or "Short by". Without any income it asks for it. The Monthly targets row is gone (Q366): it was what targets ask this month, not in an average one, and under Left over it read as something else to subtract. A **Target** by a date counts what's saved already, so it costs the same every month instead of more as its date nears. Each group's menu has New category, with that group chosen.
- **The Streak (Q358, Q359):** adding a **Transaction**, by hand or from a **Receipt**, and editing one count the day as reviewing does. Deleting one, assigning money, uploading a **Statement** and a **Repeat** adding itself don't. An empty day is quiet only for someone whose **Bank Alerts** are working; for anyone else it's missed, because nothing would ever wait for them and their **Streak** could never end. The free day stays. Marking a **Transfer**, splitting and setting a **Repeat** are edits. When one of these is what makes the day count, the same moment shows as in **Review** (Q367), above the snackbar on the screen the user is back on, and the first time ever the sheet opens by itself. The evening nudge still stops after three evenings without a review, whatever the user adds. While all of someone's **Plans** are locked, every day is quiet.
- **Onboarding data (Q362, Q364, Q369):** anonymous counts of the question people reach, where they heard of MoniMata and their goals, never their debts, household, name or email. The app sends them to our API, which passes them to our own Umami, so the app holds no address or script for it. Umami has a website of its own for the app, apart from monimata.ng's, and sees only the API: no person, phone or address, and nothing that ties two counts together. A phone counts each question once, the end of the questions, and then create account, the paywall and Your plan is ready. Those three count only on a phone that finished the questions, as someone with an account can sign in straight to the paywall. The table of answers goes: nothing reads it.
- **The store listings (Q363):** the words, the pictures' rules and both privacy forms are in `docs/STORE_LISTINGS.md`. The pictures are the real app with one made-up month, the same as the website's. The iPhone's come from an iPhone build, and Google Play goes first.
- **The other ways to fill (Q361):** "Fill what targets need" becomes "Auto-assign", with YNAB's six options, each showing what it would move. Averages cover up to 12 months.

## 8. Release 0.9.0

Maestro flows (sign in, assign, add a transaction, review), the iOS pass (blocked on Apple account recovery), a Samsung pass, an accessibility sweep, `MIN_APP_VERSION=0.9.0` on the live API (older apps can't work with it), the date in `CHANGELOG.md`'s two 0.9.0 headings, store builds, the website's delete-account page and privacy policy live (Q165, Q174), the App Store privacy labels and Google Play data safety form matching that policy (crash logs and a random installation ID included), a release build's crash seen in Sentry with its lines of code readable, Google Play's signing certificate in the website's `assetlinks.json`, so its links open the app from Play, and the App Store's address in the website's `src/lib/stores.ts`, for the page invites open without the app.

## Figma frames already built

Onboarding and auth `42:6709` to `74:19496` (7a–7d); Home `42:6292`, Spotlight `74:20213`, its empty states `115:35106` and `115:35606`, Month picker `74:21437` (7e, 7i); Recent moves `107:24033`, Overspent categories `109:24545`, Cover overspending `110:25020` and `110:25585`, Categories recent moves `115:31004` (7g); Filter view `100:22721`, Edit plan `110:26202`, Monthly income `110:26748`, New category `110:27910`, Reorder `112:29528`, Hide group `112:29945` (7h); category detail `115:30538`, target `115:31139` (7i).

Not built: the loan target `115:32858` and Car loan `156:42570`, `156:42869` (no loans), Choose payee `127:38541` (no Payees).

## Legacy features

Every legacy screen, and where it lands. The legacy app is at `../monimata-v1/apps/mobile/app`.

| Legacy                                                                     | Lands in                                 |
| -------------------------------------------------------------------------- | ---------------------------------------- |
| `(auth)/*`: welcome, sign in, register, forgot and reset password          | Done (7a–7c)                             |
| `(auth)/onboarding`, `budget-seed`                                         | Done (7c)                                |
| `(tabs)/budget`, `(budget)/budget-edit`, `(budget)/target/[categoryId]`    | Done (7e–7i)                             |
| `(tabs)/nudges`, `(profile)/notification-settings`                         | Done (7f); the nudge detail sheet (Q138) |
| `(tabs)/index`: home dashboard (balance, month in and out, streak card)    | Plan and Reflect; streak in 7m3          |
| `(tabs)/accounts`, `(profile)/bank-accounts`                               | 7j, statement upload in 7k2              |
| `(profile)/gmail-filter`                                                   | 7k                                       |
| `(tabs)/transactions`: every transaction, search and filters               | 7l (Q137); a tab (Q240)                  |
| `(transactions)/add-transaction`, `transaction/[id]`, `split-transaction`  | 7l                                       |
| `(transactions)/category-transactions`                                     | 7l                                       |
| `(transactions)/categorize-blitz`, `cluster-detail`, `categorize-queue`    | 7m                                       |
| `(profile)/ai-settings`                                                    | 7n                                       |
| `(transactions)/upload-receipt`, quick actions                             | 7o                                       |
| the share intent                                                           | 7o2                                      |
| `(reports)/*`                                                              | 7p                                       |
| `(profile)/profile`, `edit-profile`, `about`, biometric lock (7q); `hub/*` | 7q4                                      |
