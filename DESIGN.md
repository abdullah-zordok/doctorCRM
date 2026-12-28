# Design

The clinic's day is one strip of tablets that the doctor and the desk both watch.

## World

A Gulf medicine carton: white board, a bottle-green printed face, crisp 5px corners, a big name beside a solid number block, tablets in foil. It refuses the usual row of statistic cards over a table.

## Rules

- **Pink means one thing: this person, now.** It appears at most once per screen, on whoever is with the doctor or next. An empty room is grey.
- **Red means danger or debt only**: an allergy, a cancelled paper, money still owed, a failed save.
- **A place has one look everywhere**: white tablet = not here yet, yellow = waiting, pink = with the doctor, blue = at the desk, pressed-out pocket = finished, dashed pocket = free to book. Each also carries an icon or a word, never colour alone.
- **Every control is a capsule; every surface is a carton.** Fields sit between them at 8px.
- **Cancelled things stay visible**, struck through with their reason.
- **The next action is a verb with its result**: «تحصيل 80 ريال», not «دفع».

## Tokens (`src/styles.css`)

| Token | Value | Use |
|---|---|---|
| `ground` / `carton` | `#edf2ee` / `#ffffff` | page / surfaces |
| `ink`, `ink-2`, `ink-3` | `#12261e`, `#42544a`, `#596b61` | text, from strongest to quietest. `ink-3` only on white or `ground` |
| `green`, `green-deep`, `green-soft` | `#0e5a43`, `#0a4634`, `#dcebe3` | the printed face, main action, soft action |
| `now`, `wait`, `desk`, `foil` | `#ffb3c1`, `#ffd25e`, `#a9d3f5`, `#dbe3de` | places on the day |
| `red`, `red-soft` | `#b3181d`, `#fdeceb` | danger, debt |
| `chart` | `#12805a` | chart bars |

## Type

Rubik (variable, Arabic and Latin in one family). Patient names are the largest thing on any screen about a patient. Latin digits in both languages. Amounts use tabular figures; text does not, because tabular brackets come out too wide.

## Direction

Arabic first, right to left, with a full English mirror. Measurements such as `500 mg` are isolated so they read in order inside Arabic (`steady()` in `src/parts/rx-line.tsx`).

## Motion

One moment: a tablet presses in when its patient moves to another place. Dialogs rise 10px. All of it stops under reduced motion.
