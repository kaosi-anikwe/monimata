# The server is the only place budget figures are calculated

All budget figures (**Activity**, **Available**, **Ready to Assign**, **Target** progress, auto-assign proposals) are calculated by the API. The mobile app displays them and sends changes, and does no budget maths of its own. In v1 the same YNAB rules existed twice, in Python on the server and in TypeScript in `useBudget.ts`. The two copies drifted apart and hid a server bug that counted activity twice. In a budgeting app, these rules are the code most likely to be subtly wrong.

## Consequences

- Anything the UI needs to show before a change is applied (for example an auto-assign preview) comes from an API route, never from a calculation in the app.
- Feedback after a change comes from the server's response or a refetch. Any optimistic update only shows the value the user typed, never a figure derived from it.
