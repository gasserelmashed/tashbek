# Tashbek brand · هوية تشبيك

## The idea

**تشبيك** means weaving things together, making the connection. That is the whole product: we connect a startup with the one opportunity that fits it, and say why.

- **Promise:** نشبّك شركتك بالفرصة الصح · *We connect your startup with the right opportunity.*
- **Personality:** a well-connected friend in the ecosystem. Direct, warm, and honest about what fits and what doesn't. Never a noisy job board.

## The mark

The letter **ت**, the first letter of تشبيك, drawn as a connection:

- The **solid dot** is the startup, the **open ring** is the opportunity.
- The **thread** between them is the match.
- The **bowl** is the platform that holds both.

Files: `public/brand/tashbek-mark.svg`, `tashbek-mark-inverse.svg` (on dark), `tashbek-app-icon.svg` (favicon/app icon). In code: `LogoMark` and `Logo` in `src/components/brand/logo.tsx`. App icons and splash screens are drawn by `mobile/scripts/make-assets.mjs`.

Rules:
- The mark is always one colour: ink on light backgrounds, white on dark ones. Never colour it.
- The open ring is always the opportunity. Never fill it, and never swap it with the solid dot.
- Clear space around the mark is at least one dot's diameter. Minimum size is 16 px.
- The wordmark is live text in Readex Pro Bold, not an image. Don't stretch it, outline it or letter-space it.

## Colour

Tashbek is black and white, like a professional tool: content and people carry the colour, the interface stays out of the way. Colour appears only to report status.

| Token | Hex | Use |
|---|---|---|
| Ink · `ink`, `primary`, `night` | `#0A0A0A` | Text, primary buttons, links, the hero and the footer. White on it is 19:1. |
| Ink strong · `primary-strong` | `#262626` | Hover on ink buttons. |
| Soft · `primary-soft`, `accent-soft` | `#F4F4F5` | Tints, selected states, hover. |
| White · `surface`, `spark` | `#FFFFFF` | Cards, and the main button on black surfaces (with ink text). |
| Muted | `#525252` | Secondary text (7.5:1 on the page). |
| Page · `bg` | `#FAFAFA` | Page background. |
| Line | `#E5E5E5` | Borders and dividers. |

Status colours (success, warning, danger) are used only for status. Links inside running text are underlined, because colour alone no longer sets them apart.

Shape: buttons are pills (fully rounded), cards and fields have soft corners, and there are no heavy shadows: borders do the work.

## Type

- **Readex Pro** (500–700): headings and the wordmark. A modern, geometric face that is clear in Arabic and Latin.
- **IBM Plex Sans Arabic** (400–700): body text, forms and data. Built for reading long Arabic text.
- Don't letter-space Arabic text, because it breaks the joins between letters. Tight tracking is for Latin headings only.
- Use one digit system everywhere: Western digits, including in Arabic.

## Pattern: the weave

A grid of dots where a few are joined: one solid path (startups) and one dotted path ending in open rings (opportunities), drawn in the current text colour. It goes behind brand moments only: the home hero, sign-in and the footer. Never put it behind body text. `BrandWeave` in `src/components/brand/logo.tsx`.

## Voice

- Egyptian Arabic, short sentences. Talk to the founder as «انت».
- Say why: every recommendation comes with one sentence explaining it.
- Promise less, deliver exactly: «مش هنبعتلك قوائم طويلة».
- English copy is plain and direct, and keeps the same promise.

## Shape

Card radius is 16 px, buttons 12 px, and the hero panel 32 px. Soft, rounded and friendly, with no hard shadows.

## Product UI rules (Dec 2026)

- **Type:** one family in the product, IBM Plex Sans Arabic. Readex Pro is kept for the wordmark only.
  Scale on a 15px base: 20 page title, 16 section title, 15 body, 13 secondary, 12 meta.
- **Shapes:** buttons and inputs 8px radius; cards 12px; tags 6px; only selectable filter chips and
  avatars of people are fully round.
- **Icons:** lucide line icons only, 1.75 stroke (2.25 when active). No emoji in the interface;
  emoji appear only as post reactions, which are content.
- **Press states:** opacity, not scale. Loading shows a skeleton shaped like the page, not a word.
- **Lists:** feeds and lists run edge to edge with hairline borders, no floating cards.
