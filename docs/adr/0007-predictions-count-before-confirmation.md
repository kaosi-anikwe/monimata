# Predictions count before the user confirms them

When MoniMata chooses a **Category** for a **Transaction**, the **Transaction** counts in that **Category**'s **Activity** straight away, as a **Prediction** waiting in **Review**. Only the user's own rule, while every choice they made for that **Merchant** agreed, and recognised bank charges are filed without a **Prediction**. MoniMata is a background tool: **Transactions** arrive on their own, and **Nudges** about overspending have to fire when the money leaves, not when the user next opens the app. Holding every guess back until it's confirmed would leave **Available** wrong for days; filing every guess silently would hide the wrong ones.

## Considered Options

- **File every prediction scoring 65 or more without asking** (the API before this decision). Dropped: a confident wrong guess never reached **Review**, so the user never saw it.
- **Count nothing until the user confirms it**, like YNAB's approval of imported transactions. Rejected: the **Plan** and its **Nudges** would lag behind the user's real spending.

## Consequences

- Confirming a **Prediction** changes no figure; changing its **Category** moves the amount from one **Category**'s **Activity** to another's.
- The **Streak** counts a day when the user reviews, adds or edits a **Transaction**, and confirming a **Prediction** is enough, so confirming stays part of the habit. A day their working **Bank Alerts** left nothing to review neither adds to it nor ends it.
