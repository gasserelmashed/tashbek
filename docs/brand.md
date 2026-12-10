# Tashbek brand · هوية تشبيك

## The idea

**تشبيك** means weaving things together, making the connection. That is the whole product: we connect a startup with the one opportunity that fits it, and say why.

- **Promise:** نشبّك شركتك بالفرصة الصح · *We connect your startup with the right opportunity.*
- **Personality:** a well-connected friend in the ecosystem. Direct, warm, and honest about what fits and what doesn't. Never a noisy job board.

## The mark

The letter **ت**, the first letter of تشبيك, drawn as a connection:

- The **two dots** are the startup (indigo) and the opportunity (coral).
- The **thread** between them is the match.
- The **bowl** is the platform that holds both.

Files: `public/brand/tashbek-mark.svg`, `tashbek-mark-inverse.svg` (on dark), `tashbek-app-icon.svg` (favicon/app icon). In code: `LogoMark` and `Logo` in `src/components/brand/logo.tsx`.

Rules:
- The coral dot is always the opportunity. Never recolor it, and never swap it with the indigo dot.
- On dark backgrounds use the inverse mark (white with coral).
- Clear space around the mark is at least one dot's diameter. Minimum size is 16 px.
- The wordmark is live text in Readex Pro Bold, not an image. Don't stretch it, outline it or letter-space it.

## Colour

| Token | Hex | Use |
|---|---|---|
| Indigo · `primary` | `#3D2FC4` | Brand, primary buttons, links. White on it is 8.7:1. |
| Indigo strong | `#2D2199` | Hover, text on indigo-soft. |
| Indigo soft | `#EEECFB` | Tints, selected states. |
| Coral · `spark` | `#FF6A3D` | The opportunity dot, illustrations, the main CTA on night. Put **ink** text on it (6.3:1), never white. Never use it as text on light backgrounds. |
| Coral text · `accent` | `#C2410C` | Coral when it must be text or an icon on white (5.2:1). |
| Night · `ink` | `#16132D` | Body text, the hero and the footer. |
| Muted | `#575470` | Secondary text (7.2:1 on white). |
| Paper · `bg` | `#F7F6F2` | Page background: warm, not clinical. |
| Line | `#E4E2EC` | Borders. |

Status colours (success, warning, danger) are unchanged and used only for status.

## Type

- **Readex Pro** (500–700): headings and the wordmark. A modern, geometric face that is clear in Arabic and Latin.
- **IBM Plex Sans Arabic** (400–700): body text, forms and data. Built for reading long Arabic text.
- Don't letter-space Arabic text, because it breaks the joins between letters. Tight tracking is for Latin headings only.
- Use one digit system everywhere: Western digits, including in Arabic.

## Pattern: the weave

A grid of dots where a few are joined: one indigo path (startups) and one coral path (opportunities). It goes behind brand moments only: the home hero, social images and the footer. Never put it behind body text. `BrandWeave` in `src/components/brand/logo.tsx`.

## Voice

- Egyptian Arabic, short sentences. Talk to the founder as «انت».
- Say why: every recommendation comes with one sentence explaining it.
- Promise less, deliver exactly: «مش هنبعتلك قوائم طويلة».
- English copy is plain and direct, and keeps the same promise.

## Shape

Card radius is 16 px, buttons 12 px, and the hero panel 32 px. Soft, rounded and friendly, with no hard shadows.
