# An account's Start Date decides what counts in the Plan

A **Transaction** counts in the **Plan** when it's dated on or after its **Account**'s **Start Date**, whatever its source. Earlier **Transactions** are history: kept for **Reports** and to teach predictions, but never counted and never in **Review**. The **Start Date** is the day the **Account**'s starting balance is taken from, so counting what came before would add money that was already spent. A **Statement** uploaded later to fill in missed **Bank Alerts** has to count, or the **Account**'s balance would never agree with the bank's.

## Considered Options

- **"Clean Cut": never count a Statement's Transactions** (the API before this decision). A first **Statement** set the starting balance from its closing balance and its rows were only history. Dropped: a **Statement** covering a gap after the user started was ignored too.

## Consequences

- A **Statement** never moves an **Account**'s **Start Date** or starting balance. The user gave those when adding the **Account**, or its first **Bank Alerts** did.
- An **Account** starts at a moment, not at midnight: what happened earlier on its **Start Date** is already in the starting balance, so it's history. A **Transaction** the user adds by hand on that day counts whatever its time, since they'd only add what the balance is missing.
- Fresh start moves every **Account**'s **Start Date** to the moment it runs, instead of copying the **Plan**. What was already in the **Plan** then is history whatever its date, or one added by hand that day would count again on top of the new starting balance.
- The **Account** keeps its first **Start Date** too (`first_starts_at`), so its worth before the fresh start can still be shown.
