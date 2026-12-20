# Onboarding motion

How the splash, Welcome, intro, questionnaire and auth screens move. Figma has the screens but no motion (no keyframes, no prototype transitions), so this document is the motion spec. Numbers live in one file in code (`src/features/onboarding/stage/poses.ts`); this document explains them.

## The idea: one stage, many pages

The onboarding is one continuous scene, not a stack of screens. A persistent **stage** sits behind every page and holds the things that carry across pages:

| Stage element | What it is                                                                                        |
| ------------- | ------------------------------------------------------------------------------------------------- |
| Backdrop      | Static layers: solid brand green (the splash) over the Welcome gradient, the auth header gradient |
| Glow          | Two radial gradients behind the logo on Welcome                                                   |
| Logo          | The MoniMata mark (`assets/images/logo.svg`), one vector, over a soft pre-rendered shadow         |
| Coins         | Seven naira coins: two small and blurred far behind, three behind the logo, two in front          |
| Panel         | The intro's lime-edged panel that the slide text sits on                                          |
| Sheet         | The rounded card that rises on Create account and Sign in, and follows the page's scroll          |
| Progress      | The questionnaire's back chevron and progress bar (7c)                                            |

Each page declares a **pose**: where each stage element sits (position, scale, opacity), plus its own content. Moving between pages is the stage springing from one pose to the next while the old content leaves and the new content enters. The logo flying from the splash centre to the Welcome hero, and later into the top of the Create account card, is the same image moving, not a cross-fade between two images.

Native stack transitions can't share elements between screens, so the whole flow is **one route** with a step machine (`useOnboarding`, a Zustand store). Android back and the back chevron step backwards with the reverse motion. Answers and the current step persist in device storage, so a killed app resumes where it stopped. Stepping is not a navigation stack, so iOS edge-swipe-back is replaced by the chevron. Leaving onboarding (Start planning, or signing in) is a normal Expo Router `replace` with a fade.

## Feel

Bouncy, physical, never slow. Springs use Reanimated's duration/dampingRatio form:

| Name     | Config                                  | Used for                                                     |
| -------- | --------------------------------------- | ------------------------------------------------------------ |
| `bounce` | `{ duration: 650, dampingRatio: 0.62 }` | Logo and coins moving between poses, cards dropping in       |
| `pop`    | `{ duration: 450, dampingRatio: 0.7 }`  | Content entering (headlines, option rows, chips)             |
| `settle` | `{ duration: 400, dampingRatio: 1 }`    | The sheet rising, progress bar fill: no overshoot            |
| exit     | 160 ms, `bezier(0.23, 1, 0.32, 1)`      | Content leaving: fade and 8 pt drift, quick so it never lags |

Bounce is a deliberate brand choice here. This is the rare, first-impression tier, where delight belongs. Everyday screens after onboarding stay calm.

Content enters with a stagger of 50 ms per item (title, subtitle, then each row or chip), capped at 8 items so a long list never takes more than 400 ms to finish. Forward steps enter from 24 pt to the right; back steps enter from the left.

## Coins hover, continuously

While coins are on screen each one floats on its own loop: a `translateY` of 6 to 10 pt and a `rotate` of 2 to 4°, ease-in-out, alternate, with periods between 2.8 and 4.2 s and staggered start offsets, so they never move in unison. Blurred coins (background) use smaller amplitudes and longer periods, which reads as depth.

Each coin is two nested views: the outer one takes the pose spring (where the coin sits), the inner one runs the hover loop (Reanimated CSS keyframe animation). The two never fight, and the loop needs no JavaScript per frame.

## Intro illustrations build themselves

Every intro illustration is reconstructed from the Figma frame as vectors and views (`src/features/onboarding/intro/`), so each piece can enter on its own and then keep moving like the Welcome coins. A slide's illustration plays the first time the slide is shown (with the page's entrance for slide 1, as it slides in for the others), and its idle loops run only while it's the current slide.

| Slide                  | Entrance                                                                                                               | Idle                                       |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Give every naira a job | The three category cards drop from above, tilted, 110 ms apart (`bounce`); the Assign pill pops on the last            | Cards bob 4 pt out of phase                |
| All your accounts      | The bank card swings in from the left, the cash card from the right; ticks pop and balances rise                       | Cards bob; the haze breathes               |
| Hit your targets       | The rings grow out from the bullseye, inner first; the house pops; the target chips fly in from the sides              | Rings breathe; sparkle dots twinkle        |
| Watch it grow          | Four coin stacks build up coin by coin, each coin landing with a small bounce; the trend line wipes in; the arrow pops | Arrow and net-worth chip bob; dots twinkle |

