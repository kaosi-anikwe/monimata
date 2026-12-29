# MoniMata

MoniMata is a zero-based budgeting app for Nigerians, modelled on YNAB: every naira of income is given a job before it is spent.

## Language

**Plan**:
The month-by-month record of how much money is assigned to each **Category**, used by one or more **Members**.
_Avoid_: Budget

**Member**:
A person who can use a **Plan**. Every **Plan** has one **Owner**; the others are invited.
_Avoid_: Collaborator, partner, user (when the **Plan**'s people are meant)

**Owner**:
The **Member** who can invite and remove other **Members**, hand the **Plan** over, or delete it. Their subscription covers everyone in it.
_Avoid_: Admin, creator

**MoniMata Together**:
Sharing a **Plan** with up to three invited **Members**. It's part of the one MoniMata subscription, and the **Owner**'s covers everyone in the **Plan**.
_Avoid_: Family plan, household, joint budget

**Invite**:
An **Owner**'s offer of a place in one **Plan**, for one person: a link used once, or, for someone in another of the **Owner**'s **Plans**, an Update. It lasts seven days.
_Avoid_: Referral, request

**Ready to Assign**:
Money the user has received that has not yet been assigned to any **Category** in the **Plan**.
_Avoid_: TBB, To Be Budgeted, unassigned, free money

**Category Group**:
A named group of **Categories** in the **Plan**.
_Avoid_: Section, group (on its own)

**Category**:
A named job for money in the **Plan**, belonging to one **Category Group**.
_Avoid_: Envelope, bucket

**Category Kind**:
What a **Category** from a plan template is for (eating out, fuel, data), kept when the user renames it, so MoniMata can recognise **Merchants** for it.
_Avoid_: Type, role, canonical category

**Assigned**:
The money given to a **Category** in one month of the **Plan**.
_Avoid_: Budgeted, allocated

**Activity**:
The total of the **Transactions** in a **Category** in one month.
_Avoid_: Spent, spending

**Available**:
The money left in a **Category** for a month: what carried over from the previous month, plus **Assigned**, plus **Activity**.
_Avoid_: Balance (reserved for accounts), remaining

**Target**:
How much a **Category** needs, and by when, so the user knows what to assign.
_Avoid_: Goal

**Underfunded**:
A **Category** that still needs money assigned this month, for its **Target** or for a **Repeat** that's still due.
_Avoid_: Short, behind

**Auto-assign**:
Assigning to every **Category** at once, in one of six ways: Underfunded, Assigned last month, Spent last month, Average assigned, Average spent, and Reduce overfunding, the only one that takes money back.
_Avoid_: Fill, quick budget

**Spotlight**:
The view of the **Plan** that shows the user's **Top Priorities** and the **Categories** that need attention (overspent or underfunded).
_Avoid_: Highlights, attention list

**Top Priority**:
A **Category** the user has marked as one they never want to miss, shown first in **Spotlight**.
_Avoid_: Favourite, pinned category

**Article**:
A short piece of financial-literacy content shown to the user in the app.
_Avoid_: Post, Nugget, Wisdom Nugget, Hub

**Nudge**:
A personalised message from MoniMata about the user's own spending, prompted by their transactions.
_Avoid_: Alert, notification, tip

**Account**:
A savings, current or cash account in the **Plan** whose **Transactions** MoniMata records.
_Avoid_: Wallet, bank account (on its own)

**Start Date**:
The day an **Account** starts counting in the **Plan**, with its starting balance. Its earlier **Transactions** are kept for **Reports** only.
_Avoid_: Opening date

**Transaction**:
Money coming into or leaving an **Account**, recorded from a **Bank Alert**, a **Receipt**, a **Statement** or by the user.
_Avoid_: Entry, record

**Description**:
The text the bank, a **Receipt** or the user gives a **Transaction**.
_Avoid_: Narration, payee

**Merchant**:
Who a **Transaction** was with, read from its **Description**. **Transactions** with the same **Merchant** are reviewed together and predicted alike.
_Avoid_: Payee, recipient, vendor

**Memo**:
The user's own note on a **Transaction**.
_Avoid_: Note, comment

**Income**:
Money coming in that goes to **Ready to Assign**.
_Avoid_: Inflow, credit (on its own)

**Refund**:
Money coming in that the user gives a **Category**, adding back to that **Category**'s **Activity** instead of going to **Ready to Assign**.
_Avoid_: Credit (on its own)

**Transfer**:
Money moved between two **Accounts** in the same **Plan**, including cash withdrawn into a cash **Account**. It has no **Category** and changes neither **Ready to Assign** nor any **Activity**.
_Avoid_: Internal transfer; "transfer" for money sent to someone else, which is spending

**Repeat**:
A **Transaction** that comes back on a schedule: every day, week, two weeks, month or year. Each new one is a copy of the one before it, and stands in for the bank's own until a **Bank Alert** or **Statement** reports it.
_Avoid_: Recurring rule, template, scheduled transaction

**Prediction**:
The **Category** MoniMata has chosen for a **Transaction** that the user hasn't confirmed yet. It counts in that **Category**'s **Activity** straight away.
_Avoid_: Suggestion, guess, auto-category

**AI Key**:
The user's own key to an AI provider (Gemini, OpenAI or Claude), which makes **Predictions** for what MoniMata can't place itself.
_Avoid_: Credential, BYOK, token

**Review**:
The **Transactions** waiting for the user: **Predictions** to confirm, uncategorised ones, possible **Transfers**, **Refunds** and duplicates, and **Bank Alerts** MoniMata couldn't place.
_Avoid_: Categorise, queue, inbox

**Streak**:
The run of days the user kept up with their **Transactions**. A day counts once they review, add or edit one. One missed day a week keeps the run without adding to it, and so does a day with nothing to review for someone whose **Bank Alerts** are working.
_Avoid_: Score, check-in

**Reconcile**:
To agree an **Account**'s balance with the bank's, recording any difference as an adjustment **Transaction**.
_Avoid_: Sync, update balance

**Bank Alert**:
A bank's notification email about a **Transaction**, which MoniMata turns into a **Transaction**. It counts only when the bank signed it or the user forwarded it from their own address.
_Avoid_: Notification, SMS, alert (on its own)

**Forwarding Address**:
The user's MoniMata email address that receives their forwarded **Bank Alerts**.
_Avoid_: Inbox, linked email

**Receipt**:
An image or PDF of one payment that the user gives MoniMata to read a **Transaction** from.
_Avoid_: Slip

**Statement**:
A bank's PDF of an **Account**'s **Transactions** over a period, which the user gives MoniMata to read them from.
_Avoid_: History, export

**Report**:
A read-only view that summarises past money movement, such as spending breakdown, cash flow or net worth.
_Avoid_: Reflect (the label of the tab that holds the **Reports**), insight, analytics
