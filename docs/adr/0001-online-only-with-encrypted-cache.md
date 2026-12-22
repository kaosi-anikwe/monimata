# Online-only mobile app with an encrypted on-device cache

The mobile app is online-only: the API is the single source of truth and every change needs a connection, except a new **Transaction** the user adds, which waits on the phone until it can be sent. The app keeps the server data it last loaded in an encrypted on-device cache, so it opens instantly and stays readable offline. Login, subscriptions and most features already required the server, so offline-first was paying for sync, conflict handling and a split data layer to keep a promise the app could not keep. The cache is encrypted (MMKV, with its key in the iOS Keychain / Android Keystore) because the app holds financial data and phones are often stolen. v1 already encrypted its local data with SQLCipher, and this keeps that property.

## Considered Options

- **Offline-first with WatermelonDB + SQLCipher, holding a 90-day window locally** (v1). We dropped it: the sync protocol, on-device migrations and the split between local (recent) and server (older) data cost more than they gave once the app needed the server anyway.
- **Queueing every change made offline.** Rejected: it brings back conflict handling, and a queued change shows a wrong **Ready to Assign** until it reaches the server. New **Transactions** are the exception: cash is spent where there's often no signal, and quick capture is built for that moment. A new **Transaction** can't conflict with anything, and it counts in no figure until the API has it, so the figures stay the server's.
- **Unencrypted cache, relying on the phone's disk encryption.** Rejected for the reason above.

## Consequences

- The `/sync/pull` and `/sync/push` endpoints are removed. Work that only happened inside them moves to REST routes and scheduled jobs.
- The cache is keyed by user, and everything that belongs to a user is erased on logout or user switch.
- A new **Transaction** added offline shows as waiting to send and is sent when the phone is back online; the API ignores a second copy of it, so a retry never records it twice.