Pieces enter with transform and opacity only, from a `From` offset (position, rotation, scale from 0.3 or more) springing to rest. `motion.tsx` holds the vocabulary: `Piece` (positioned on the 402 × 540 art board), `Box`, `Enter`, `FadeIn`, `Wipe`.

## Timeline: cold start, signed out

The native splash (solid `#4caf50`, logo centred) hides only once the stage's first frame, which is pixel-identical to it, has drawn. The handoff is invisible.

| Time (ms) | What happens                                                                                           |
| --------- | ------------------------------------------------------------------------------------------------------ |
| 0         | Green layer starts fading out over the gradient (600 ms, ease-in-out)                                  |
| 80        | Logo springs (`bounce`) up and larger, to its Welcome hero position                                    |
| 220–420   | Coins burst from behind the logo to their scattered positions, 40 ms apart, from scale 0.6 / opacity 0 |
| 500       | Headline and subline rise in (`pop`, stagger 60 ms)                                                    |
| 650       | Get Started and the sign-in link rise in                                                               |
| ~1100     | Everything settled; coins are hovering                                                                 |

Buttons accept taps as soon as they're visible. Nothing waits for the animation to finish.

A cold start part way through the questionnaire resumes at the saved step: the same opening, with that page's content rising in instead of Welcome's.

## Timeline: cold start, signed in

With a plan: the same opening (green fades to gradient, logo bounces) without coins or Welcome content, then the stage fades and scales slightly (to 1.04) as the app's first screen fades in under it. About 800 ms in total. It never waits on the network: the app opens from the cache (ADR 0001) underneath. Signed in without a plan (a Google or Apple account that hasn't finished the questionnaire), the stage plays the signed-out opening into the questionnaire instead; without a running trial or subscription, into the paywall.

## Hand-off: signing in (Q68)

A returning user who signs in (or subscribes again from the lock screen) gets the same curtain, without the splash: the Welcome gradient fades in over the last page in 180 ms, the logo bounces, and "Welcome back, Ada" rises in under it. The curtain lifts after about 1.1 s, so the line can be read. A new account arrives through "Your plan is ready" instead, which is its own welcome, so it gets no curtain.

Before any page moves on from a sign-in, the button that did it shows a tick with a success tap for 600 ms (Q66), and the page it lands on (the paywall or the first question) says "Signed in as …" above its title until the user moves on.

## Page by page

| From → to                       | Stage                                                                                                 | Content                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------- | ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Welcome → Intro 1               | Logo and coins fly outward and fade (`bounce`); the panel rises from the bottom (`settle`)            | The slide's illustration builds itself (below); text, pager and Continue rise in                                                                                                                                                                                                                                                         |
| Intro ↔ Intro                   | Driven by the finger: the pager tracks a horizontal pan 1:1 and snaps with the release velocity       | Illustration moves at 1.0×, text at 0.6× and fades (parallax); pager bars grow and darken with the pan                                                                                                                                                                                                                                   |
| Intro → First name              | Panel drops away; the plain screen fades in; the progress header fades in over the pages              | Title, subtitle and field rise in; the field takes focus at once, so the keyboard opens with the page                                                                                                                                                                                                                                    |
| Question → question             | The progress header stays mounted; its fill eases to the new width (400 ms, ease-out)                 | Old content fades out drifting left; new rises in from the right with the row stagger. Reverse on back                                                                                                                                                                                                                                   |
| → Social proof                  | Plain                                                                                                 | Rings swell in from the centre (`settle`, 60 ms apart); the speech bubble pops and turns into place (`bounce`); avatars pop 70 ms apart, then the calendar, house and party-popper stickers. Everything bobs gently after                                                                                                                |
| → Let's build your plan         | Logo returns to the centre (`bounce`)                                                                 | Title, subtitle and the checklist card rise in                                                                                                                                                                                                                                                                                           |
| → Building your plan            | A lime wash fades in at the top; the logo moves up a little and breathes (scale 1 ↔ 1.04, 1.6 s loop) | The starter plan is requested at once; a row ticks every 800 ms and the bar fills a third at each, the last waiting for the response. The preview follows 500 ms after the last tick. A failure stops the rows and offers Try again                                                                                                      |
| → Here's your plan              | Logo leaves; the wash fades                                                                           | Category groups rise in one after another                                                                                                                                                                                                                                                                                                |
| → Create account / Sign in      | Gradient returns; sheet rises; logo shrinks into the top of the card                                  | Fields and buttons rise in with the stagger                                                                                                                                                                                                                                                                                              |
| Sign in ↔ Forgot password steps | Sheet stays; logo stays                                                                               | Content swaps with the step direction                                                                                                                                                                                                                                                                                                    |
| → Paywall                       | Plain                                                                                                 | The title rises; the timeline rail fills from the top over 700 ms as each milestone's icon pops (`pop`) and its text slides in; the rail's lime tail fades in once it's full. The price and buttons rise after                                                                                                                           |
| → Your plan is ready            | Plain                                                                                                 | The glow swells in; the hero coin drops from above and lands with a bounce (`bounce`, ~520 ms) as the phone gives a success tap; the rings swell out, the small coins and the confetti burst from behind it once (`pop`), then the coins hover and the confetti twinkles. The pill pops, then the title, subtitle and currency card rise |
| → the app                       | Stage fades out                                                                                       | Router `replace` with a fade                                                                                                                                                                                                                                                                                                             |

