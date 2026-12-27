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

## Testing purchases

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

## Before release

- [ ] The `goog_` key in EAS, as `EXPO_PUBLIC_REVENUECAT_ANDROID_KEY`, for the production and preview environments
- [ ] RevenueCat's webhook pointing at the live auth hub, with its `REVENUECAT_WEBHOOK_AUTH`
- [ ] One real purchase by someone who isn't a tester, then refunded in Play Console
- [ ] The App Store's products and its checks, once the Apple account is back. Changing between monthly and yearly is done on Apple's own page there
