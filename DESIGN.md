# Design

A calm clinic desk: a white side menu, four numbers across the top, one clear next step, and a table of the day's people.

## Rules

- **Every page has the same frame.** Side menu, search bar, page title with its main action, then content. Cards sit 20px apart and hold 24px of space inside.
- **One solid blue button per area**, on the next step. Everything else is outlined, soft or plain.
- **The next action is a verb with its result**: «تحصيل 80 ريال», not «دفع».
- **People are rows in a table, facts are cards.** The whole row opens the person. The time spent and the phone number get their own column only when there is room.
- **A place in the clinic has one colour everywhere**: grey = not here yet, amber = waiting, blue = with the doctor, violet = at the desk, green = finished, red = did not come. The word is always beside the colour.
- **Red also means danger or debt**: an allergy, money still owed, a failed save. It is never decoration.
- **Cancelled things stay visible**, struck through with their reason.
- **Counts are written verb first in Arabic** («لم يصل 6 بعد») so the sentence is right for any number.

## Layout

- The side menu is 16rem. A page gets its side column from 1400px up (`side:`), 20rem wide, then 23rem from 1536px. Below that the side cards go under the table.
- Tables answer to their card, not the window (`@container`): below 48rem a table turns into a list.
- On a phone the menu becomes a bottom bar, and the assistant sits in the header.

## Tokens (`src/styles.css`)

| Token | Value | Use |
|---|---|---|
| `ground` / `card` | `#f6f8fb` / `#ffffff` | page / surfaces |
| `ink`, `ink-2`, `ink-3` | `#0f1b33`, `#44516a`, `#5d6a82` | text, from strongest to quietest |
| `line`, `line-2`, `mute` | `#e7ebf2`, `#d2d9e5`, `#eef1f6` | card edges, field edges, quiet fills |
| `brand`, `brand-deep`, `brand-soft`, `brand-ink` | `#155eef`, `#0f4cc8`, `#edf3ff`, `#1249b8` | main action, its hover, soft fills, links |
| `wait`, `desk`, `done`, `red` | amber, violet, green, red | places and warnings, each with a `-soft` fill and an `-ink` text colour |
| `radius-card` / `radius-field` | 14px / 10px | cards / buttons and fields |

## Type

IBM Plex Sans Arabic, which carries both scripts. Weights 400 to 700. Latin digits in both languages, tabular where numbers stack. In a headline amount the number leads and the currency steps back (`BigMoney`).

## Direction

Arabic first, right to left, with a full English mirror. Measurements such as `500 mg` are isolated so they read in order inside Arabic (`steady()` in `src/parts/rx-line.tsx`).

## Motion

Only answers to an action: dialogs rise 8px, bars settle, a hovered row tints. All of it stops under reduced motion.
