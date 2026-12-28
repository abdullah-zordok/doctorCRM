# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Delegated by the owner. React + Vite + TypeScript + Tailwind on the front, a Hono API on Vercel, Postgres through Drizzle, PGlite for local work and tests.

## Users

- **The doctor** of a small private clinic in Saudi Arabia. Sees one patient after another, often in an evening shift, typing between patients on a desktop or laptop.
- **The receptionist** of the same clinic. Stands at the desk with the phone ringing and people waiting, uses the system all shift, mostly on a desktop, sometimes on a phone.
- **A visitor evaluating the work**: a Saudi clinic owner opening the public demo from the portfolio, usually on a phone, with a minute to spare. (Assumption from the owner's note that the likely client is Saudi.)

## Product Purpose

Rifq (رِفق) runs one clinic's day: booking, arrival, visit, prescription, payment. Success is that the doctor and the receptionist never have to ask each other who is next, what the patient is allergic to, or whether they paid.

## Positioning

One shared line for the day. A patient is in exactly one place (expected, waiting, with the doctor, at the cashier, finished) and both roles see the same place at the same moment.

## Operating Context

- Paper habits it replaces: the appointment book, numbered patient files with coloured tabs on a shelf, the prescription pad, the receipt book.
- Saudi defaults: Arabic first, English available, riyal amounts, +966 mobiles, Riyadh time, Friday off, Hijri date beside the Gregorian one, mada and cash at the desk.
- Families share one mobile number, so the same phone can belong to several patients.

## Capabilities and Constraints

- Roles: the doctor sees everything; the receptionist sees administrative data and the allergy alert, never the diagnosis or the visit notes.
- A signed visit is not edited; corrections are added below it with a name and a time.
- Payments are never changed or deleted; a wrong one is cancelled with a reason.
- The allergy check is a fixed rule in code. It checks recorded allergies and repeated drugs only, and says so when it does not know a drug.
- The assistant reads the clinic's own data, never diagnoses, never sets a dose, and never writes to a record without a person pressing the button. It must cost nothing to run.
- The public demo gives every visitor a private copy with made-up patients, deleted after 24 hours.
- Not included: insurance and NPHIES, ZATCA e-invoicing, WhatsApp or SMS messages, several branches. Never imply otherwise.

## Brand Commitments

- Name: رِفق / Rifq, meaning gentleness. Chosen by the builder with the owner's permission.
- Voice: plain, short, polite Arabic that a receptionist would say aloud. No translated-sounding titles, no developer words on screen.

## Evidence on Hand

No real clinic, testimonial, or usage number exists. All names, files and amounts are invented and labelled as demo data.

## Product Principles

1. The next action is always one press away and says what it does.
2. Danger is shown where the decision is made: allergies sit beside the prescription, not in another tab.
3. Nothing is lost: work saves itself, and mistakes are corrected in the open.
4. Say less. A screen that needs a description needs a better layout.

## Accessibility & Inclusion

Full right-to-left and left-to-right layouts, keyboard use for the whole visit, 4.5:1 text contrast, status never by colour alone.
