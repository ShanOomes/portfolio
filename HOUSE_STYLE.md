# House Style Guide — Shan Oomes Portfolio

Aesthetic reference: Off-White™ (off---white.com)
Direction: Luxury editorial minimalism

---

## Philosophy

The site should feel like a well-designed magazine spread, not a developer portfolio template. Every decision — spacing, type scale, colour — should earn its place. When in doubt, remove rather than add.

---

## Colour

All values are defined as CSS custom properties in `design-tokens.css`. Never hard-code a value that has a token.

| Token | Value | Use |
|-------|-------|-----|
| `--color-white` | `#FFFFFF` | Primary backgrounds |
| `--color-off-white` | `#F2F2F2` | Secondary section backgrounds |
| `--color-black` | `#000000` | Primary text, filled buttons |
| `--color-near-black` | `#111111` | Dark details |
| `--border-color` | `#D6D6D6` | Borders and dividers (light hairlines) |
| `--color-muted` | `#555555` | Captions, metadata, dates |
| `--color-accent` | `#1400FF` | Links, active nav, hover states only |
| `--color-accent-red` | `#FF2000` | "Open to work" badge — use sparingly |

**Rule:** The blue accent (`#1400FF`) appears only on interactive elements. Never use it decoratively.

### Dark mode

Light is the default for every visitor, whatever their system setting. Dark only applies after they choose it with the toggle.

Dark mode is applied via `[data-theme="dark"]` on `<html>`. Override semantic tokens only — never touch the primitive colour values.

---

## Typography

Two typefaces, set as tokens in `design-tokens.css` so they can be swapped in one place (plus the Google Fonts link in each page):

| Family | Token | Role |
|--------|-------|------|
| Hanken Grotesk 500 | `--font-display` | Logo and titles |
| Hanken Grotesk 400 | `--font-sans` | Running text |
| Geist Mono | `--font-label`, `--font-mono` | Menu, buttons, small labels, code |

**H1** — Hanken Grotesk, weight 500, tight tracking (`-0.035em`), fluid size `clamp(40px, 6vw, 80px)`

**H2** — Section labels. Always `12px`, uppercase, Geist Mono, with a bottom border. Never larger.

**H3** — Fluid `clamp(18px, 2vw, 24px)`, Hanken Grotesk.

**Body** — 16px, Hanken Grotesk, weight 400, line-height 1.65.

**Captions / buttons / nav** — 12px, uppercase, Geist Mono.

---

## Spacing

8px grid. All spacing tokens are multiples of 8px:

```
--space-1: 8px   --space-2: 16px  --space-3: 24px
--space-4: 32px  --space-5: 40px  --space-6: 48px
--space-8: 64px  --space-10: 80px --space-12: 96px
--space-15: 120px --space-20: 160px
```

Section vertical padding: `--section-padding-y` = `120px`.

---

## Shape & Borders

**No border-radius. Ever.** All corners are square. This is a hard rule.

Border style: `var(--border)`, a light hairline.

---

## Photography & Images

- Portrait ratio (`3 / 4`) for person photos
- Landscape (`16 / 9`) for screenshots / project visuals
- All images must have descriptive `alt` text — never `"image"` or empty
- Use `loading="lazy"` on everything below the fold
- Preferred format: WebP where possible, SVG for diagrams and logos

---

## Writing Voice

- Direct and human — write like you're talking to a technically literate non-academic
- No buzzwords: "leveraged", "utilised", "synergy", "robust solution"
- First person is fine and encouraged
- Short sentences. Max 2 clauses per sentence before considering a break
- Project descriptions: **Context → Challenge → What I built → Results → What I learned**

---

## Components

### Buttons
Two variants: primary (black fill, white text) and secondary (white fill, black border). Both invert on hover. No rounded corners. Uppercase, tracked.

### Project cards
No box. Drawing on top, text below. The first project (`project-card--lead`) takes the full width with the text beside the drawing. The drawing zooms in slightly on hover.

### Section labels (H2)
12px, uppercase, tracked, with a full-width bottom border. Never use H2 as a content heading — it is always a section identifier.

### Nav
Sticky frosted glass, clear at the top of the home page. Logo left, links absolutely centred, dark mode toggle right. Mobile: hamburger replaces links. Keep `--navbar-bg` solid enough for 4.5:1 text contrast over the darkest and lightest content.

---

## Dark Mode Rules

1. Use semantic tokens (`--color-bg`, `--color-text`) in component CSS — never primitive tokens or hardcoded values.
2. Override only in `[data-theme="dark"]` blocks — never duplicate full rule sets.
3. Buttons invert: in dark mode, primary becomes white fill / black text.
4. Test every interactive state (hover, focus) in both modes before shipping.
