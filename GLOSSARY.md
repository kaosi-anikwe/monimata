# MoniMata

MoniMata is a zero-based budgeting app for Nigerians, modelled on YNAB: every naira of income is given a job before it is spent.

## Language

**Plan**:
The month-by-month record of how much money is assigned to each **Category**, owned by one or more users.
_Avoid_: Budget

**Ready to Assign**:
Money the user has received that has not yet been assigned to any **Category** in the **Plan**.
_Avoid_: TBB, To Be Budgeted, unassigned, free money

**Category Group**:
A named group of **Categories** in the **Plan**.
_Avoid_: Section, group (on its own)

**Category**:
A named job for money in the **Plan**, belonging to one **Category Group**.
_Avoid_: Envelope, bucket

**Assigned**:
The money given to a **Category** in one month of the **Plan**.
_Avoid_: Budgeted, allocated

**Activity**:
The total of the transactions in a **Category** in one month.
_Avoid_: Spent, spending

**Available**:
The money left in a **Category** for a month: what carried over from the previous month, plus **Assigned**, plus **Activity**.
_Avoid_: Balance (reserved for accounts), remaining

**Target**:
How much a **Category** needs, and by when, so the user knows what to assign.
_Avoid_: Goal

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

**Bank Alert**:
A bank's notification email about a transaction, which MoniMata turns into a transaction.
_Avoid_: Notification, SMS, alert (on its own)

**Report**:
A read-only view that summarises past money movement, such as spending breakdown, cash flow or net worth.
_Avoid_: Reflect (the label of the tab that holds the **Reports**), insight, analytics
