# Transaction Auto-Categorisation — System Reference

MoniMata files incoming **Transactions** through tiers that run from free, deterministic lookups down to costlier ones, and stops at the first that answers. What a tier says is a **Prediction**: it counts in the Plan at once and waits in **Review** until the user confirms or changes it ([ADR 0007](adr/0007-predictions-count-before-confirmation.md)). Terms are those of the root [`GLOSSARY.md`](../GLOSSARY.md).

---

## Overview

```
[Money out]
    │  Merchant read from the Description, kept as Transaction.merchant
    ▼
[1. The user's own rule]       their choices for this Merchant agree → filed, settled
    │                          they differ → their latest, as a Prediction
    ▼
[2. A bank's charge]           SMS charge, transfer levy, stamp duty… → Bank charges, settled
    ▼
[3. The merchant list]         global_merchants.json, by Category Kind
    ▼
[4. Keywords]                  fuel, pharmacy, airtime…, by Category Kind
    ▼
[5. Vector similarity]         rules whose Merchant means nearly the same (pgvector)
    ▼
[6. Heuristic scoring]         rules whose Merchant is spelt nearly the same, scored
    ▼
[7. The user's own AI key]     a later task, only for what is still unknown
    ▼
[No Category]                  Review asks, and may offer to add the Category it needs
```

Only the first two settle a **Transaction**. Everything else is a **Prediction**.

What might be half of a **Transfer** is asked about before tiers 4 to 6, and "last choice", get to guess. Money in doesn't go through the tiers: it is **Income** unless it looks like a **Refund** (below).

| Source (`categorization_source`) | From | Confidence | Waits in Review |
|---|---|---|---|
| `exact_match` | The user's rule, when every choice agrees | 100 | No |
| `bank_charge` | A bank's charge | 100 | No |
| `global_merchant` | The merchant list | 90 | Yes |
| `last_choice` | The user's latest choice, when they differ | 85 | Yes |
| `reversal` | A reversed payment, back where it was spent | 95 | Yes |
| `keyword` | Keywords | 75 | Yes |
| `vector` | Similar meaning | 70–95 | Yes |
| `heuristic` | Similar spelling, scored | 75–100 | Yes |
| `llm` | The user's AI key | 70 | Yes |
| `manual` | The user | | No |

### Key modules

| Module (`app/services/`) | Responsibility |
|--------|---------------|
| `categorization/kinds.py` | **Category Kinds**: what a Category is for, whatever it's called |
| `categorization/merchants.py` | Cleaning a **Description**, the merchant list, a **Transaction**'s **Merchant**, bank charges, withdrawals and reversals |
| `categorization/rules.py` | The user's rules, worked out from their choices |
| `categorization/pipeline.py` | The tiers, suggestions, money in, predicting again |
| `categorization/scoring.py` | Tier 6: `ScoringComponent`, `TransactionTypeRule`, `AmountBracketRule`, `TemporalPatternRule`, `HeuristicEngine` |
| `categorization/embeddings.py` | Tier 5: `all-MiniLM-L6-v2`, `encode()` |
| `categorization/global_merchants.json` | The merchant list |
| `review.py`, `review_undo.py` | What waits in **Review**, the answers to it, and undoing one |
| `ai_filing.py` | Tier 7: what's asked, the answers, and the state of the key |
| `llm.py` | Tier 7: calling Gemini, OpenAI and Claude |

---

## The Merchant

`merchant_key()` reads who the money went to or came from, and `Transaction.merchant` keeps it. In order:

1. the merchant list's name, when it knows the text ("POS CHICKEN REPUBLIC IKEJA" and "CHICKEN REPUBLIC YABA" are both Chicken Republic);
2. otherwise the **Description**'s own words for the other party, without protocol words, references, account numbers and dates.

```
"TRF FROM CHINEDU EZE VIA USSD REF:71625372/IKEJA"  →  chinedu eze
"TRF TO CHINEDU EZE"                                →  chinedu eze
```

Two **Transactions** have the same **Merchant** only when the key is the same. Similar spelling never joins two: "ADE BELLO" and "ADE BELO" are two people. Rules and Review's groups both go by this key.

When the list, or how a **Description** is read, changes, `python -m scripts.refresh_merchants` reads every **Transaction** again. `start.sh` runs it after the migrations, and it does nothing when neither changed.

---

## Category Kinds

