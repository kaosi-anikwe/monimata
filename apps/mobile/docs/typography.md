# Typography

The app's text styles are Material 3's type scale and nothing else (Q99): the 15 styles from [Material's type scale tokens](https://m3.material.io/styles/typography/type-scale-tokens), each with an `…Emphasized` twin from Material 3 Expressive. They live in `src/ui/tokens/typography.ts` and are used as `<Text variant="bodyLarge">`.

Figma has no type scale (its text is raw Manrope sizes, see `figma-audit.md`), and its sizes run small: list titles at 14, their descriptions at 12. So a Figma text layer is **not** matched by its size. Find its role in the table below and use that role's style, even where the result is larger than the frame.

## The scale

| Style            | Size / line | Manrope weight | Emphasized |
| ---------------- | ----------- | -------------- | ---------- |
| `displayLarge`   | 57 / 64     | Regular        | SemiBold   |
| `displayMedium`  | 45 / 52     | Regular        | SemiBold   |
| `displaySmall`   | 36 / 44     | Regular        | SemiBold   |
| `headlineLarge`  | 32 / 40     | Regular        | SemiBold   |
| `headlineMedium` | 28 / 36     | Regular        | SemiBold   |
| `headlineSmall`  | 24 / 32     | Regular        | SemiBold   |
| `titleLarge`     | 22 / 28     | Regular        | SemiBold   |
| `titleMedium`    | 16 / 24     | Medium         | SemiBold   |
| `titleSmall`     | 14 / 20     | Medium         | SemiBold   |
| `bodyLarge`      | 16 / 24     | Regular        | Medium     |
| `bodyMedium`     | 14 / 20     | Regular        | Medium     |
| `bodySmall`      | 12 / 16     | Regular        | Medium     |
| `labelLarge`     | 14 / 20     | Medium         | SemiBold   |
| `labelMedium`    | 12 / 16     | Medium         | SemiBold   |
| `labelSmall`     | 11 / 16     | Medium         | SemiBold   |

Letter spacing is Manrope's own (Material's values were tuned for Roboto); display styles tighten by 0.5 and headlines by 0.3. Use an `…Emphasized` style where the design sets a role heavier than Material does: unread titles, the amount a screen is about, headings Figma sets in SemiBold or Bold.

`<Amount>` always uses tabular figures, whatever its style.

On Android, above the normal system text size, the styles leave the line height out and lines take the font's own (`textStylesAt` in `typography.ts` says why). `<Text>` does this by itself. A `TextInput` or anything else that needs a whole style takes it from `useTheme().textStyles`, not from the tokens.

## Figma to Material, by role

| Figma text (size, weight)       | Role                                                                                               | Style                                                     |
| ------------------------------- | -------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| 36 SemiBold onboarding headline | Hero line                                                                                          | `displaySmallEmphasized`                                  |
| 32 SemiBold balance             | The figure a screen is about (Ready to Assign)                                                     | `headlineLargeEmphasized`                                 |
| 28–30 SemiBold                  | Page title (Accounts, Reflect, paywall, plan ready)                                                | `headlineMediumEmphasized`                                |
| 24 Bold                         | Auth and success titles                                                                            | `headlineSmallEmphasized`                                 |
| 20–22 SemiBold                  | Sheet titles, onboarding questions                                                                 | `titleLarge` (sheets), `titleLargeEmphasized` (questions) |
| —                               | Native header title                                                                                | `titleLarge`                                              |
| 16–18 SemiBold                  | Section and group headings, card titles, empty-state titles                                        | `titleMedium`                                             |
| 16 SemiBold                     | Full-width button labels (`lg`, `provider`)                                                        | `titleMedium` (Material 3 Expressive's medium button)     |
| 14 Medium                       | List and settings row titles                                                                       | `bodyLarge`                                               |
| 16 Regular                      | Sentences under headlines, status lines (Plan)                                                     | `bodyLarge`                                               |
| 16 Medium                       | Option labels (questionnaire)                                                                      | `bodyLargeEmphasized`                                     |
| 13–14 Regular                   | Text typed in a field                                                                              | `bodyLarge`                                               |
| 14 Regular                      | Paragraphs, card text                                                                              | `bodyMedium`                                              |
| 12 Regular                      | Row descriptions and subtitles, notes under a group, empty-state text, form messages               | `bodyMedium`                                              |
| 12 Regular                      | Field labels, helper and error text under a field, password rules, legal small print, a row's time | `bodySmall`                                               |
| 12–14 Medium                    | Button (`md`, `sm`, `xs`), chip, tab, segmented and text-link labels, menu items, pill amounts     | `labelLarge`                                              |
| 14 Medium                       | Labels over a group of controls, list subheaders (day headings)                                    | `titleSmall`                                              |
| 12 Medium                       | Badges and tags                                                                                    | `labelMedium`                                             |
| 11 Regular                      | Avatar initials and counts at the smallest sizes                                                   | `labelSmall`                                              |

Text drawn inside illustrations (the social-proof cards, the intro art) is part of the picture and keeps the artwork's sizes.
