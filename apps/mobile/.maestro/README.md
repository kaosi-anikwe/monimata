# End-to-end flows

[Maestro](https://maestro.mobile.dev) uses the app as a person would, on an emulator or a phone, against a local backend. Run them before a release, and after changing one of these:

| Flow              | What it does                                               |
| ----------------- | ---------------------------------------------------------- |
| `sign-in`         | Signs out, tries a wrong password, signs in                |
| `add-transaction` | Adds a payment and finds it in the list, with its category |
| `assign`          | Assigns money to a category, then undoes it                |
| `review`          | Files a payment with no category, then undoes it           |

All but `sign-in` make a plan called "Maestro test" through the API and delete it afterwards, so your own plans aren't touched. They refuse a backend that isn't local (one on `https`).

## Running them

You need:

- [Maestro](https://docs.maestro.dev/getting-started/installing-maestro) and Java 17 or later,
- the API and an auth hub running locally, and a development build of the app that uses them (`.env`),
- Metro running, with the app opened from it once,
- an account there with a password, a subscription and a plan.

```sh
export MAESTRO_EMAIL=you@example.com MAESTRO_PASSWORD=...
npm run test:e2e                          # all of them, about five minutes
maestro test .maestro/assign.yaml         # one
```

The API is expected at `http://localhost:8000` and the auth hub at `http://localhost:8001`. For others, set `MAESTRO_API_URL` and `MAESTRO_CONSOLE_URL`. With more than one device connected, choose one: `maestro --udid emulator-5554 test .maestro`.

They don't run in CI, which has no auth hub: it isn't part of this repository.