The plan templates, the merchant list and the keywords all speak in kinds (`eating_out`, `fuel`, `rent`…), not in names. A **Category** made from a template keeps its kind when it's renamed, so KFC goes to "Eating out" whatever the user calls that. One the user makes gets a kind when its name is a standard one or another common name for it ("Data", "Restaurants": `also` in `kinds.py`), and the Plan has none of that kind yet. The whole name has to match, and a name that could mean two kinds ("Food") is left out.

The list of kinds isn't meant to cover everything a user may think of. A **Category** without one works like any other: it's learned from the user's own choices.

A kind's **Merchants** go to, in order:

1. the Plan's **Category** of that kind;
2. the one **Category** where the user files that kind's **Merchants**, when it's always the same (KFC under "Chop money" says where Domino's goes);
3. one that plainly covers it: Fuel and ride-hailing may go to Transport.

With none of these, **Review** offers to add the **Category**. Nothing is made until the user taps it.

---

## Tier 1: The user's own rule

A `UserCategoryRule` holds a **Merchant**'s **Category** in a Plan. It isn't written when the user taps something: `refresh_rules()` works it out from all the choices that stand, so correcting or undoing one corrects the rule.

- **Every choice agrees:** the next **Transaction** is filed without asking (`exact_match`).
- **They differ, or one was split:** the latest is only a **Prediction** (`last_choice`).

A choice in **Review** also predicts again for what else waits from that **Merchant**.

---

## Tiers 2 to 4: Bank charges, the merchant list, keywords

A bank's own charges are recognised by their words and go to the Bank charges **Category**, when the Plan has one.

`global_merchants.json` maps text to a kind, and to a display name when the text stands for one **Merchant**:

```json
{
  "chicken republic": {"kind": "eating_out", "name": "Chicken Republic"},
  "nnpc": {"kind": "fuel", "name": "NNPC"}
}
```

It's matched by whole words, the most specific entry first. A display name is what lists show in place of the bank's words.

Keywords (`KEYWORDS` in `pipeline.py`) catch what a **Description**, its note or the **Memo** says plainly: airtime, electricity, rent, pharmacy, tuition, fuel, supermarket, restaurant. A merchant named only in the sender's note counts here too, since the money didn't go to it.

---

## Tier 5: Vector similarity

The worker embeds each rule's **Merchant** (`embed_category_rule`) with `all-MiniLM-L6-v2` (384 dimensions, about 90 MB, loaded once per worker). A new **Merchant** goes where the nearest rule does, within a cosine distance of 0.25, which maps to a confidence of 95 down to 70:

$$\text{confidence} = 95 - \frac{\text{distance}}{0.25} \times 25$$

This catches variations such as "chicken republik ija".

---

## Tier 6: Heuristic scoring

Candidates are the **Categories** of the user's rules whose **Merchants** are spelt nearly the same (`rapidfuzz.token_sort_ratio` of at least 60). Each scoring rule then adds or takes away:

| Rule | What it does |
|---|---|
| `TransactionTypeRule` | −100 for money out into a **Category** named for income (salary, dividend, refund, interest) |
| `AmountBracketRule` | By how usual the amount is for the kind, in naira (below) |
| `TemporalPatternRule` | +40 for something paid monthly, when a similar amount was paid about a month ago |

| Kind | Usual | Neither | Unusual |
|---|---|---|---|
| Airtime and data | under ₦10,000: +20 | to ₦50,000 | above: −60 |
| Eating out | under ₦5,000: +15 | to ₦50,000 | above: −30 |
| Transport, ride-hailing | under ₦3,000: +15 | to ₦50,000 | above: −20 |

A total of at least **75** is a **Prediction**. Below that, the **Transaction** goes on to tier 7.

---

## Tier 7: The user's own AI key

Money out from a bank that no other tier could place goes to the user's own AI account, when they've added a key (one each, in `ai_keys`). It runs by itself: for each new **Transaction**, and for everything already waiting when a key is added.

| Provider | Model | Endpoint |
|----------|-------|----------|
| Gemini | `gemini-3.5-flash-lite` | Interactions API |
| OpenAI | `gpt-6-luna` | Responses API |
| Claude | `claude-haiku-5-5` | Messages API |

The models are named in `llm.py`. Each answers as JSON that follows a schema, with thinking off or at its least, and Gemini and OpenAI are told not to store the exchange.

### What the provider sees

- **Sent:** each **Description** as `clean_narration()` tidies it, without what's left of any number, and the names of the Plan's **Categories**.
- **Never sent:** amounts, balances, dates, accounts, **Memos**, ids, what the user typed themselves, or what another **Member** brought in.

**Descriptions** often name people, and those names are sent. The app says so before a key is added.

### How it works

1. `categorize_transactions` leaves what it couldn't place to the `file_with_ai` task, and the push about it waits for the answer. News doesn't wait for a second try.
2. The same **Description** is asked about once, 50 to a request. What may be half of a **Transfer** is left for **Review** to ask about.
3. The model names a **Category** or says "none", as when there's only a person's name. A name that isn't in the Plan counts as none.
4. What still waits by then becomes a **Prediction**. What the user reviewed meanwhile stays as they left it.

The model isn't asked how sure it is, so the confidence is always 70.

### When a provider says no

| What happened | What MoniMata does |
|---|---|
| The key is wrong or withdrawn | Stops using it, and tells the user once |
| The account has no credit | Tells the user once, tries again with each new **Transaction**, and works through what waited once there is credit |
| Too many requests, or the provider is down | Tries again after 1, 5 and 25 minutes, then leaves it for **Review** |
| Our request or its answer was wrong | Logs an error for us, and leaves it for **Review** |

The status alone doesn't tell these apart: OpenAI reports an empty account as "too many requests", and Google a wrong key as a bad request. `llm.py` reads the error codes too.

### The key

It's encrypted with Fernet, decrypted only for a request, and never returned, logged or put in an exception. `PUT /ai/key` first asks its provider one made-up question, so a key that doesn't work is never kept. The key's row counts what it filed this month; nothing is kept about single requests.

---

## Money in

Money in is **Income** and goes to Ready to Assign, unless it looks like a **Refund**:

- **A reversal** ("RVSL…") goes back to the **Category** the same amount was spent from, in the last 30 days, as a **Prediction**.
- **Someone the user has paid before** sent it: it stays in Ready to Assign, so a friend's transfer never inflates a **Category**, and **Review** asks.
- **The user has answered for this Merchant before**, always the same way: that answer holds.

---

## Review

`GET /plans/{plan_id}/review` returns what waits, arranged for the app:

- **`groups`**: two or more **Transactions** of one **Merchant** with the same **Prediction**, settled together;
- **`cards`**: the rest, 50 at a time, each asking one thing (`ask`): `category`, `transfer`, `refund` or `duplicate`;
- **`held`**: bank alerts that wait for an account.

Each has the **Prediction** (`category`), other `suggestions`, or the **Category** to `add`. Suggestions are what the tiers say, then the **Categories** the user spends in most.

Every answer (`/confirm`, `/categorise`, `/others`, `/transfer`, `/not-transfer`, `/duplicate`) returns an `undo_id`. `/undo/{undo_id}` puts everything back as it was, including the rule and any **Category** the answer made, for a day, and refuses when what it would undo has changed since.

---

## Fields on a Transaction

| Field | Description |
|-------|-------------|
| `categorization_source` | Which tier filed it (the table above) |
| `category_confidence` | 0–100, from that tier |
| `confirmed_at` | When the user said so themselves; empty for a **Prediction** |
| `merchant` | The key it shares with others of the same **Merchant** |
| `cleaned_narration` | The **Description** without protocol words, for search and tier 7 |

---

## Extending the System

### Adding a Merchant to the list

Edit `app/services/categorization/global_merchants.json`:

```json
{
  "new merchant": {"kind": "eating_out", "name": "New Merchant"}
}
```

Keys are lowercase and matched by whole words. Leave `name` out when the text stands for many merchants. Keep keys specific enough not to match people's names. **Transactions** already there are read again at the next deploy.

### Adding a keyword

Append to `KEYWORDS` in `app/services/categorization/pipeline.py`: a pattern and a `CategoryKind`.

### Adding a Category Kind

Add it to `CategoryKind` and `KINDS` in `app/services/categorization/kinds.py`, with the name, emoji and group Review offers it with.

### Adding a heuristic scoring component

1. Create a class implementing `ScoringComponent`
2. Append an instance to `HeuristicEngine.components`

```python
class PublicHolidayRule(ScoringComponent):
    def calculate_score(self, context, candidate):
        # Boost gifting categories during festive periods
        ...
        return +25
```

No changes to models, the pipeline, or the database required.

### Adding a new LLM provider

Implement a `_call_<provider>()` function in `app/services/llm.py` following the existing pattern, add the provider string to the dispatch in `call_llm()`, and add a validation path in `validate_api_key()`.
