# Subscriptions

One subscription, by the month or by the year, with a free trial of a month. Each store sells it, [RevenueCat](https://www.revenuecat.com) tells the auth hub who has it, and the hub's record is what gives access. Prices live in the stores, never in the code.

| Where                                | Monthly                            | Yearly             |
| ------------------------------------ | ---------------------------------- | ------------------ |
| Google Play, subscription `monimata` | base plan `monthly`                | base plan `yearly` |
| App Store                            | `monimata_monthly`                 | `monimata_yearly`  |
| Price in Nigeria                     | ₦1,000                             | ₦10,000            |
| Other countries                      | the store converts the naira price | the same           |
| RevenueCat, the default offering     | the Monthly package                | the Annual package |

RevenueCat's entitlement is `monimata_subscription`. The app and the hub tell monthly from yearly by the product's name, so it must contain "month" or "year".

## Setting up Google Play

Google changes its menus. If one isn't where this says, search for its name at the top of Play Console.

### 1. Upload a build

Play lets you create a subscription only once it has a build that can sell one.

1. Open MoniMata in Play Console (or create it: an app, free, package `ng.monimata`).
2. Make the file: `eas build --platform android --profile production` in `apps/mobile`, then download the `.aab` from expo.dev. It's the same build the release workflow makes.
3. **Test and release → Testing → Internal testing → Create new release.** Upload the `.aab` file, then save and roll it out.
4. On the **Testers** tab, make an email list with your own Google account in it.

Only people on that list can install it. It isn't public.

**Play rejected version 0.8.0 (18), in July 2026,** as a personal loans app that asked for the phone's storage. The app no longer asks. So that it isn't judged that way again:

- In **Policy and programs → App content → Financial features**, check that nothing about loans is ticked. MoniMata doesn't lend, or lead anyone to a lender. If nothing listed fits a budgeting app, choose "My app doesn't provide any financial features".
- In every track, make sure version code 18 and any before it are under **Not included**. **App bundle explorer** should show each one as inactive.

### 2. Create the subscription

**Monetize with Play → Products → Subscriptions → Create subscription.** Product ID `monimata`, name MoniMata. IDs can never be changed or used again, so check the spelling.

Add two **base plans**, both auto-renewing:

| Base plan ID | Billing period | Price in Nigeria |
| ------------ | -------------- | ---------------- |
| `yearly`     | Yearly         | ₦10,000          |
| `monthly`    | Monthly        | ₦1,000           |

For each one:

1. Choose every country, set the price in naira, and let Play convert it for the others.
2. Grace period: 7 days. Someone whose payment fails keeps MoniMata while Google tries again.
3. When someone changes plan: **charge at the next billing date**. The app tells people this.
4. Resubscribe: allow.
5. **Activate** it.

Then add an **offer** to each base plan: ID `free-trial`, for **new customers who have never had any subscription in this app**, with one phase, a free trial of 30 days. Activate both offers.

If Play offers to let people pause a subscription, turn it off: the app says nothing about pausing.

### 3. Make yourself a tester

**Settings → License testing.** Add the Google account that the phone's Play Store is signed in to. From then on its purchases in MoniMata are free, and the purchase sheet says it's a test. **Anyone not on this list pays for real, even on the internal test.**

### 4. Let RevenueCat read Play

Do this early: Google can take up to 36 hours to accept a new key. RevenueCat's guide has pictures: [Set up Google Play service account credentials](https://www.revenuecat.com/docs/service-credentials/creating-play-service-credentials).

1. In Google Cloud, in the `monimata` project, enable **Google Play Android Developer API**, **Google Play Developer Reporting API** and **Cloud Pub/Sub API**.
2. Create a **service account** with the roles **Pub/Sub Admin** and **Monitoring Viewer**, then make a JSON key for it. Pub/Sub Editor isn't enough: RevenueCat also has to let Google Play publish to the topic.
3. In Play Console, **Users and permissions → Invite new user**, with the service account's email. Give it, for the whole account: view app information, view financial data, and manage orders and subscriptions.
4. In RevenueCat, add a **Play Store** app with the package `ng.monimata`, and upload the JSON file there.

The JSON file is a secret. Upload it to RevenueCat and nowhere else: not to the repository, and not in a chat.

5. RevenueCat then shows a **topic** for Google's notifications. Paste it in Play Console under **Monetize with Play → Monetization setup → Real-time developer notifications**, and send a test. Without it, news of a cancellation or a renewal comes late.

If RevenueCat can't add Google Play as a publisher even with Pub/Sub Admin, the company's Google Cloud organisation is probably blocking accounts from outside it: see **IAM & Admin → Organization policies → Domain restricted sharing**, which is on by default for organisations made since May 2024.

### 5. Connect the products in RevenueCat

1. **Product catalog → Products:** import `monimata:yearly` and `monimata:monthly` for the Play Store app.
2. **Entitlements → `monimata_subscription`:** attach both.
3. **Offerings → the default one:** put `monimata:yearly` in the Annual package and `monimata:monthly` in the Monthly one, beside the Test Store's.
4. **API keys:** copy the Play Store app's public key, which starts with `goog_`. This one isn't a secret: every copy of the app has it.

## Setting up the App Store

It needs the company's Apple Developer account, and a signed build to test with. Apple changes its menus too.

### 1. Agreements

In App Store Connect, **Business**: accept the **Paid Apps Agreement** and fill in the bank account and tax forms. Until it says Active, the app finds nothing to sell. The **App Store Small Business Program** lowers Apple's share to 15%, and has to be applied for.

### 2. Create the subscriptions

Open MoniMata, then **Monetization → Subscriptions**, and create one **subscription group** called MoniMata. Both subscriptions go in it, so nobody can pay for two at once.

| Product ID         | Duration | Price in Nigeria |
| ------------------ | -------- | ---------------- |
| `monimata_yearly`  | 1 year   | ₦10,000          |
| `monimata_monthly` | 1 month  | ₦1,000           |

A product ID can never be changed or used again. For each one:

1. Choose every country, set the price with Nigeria as the base, and let Apple work out the others. If Apple has no exact match, take the nearest price: the app shows whatever the store says.
2. Add an **introductory offer**: free, for 1 month, in every country, with no end date. Apple gives each person one per group, so nobody has a second trial by changing plan.
3. Add a display name and a description in English. The group needs a display name too.
4. Add a screenshot of the paywall, for Apple's reviewers.

Then, for the group:

- Put both on the **same level**. A change between monthly and yearly then starts at the next renewal, as on Google Play.
- Turn on the **billing grace period**. Apple has no 7 days, so choose 3, the nearest.

The first subscriptions are reviewed together with a version of the app: add both to that version before submitting it.

### 3. Let RevenueCat read the App Store

1. In RevenueCat, add an **App Store** app with the bundle ID `ng.monimata`.
2. In App Store Connect, **Users and Access → Integrations → In-App Purchase**, make a key. Upload the file (`SubscriptionKey_….p8`) to RevenueCat's **In-app purchase key**, with its Key ID and Issuer ID. Purchases don't work without it.
3. On the same page, **App Store Connect API**: make a key with **App Manager** access, and upload it (`AuthKey_….p8`) to RevenueCat too. It lets RevenueCat import the products.
4. In RevenueCat's settings for the app, under Apple's server notifications, choose **Apply in App Store Connect**. If that fails, copy the address into **App Information → App Store Server Notifications**, for both production and sandbox, as version 2.

Each file can be downloaded only once, and both are secrets: upload them to RevenueCat and nowhere else. RevenueCat's guides have pictures: [in-app purchase key](https://www.revenuecat.com/docs/service-credentials/itunesconnect-app-specific-shared-secret/in-app-purchase-key-configuration), [App Store Connect API key](https://www.revenuecat.com/docs/service-credentials/itunesconnect-app-specific-shared-secret/app-store-connect-api-key-configuration), [server notifications](https://www.revenuecat.com/docs/platform-resources/server-notifications/apple-server-notifications).

### 4. Connect the products in RevenueCat

As for Google Play, with `monimata_yearly` and `monimata_monthly`: import them, attach both to `monimata_subscription`, and put them in the default offering's Annual and Monthly packages. The App Store app's public key starts with `appl_`, and isn't a secret.

## The keys in EAS

EAS builds don't read `.env`. Each platform's public key is a variable there, for both environments that release builds use:

```sh
eas env:create --name EXPO_PUBLIC_REVENUECAT_ANDROID_KEY --value goog_… --environment production --environment preview --visibility plaintext
eas env:create --name EXPO_PUBLIC_REVENUECAT_IOS_KEY --value appl_… --environment production --environment preview --visibility plaintext
```

A build keeps the values it was made with, so one made before this can't sell anything: its paywall says subscriptions are unavailable. Never set the Test Store key there.

## Testing purchases

### On Google Play

In `apps/mobile/.env`, set `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY` to the `goog_` key, leave `EXPO_PUBLIC_REVENUECAT_TEST_KEY` empty, and restart Metro. The development build on a phone then buys from Google Play. Put the Test Store key back to go back.

Google shortens everything for testers: a free trial lasts about 3 minutes, and a month about 5, renewing six times at most. The purchase sheet offers test cards, one that always works and one that never does. [Play Billing Lab](https://play.google.com/store/apps/details?id=com.google.android.apps.play.billingtestcompanion), an app from Google, lets the same account have the free trial again.

| Check                                                                   | What should happen                                                                     |
| ----------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Start the yearly trial from a new account                               | Google's sheet says ₦10,000 a year after the trial. The app opens                      |
| Profile → Subscription, during the trial                                | Yearly, when the trial ends, and ₦10,000 a year after                                  |
| Wait for the trial to end                                               | It renews, and the page says Renews                                                    |
| The email 2 days before a trial ends                                    | It comes at once, since a tester's trial is shorter than 2 days                        |
| Change to monthly, then back to yearly                                  | Google charges nothing now, and the page changes                                       |
| Cancel in Google Play, then come back to the app                        | "You've cancelled", with when it ends                                                  |
| Subscribe again in Google Play before it ends                           | The page says Renews again                                                             |
| Let a cancelled one end                                                 | The paywall says the subscription has ended, without a free trial                      |
| Subscribe with the card that works, then change to the one that doesn't | "Google Play couldn't take your payment", then the app locks once the time to pay ends |
| Restore purchase, after installing the app again                        | The app opens                                                                          |
| Buy with the card that declines                                         | An error, and nothing opens                                                            |

### On the App Store

This needs a signed build on an iPhone: a development build, or one from TestFlight.

1. In App Store Connect, **Users and Access → Sandbox**, add a test account, with an email that has no Apple account.
2. For a development build, set `EXPO_PUBLIC_REVENUECAT_IOS_KEY` in `apps/mobile/.env`, leave the Test Store key empty, and restart Metro.
3. On the iPhone, turn on **Developer Mode**, then sign in with the test account at **Settings → Developer → Sandbox Apple Account**. The phone's own Apple account stays as it is.

Nothing is charged, and time is shortened: by default a month lasts 5 minutes and a year an hour. The test account's settings in App Store Connect can change that, clear its purchases so that it gets the free trial again, and make its payments fail.

Go through the table above, with these differences:

- Changing between monthly and yearly, and cancelling, are done on Apple's own page, which the app opens.
- There's no card that declines: use the test account's setting for failed payments.

## Before release

- [ ] The `goog_` key in EAS, as `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`, for the production and preview environments
- [ ] RevenueCat's webhook pointing at the live auth hub, with its `REVENUECAT_WEBHOOK_AUTH`
- [ ] One real purchase by someone who isn't a tester, then refunded in Play Console
- [ ] The App Store set up and checked as above, with the `appl_` key in EAS as `EXPO_PUBLIC_REVENUECAT_IOS_KEY`, once the Apple account is back