## Cost

- **Only `transform` and `opacity` animate.** The exception is the questionnaire's progress fill, which is absolutely positioned and childless, so animating its width re-lays-out nothing else. The pager bars scale rather than change width.
- **Every animation runs on the UI thread.** No `setState` per frame; the pager is a gesture-handler pan on a shared value, and React state changes only when a slide lands.
- **Vectors drawn once, moved as views.** The logo, coins, coin stacks, trend line and arrow are react-native-svg components converted from the Figma exports. Their blurs and shadows are SVG filters that never animate: only the views around them move, so a filter is drawn when the vector first appears, not per frame. Only the logo's large soft shadow is a pre-rendered image. Gradients are static background layers.
- **Illustration cards** (intro's Rent / Groceries / Transport, the accounts, "Rent funded", "Net worth") are views from tokens: they stay sharp at every text size and follow dark mode.
- **Loops stop when unseen.** A coin's hover runs only while the current pose shows it; hidden coins stay mounted at opacity 0 so they can fly back without remounting. An intro slide's idle loops run only while it's the current slide, and the stage unmounts entirely after onboarding.
- **Verified on a release build** on the emulator and the Samsung A56, with the performance monitor showing UI and JS frame rates during the cold-start sequence and fast repeated taps through the questionnaire.

## Reduced motion

When the system asks for reduced motion: no bounce, no hover loops, no parallax, no confetti. The stage moves between poses with a 200 ms cross-fade, content fades in without a stagger, and the splash hands off with a plain fade. Haptics stay.

Our reduced versions run with `ReduceMotion.Never`: they are already the gentle form, and left to the system setting Reanimated skips a layout animation after applying its initial values, so content that fades in from opacity 0 would never appear.

## Large text

Text scales with the system setting; nothing in the onboarding caps it.

- Buttons have a minimum height, not a fixed one, and wrap their label to a second line rather than truncating it.
- When a slide's copy no longer fits between the intro panel's edge and Continue, the panel (and the art and copy with it) rises just enough to fit the tallest slide, through the stage's panel lift.
- The auth pages scroll. The stage's sheet and logo follow the scroll, under a header band that keeps the back chevron and the status bar on green.
- The hero style keeps the design's 40 pt line, with room below the last line so Android doesn't clip descenders.

## Haptics

- Selection tick when an option row or chip is toggled, and when the pager snaps to a new page.
- Success when a sign-in or sign-up goes through (with the button's tick), when a purchase is confirmed, and as the coin lands on "Your plan is ready".
- None on entrances the user didn't cause.

## Dark mode

Figma is light-only. In dark mode the splash is dark green (`#0d1f0d`) with the same logo. The gradient runs from a deep brand green to the dark screen colour, and the sheet is the dark card colour. Coins and the logo are the same vectors; the illustration cards, tiles and rings take their dark colours from the `onboarding.art` tokens.
