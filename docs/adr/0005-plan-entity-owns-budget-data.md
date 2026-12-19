# Budget data belongs to a Plan, not to a user

Categories, budget months, targets, accounts and transactions belong to a **Plan**, and users reach a **Plan** through membership. Until now every table was keyed on the user. The redesign lets up to five people share a plan and lets one user own several plans (open plan, delete plan, fresh start). Re-keying every table once real data exists would be a risky migration; doing it now, with no users, is a schema change.

## Consequences

- Every API route that touches budget data resolves the current **Plan** and checks the user's membership, instead of filtering on the user.
- The mobile cache is keyed by plan as well as user, and switching plans clears the plan-scoped data.
- Subscription and access decisions attach to the **Plan** ("up to 5 people, one subscription") while sign-in stays per user, in the private auth service.
