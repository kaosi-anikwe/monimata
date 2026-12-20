# Money is stored in milliunits

Every amount the API stores, returns or accepts is an integer count of **milliunits**: thousandths of the plan's currency, the scale YNAB uses. ₦1,234.56 is `1_234_560`; ¥500 is `500_000`; KWD 1.250 is `1_250`. Until 0.9.0 amounts were kobo (hundredths), which fits naira but not currencies with three decimals, and which would have needed every stored amount rescaled whenever a plan changed between currencies with different decimals.

A plan has one currency (any ISO 4217 currency in use, `app/core/currencies.py`). Changing it relabels the amounts and converts nothing, because a budget's past amounts are what was actually spent.

## Consequences

- The currency's own decimals decide only how an amount is shown, typed and rounded. A calculation that divides (a target spread over months, an average for auto-assign) rounds up to the currency's smallest coin: a kobo, a yen, a fils (`app/core/money.py`).
- The app formats amounts with the plan's currency and never shows or accepts more decimals than it has.
- Bank-alert parsers read naira from Nigerian banks and still produce kobo; `ParsedTransaction.amount` converts at that boundary, and notifications about bank alerts show naira. How a foreign-currency account fits a plan is decided with the Accounts screens.
- Nudge-rule money thresholds are milliunits. They are absolute amounts, so a rule written for naira means something different in another currency; how rules work across currencies is decided with the nudges screens.
