# Branding, theme & accessibility

WinNotes looks like **paper on a desk**: cream sheets, ruled lines, a red margin, paperclips, and handwritten
headings. The palette is warm and calm (cream, ink, terracotta), inspired by Claude's style but using only
original values and assets. It does not use any third-party logos or fonts.

## Accessibility target: WCAG 2.1 AA
("WSGC standard" in the original request is read as **WCAG**, the Web Content Accessibility Guidelines.)

| WCAG criterion | How WinNotes meets it |
|---|---|
| 1.4.3 Contrast (text ≥ 4.5:1) | Every text/background token pair is checked. See the table below. |
| 1.4.11 Non-text contrast (≥ 3:1) | Focus ring #A64D2A vs desk = 4.86:1. Form outlines come from Material. |
| 1.4.4 / 1.4.12 Text size & spacing | Body 16px / line-height 1.6. Nothing below 14px. Editor text 17px on a 28px line. |
| 2.1.1 Keyboard | Note cards are real `<button>`s. Dialogs trap focus. Ctrl+S saves. |
| 2.4.7 Focus visible | Global `:focus-visible` outline, 3px, in the accent colour. |
| 2.3.3 Animation | `prefers-reduced-motion` turns off transitions (card tilt/hover). |
| 4.1.2 Name/role/value | Icon buttons have `aria-label`, pin toggle has `aria-pressed`, current card has `aria-current`, dialogs use `role="alertdialog"`, the loader uses `role="alert"` + `aria-busy`. |
| 3.3.1 Error identification | Title errors appear as text (`role="alert"`) and in an error dialog. |
| Safe destructive actions | Delete/discard dialogs open with focus on **Cancel**. |

### Contrast table (computed with the WCAG formula)
| Pair | Light | Dark |
|---|---|---|
| Ink on paper | #1F1E1D / #FFFDF8 = **16.37** | #ECEAE3 / #2B2A27 = **11.92** |
| Muted ink on paper | #5E5D59 = **6.48** | #B5B2A8 = **6.76** |
| Muted ink on desk | **5.67** | **8.11** |
| Accent (terracotta) on paper | #A64D2A = **5.56** | #E59E7E = **6.51** |
| Accent on desk | **4.86** | — |
| Danger on paper | #B3261E = **6.43** | #F2B8B5 = **8.41** |
| Button text on primary | white / #A64D2A = **5.65** | #1F1E1D / #E59E7E = **7.55** |
| Button text on warn | white / #C62828 = **5.62** | (Material red 200) |

Recheck this table if you change a colour (the snippet is in `docs/testing.md`).

## Tokens
All colours, fonts and shadows are CSS variables in `src/styles/_tokens.scss` (`:root` for light, `.dark-theme`
for dark). **Components must use the variables, not hex values.**

| Token | Light | Use |
|---|---|---|
| `--wn-desk` | #F0EEE6 | App background |
| `--wn-surface` | #FAF9F5 | Header, sidebar, sheet footer |
| `--wn-paper` | #FFFDF8 | Sheets, cards, dialogs |
| `--wn-line` / `--wn-margin` | #E6DFD1 / #E8A598 | Ruled lines / red margin (decorative) |
| `--wn-ink` / `--wn-ink-muted` | #1F1E1D / #5E5D59 | Text / secondary text |
| `--wn-accent` | #A64D2A | Brand terracotta: links, active nav, focus, primary buttons |
| `--wn-clip` / `--wn-clip-accent` | #8C8A84 / #C96442 | Paperclip / pinned paperclip |

The Material palettes (`$wn-terracotta`, `$wn-sage`) are in `src/styles/_theme.scss` and use the M2 API of Material 17.
Primary default hue is 700 (#A64D2A) in light mode and 300 (#E59E7E) in dark mode, so button text passes AA.

## Typography
| Role | Font | Where |
|---|---|---|
| UI + body | **Inter** 400/500/600/700 | Everything by default (Material typography config) |
| Handwritten display | **Caveat** 500/700 | Brand name, note titles, card titles, dialog titles, loader text. Always ≥ 24px for legibility. |
| Handwritten note body (optional) | **Patrick Hand** | Settings → "Handwritten note text" (`.handwriting` on `<body>`) |
| Code | **JetBrains Mono** | Code blocks + inline code |

Type scale (`$wn-typography`): body-1 16/26, body-2 15/24, caption 14/20, button 15/20 semibold,
headline-6 20/28, headline-5 24/32.
All fonts are bundled from `@fontsource/*` (latin subset), so they work offline.

## Paper components
- `.wn-paper`: a sheet (paper bg, edge border, soft shadow).
- `.wn-ruled`: ruled lines every 28px + red margin at 40px.
- `.wn-hand`: handwritten display text.
- `<app-paperclip [size] [accent]>`: decorative SVG clip, `aria-hidden`.
- `<app-logo>`: brand mark (also `src/assets/brand/logo.svg` and `build/icon.png`).
- Note cards tilt slightly (−0.6° / +0.5°), straighten on hover/selection, and the selected card has a terracotta edge.

## Logo / app icon
`src/assets/brand/logo.svg` is the source of truth. `build/icon.png` (512×512) is rendered from it and used by
electron-builder for the exe/installer icon and by the dev window. After changing the SVG, run `npm run icon`.

## Category colours
Defined in `src/styles/_categories.scss`; each has a light and a dark pair (chip background / text).
All chip text pairs are ≥ 6.0:1 and category text on paper ≥ 7.3:1 (WCAG AA needs 4.5:1).

| Key | Light bg / fg | Dark bg / fg |
|---|---|---|
| clay | #f6e3da / #8a3f22 | #4a3229 / #f2c2ac |
| sage | #e1ede4 / #2e5a3c | #2c3d31 / #b5dbc0 |
| sky | #dce9f5 / #1f4e79 | #263646 / #b5d2ee |
| plum | #ebe0f0 / #5b3470 | #3a2d42 / #d9c1e6 |
| sand | #f3ead3 / #6b4e12 | #3f3626 / #e9d7a8 |
| rose | #f6dee3 / #8a2341 | #45292f / #f0b9c5 |
| teal | #d9eeec / #1d5c57 | #233d3b / #abddd8 |
| slate | #e4e6ea / #3b4252 | #33363c / #cdd2db |

## Chart colours
| Token | Light | Dark | Use |
|---|---|---|---|
| `--wn-chart-mark` | `#a64d2a` | `#d9784f` | bars/columns |
| `--wn-chart-mark-hover` | `#7f3a1f` | `#e59e7e` | hovered mark |
| `--wn-chart-grid` | `#e9e4d8` | `#3a3834` | gridlines, table rules |

Both mark colours pass the dataviz palette checks (lightness band, chroma floor, ≥ 3:1 vs paper).
The dark text accent `#e59e7e` is **not** used for marks: it fails the band and chroma checks (too light and greyish).
