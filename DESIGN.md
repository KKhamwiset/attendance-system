---
name: "เช็คชื่อ · โรงเรียนตัวอย่างวิทยา"
description: "Calm deep-wine school operations console where dusty rose marks active location and primary actions at classroom-readable scale."
colors:
  mark-400: "#e06fb2"
  mark-500: "#e88cc2"
  mark-300: "#e8bcc0"
  mark-50: "#fbeef0"
  mark-700: "#291c46"
  brand-600: "#553d82"
  brand-500: "#6c51a0"
  brand-700: "#291c46"
  brand-50: "#f7f2fb"
  brand-100: "#efe5f4"
  brand-200: "#dccbeb"
  status-present: "#059669"
  status-absent: "#dc2626"
  status-absent-hover: "#b91c1c"
  status-alert: "#ef4444"
  status-leave: "#0284c7"
  rail: "#291c46"
  rail-hover: "#382960"
  rail-line: "#3d2d63"
  rail-text: "#efe5f4"
  rail-muted: "#b9a9d6"
  surface: "#ffffff"
  page: "#efe5f4"
  tab-well: "#efe5f4"
  line: "#e1d4ea"
  line-strong: "#cbbadb"
  ink: "#291c46"
  ink-soft: "#5a4a78"
  ink-faint: "#6e5f8a"
typography:
  display:
    fontFamily: "'Pridi', 'Sarabun', ui-sans-serif, system-ui, sans-serif"
    fontSize: "2.5rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0em"
  headline:
    fontFamily: "'Pridi', 'Sarabun', ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.75rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "0em"
  title:
    fontFamily: "'Pridi', 'Sarabun', ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "0em"
  figure:
    fontFamily: "'Pridi', 'Sarabun', ui-sans-serif, system-ui, sans-serif"
    fontSize: "1.625rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.025em"
    fontFeature: "tnum"
  body:
    fontFamily: "'Sarabun', 'Noto Sans Thai', ui-sans-serif, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.625
    letterSpacing: "0em"
  label:
    fontFamily: "'Sarabun', 'Noto Sans Thai', ui-sans-serif, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 500
    lineHeight: 1.4
    letterSpacing: "0.025em"
  mono:
    fontFamily: "'JetBrains Mono', ui-monospace, 'SFMono-Regular', Menlo, monospace"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.4
    letterSpacing: "-0.025em"
    fontFeature: "tnum"
rounded:
  md: "6px"
  lg: "8px"
  xl: "12px"
  full: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "20px"
  xl: "32px"
  control-h: "44px"
  rail-w: "272px"
components:
  button-primary:
    backgroundColor: "{colors.mark-400}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "{spacing.control-h}"
    padding: "0 16px"
  button-primary-hover:
    backgroundColor: "{colors.mark-500}"
  button-ghost:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "{spacing.control-h}"
    padding: "0 16px"
  button-ghost-hover:
    backgroundColor: "{colors.page}"
  button-danger:
    backgroundColor: "{colors.status-absent}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    height: "{spacing.control-h}"
    padding: "0 16px"
  button-danger-hover:
    backgroundColor: "{colors.status-absent-hover}"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    height: "{spacing.control-h}"
    padding: "0 14px"
  card:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    padding: "20px"
  nav-item:
    backgroundColor: "{colors.rail}"
    textColor: "{colors.rail-text}"
    rounded: "{rounded.lg}"
    height: "48px"
    padding: "0 12px"
  nav-item-hover:
    backgroundColor: "{colors.rail-hover}"
  nav-item-active:
    backgroundColor: "{colors.mark-400}"
    textColor: "{colors.ink}"
  tab-strip:
    backgroundColor: "{colors.tab-well}"
    rounded: "{rounded.xl}"
    padding: "4px"
  tab-active:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.brand-700}"
    rounded: "{rounded.lg}"
    height: "40px"
    padding: "0 14px"
  chip:
    rounded: "{rounded.full}"
    padding: "2px 10px"
  modal:
    backgroundColor: "{colors.surface}"
    rounded: "{rounded.xl}"
    width: "512px"
  toast:
    backgroundColor: "{colors.ink}"
    textColor: "{colors.surface}"
    rounded: "{rounded.lg}"
    padding: "12px 16px"
---

> Palette (Dec 2026, user-supplied): primary #efe5f4 · secondary #e06fb2 · accent #291c46 · neutral #efe5f4. Rail = accent, primary action/active pill = secondary, tints = primary, page = neutral. Status hues unchanged.

# Design System: เช็คชื่อ · โรงเรียนตัวอย่างวิทยา

## Overview

**Creative North Star: "The Rose Ledger"**

This system is a calm Thai secondary-school operations console built around an unmistakable spatial contrast: a deep deep-wine navigation rail anchors the left edge while crisp white register cards sit on a warm blush-white canvas. dusty rose is reserved for orientation and primary commitment — the active route pill, the current class period, and the page's primary save or create action — so a teacher standing in front of a classroom can locate where they are and what to tap in a single glance.

Every proportion is sized for real classroom ergonomics across phones, tablets, and desktop monitors. Rejecting the pale all-white SaaS shell with cramped 13–14px gray text that preceded it, the interface enforces a 16px base reading scale, generous Thai line height, dark high-contrast wine ink, and 44px minimum touch targets on every button, input, and attendance toggle. Public parent reports inherit the same visual clarity in a lighter top-bar shell so visitors read attendance records without training or sign-in.

**Key Characteristics:**
- Dark deep-wine sidebar rail (`#291c46`) paired with a light warm blush-white canvas (`#efe5f4`) and pure white bordered cards (`#ffffff`).
- dusty rose (`#e06fb2`) with dark wine ink (`#291c46`) exclusively marks active location, current period, and primary actions.
- High-legibility classroom scale: `16px` Thai body copy with relaxed `1.625` line height and `44px` control heights across every interactive primitive.
- Wine (`#553d82`) handles structural selection (active periods, active tab badges, links, focus outlines) without competing with rose CTAs.
- Semantic four-status attendance encoding (soft green present, soft yellow late, soft red absent, soft blue leave) paired with subtle row tints and tabular figures.

## Colors

A grounded deep-wine and warm-neutral palette punctuated by high-contrast dusty rose for action and four unambiguous semantic hues for attendance state.

### Primary
- **Dusty Rose** (`#e06fb2`, `mark-400`): The active-location and primary-action beacon — fills the active sidebar navigation pill, primary CTA buttons, brand mark badge on the dark rail, sticky header date dot, current-period underline/ring, and selected "สาย" (late) toggle.
- **Pressed Rose** (`#e88cc2`, `mark-500`): Hover and active state for primary rose buttons.
- **Soft Rose** (`#e8bcc0`, `mark-300`): Global text selection highlight (`::selection`) paired with wine ink.
- **Warm Parchment** (`#fbeef0`, `mark-50`): Subtle background fill for warning chips ("ยังไม่กำหนด", "ยังไม่มี PIN", unsaved changes) and late-student roster row tints.
- **Deep Ochre** (`#291c46`, `mark-700`): High-contrast text inside Warm Parchment warning chips.

### Secondary
- **Deep Pine** (`#553d82`, `brand-600`): Structural selection and interactive accent — fills the selected period in the 7-period selector, active tab count badges, selected homeroom toggles, inline links, and input carets.
- **Slate Pine** (`#6c51a0`, `brand-500`): Focus rings (`:focus-visible` outline and input focus border), active tab border, and user avatar circle in the dark rail.
- **Forest Ink** (`#291c46`, `brand-700`): Active tab text, homeroom chip text, and card title hover state.
- **Mist Pine** (`#f7f2fb`, `brand-50`): Soft tinted fill for homeroom chips, search result room icons, selected teacher badge, and subject suggestion hover.
- **Pale Pine** (`#efe5f4`, `brand-100`): Input focus halo (`ring-3`), selected period secondary time label, and teacher table avatar fill.
- **Sage Border** (`#dccbeb`, `brand-200`): Inset ring on homeroom chips and border on selected teacher cards.

### Tertiary
- **Present Emerald** (`#059669`, `status-present`): Checked period tiles on the teacher room picker and selected "มา" (present) attendance toggle; paired with `#ecfdf5` fills and `#047857` text in saved chips and report cells.
- **Absent Rose** (`#dc2626`, `status-absent`): Destructive danger buttons (`btn-danger`) and selected "ขาด" (absent) toggle; deepens to **Pressed Rose** (`#b91c1c`, `status-absent-hover`) on hover, and pairs with `#fff1f2` / `#ffe4e6` tints for error banners, locked-PIN chips, and absent rows.
- **Alert Coral** (`#ef4444`, `status-alert`): Unresolved-attention count badges in the dark navigation rail (e.g., teachers without a PIN or locked out) and absent status dots.
- **Leave Sky** (`#0284c7`, `status-leave`): Selected "ลา" (leave) attendance toggle; paired with `#f0f9ff` row and report-cell tints.

### Neutral
- **Charcoal Slate** (`#291c46`, `rail`): Fixed left navigation rail surface and guest-header school mark container.
- **Elevated Slate** (`#382960`, `rail-hover`): Hover background for inactive sidebar navigation links and logout icon button.
- **Slate Hairline** (`#3d2d63`, `rail-line`): `1px` structural divider above the rail's user footer block.
- **Chalk Mist** (`#efe5f4`, `rail-text`): Primary text and icons for inactive items inside the dark rail.
- **Ash Sage** (`#b9a9d6`, `rail-muted`): Collapsible group headings, school subtitle, and secondary utility actions inside the dark rail (tuned for WCAG AA contrast on `#291c46`).
- **Pure White** (`#ffffff`, `surface`): Cards, inputs, modals, active tabs, and sticky headers (`90–95%` opacity with backdrop blur).
- **Cool Canvas** (`#efe5f4`, `page`): Root page background, subtle table header wash (`70%`), hover wash on rows and ghost buttons, and unchecked period tiles.
- **Recessed Slate** (`#efe5f4`, `tab-well`): Recessed pill track behind grouped filter tabs.
- **Cool Hairline** (`#e1d4ea`, `line`): `1px` borders for cards, headers, modal sections, and table row dividers.
- **Control Border** (`#cbbadb`, `line-strong`): `1px` borders for interactive controls (inputs, ghost buttons, segmented toggles, period selector) and scrollbar thumbs.
- **Wine Ink** (`#291c46`, `ink`): Primary text, headings, figures, dark text on rose buttons/pills, and dark toast surface (also aliased as `--color-brand-900` for dark surfaces and modal scrims).
- **Muted Pine** (`#5a4a78`, `ink-soft`): Form labels, table column headers, secondary body copy, and inactive tab labels.
- **Ledger Gray** (`#6e5f8a`, `ink-faint`): Card field labels, subtitles, timestamps, placeholders, icon defaults, and zero-count muted figures (tuned to pass contrast on both `#ffffff` and `#efe5f4`).

### Named Rules

**The Rose Beacon Rule.** dusty rose (`#e06fb2`) is strictly limited to active navigation, primary commitment buttons, and "happening now" indicators. Never paint passive backgrounds, secondary filters, or decorative banners rose — its rarity is what makes the active state unmistakable.

**The Dark-On-Rose Rule.** Never place white text on Dusty Rose (`#e06fb2` or `#e88cc2`). Always pair rose fills with Wine Ink (`#291c46`) text and icons at `600` weight.

**The Four-Status Signal Rule.** Attendance states always map to the same four hues across toggles, dots, proportional bars, and report cells: soft Green `#5cba8d` (`มา`), soft Yellow `#dba43a` (`สาย`), soft Red `#d9483b` (`ขาด`), and soft Blue `#5c9fe3` (`ลา`) — tokens `present`/`late`/`absent`/`leave` with `-50`/`-100` tints and `-ink` text. Never swap or reuse these hues for unrelated categories inside attendance views.

## Typography

**Display Font:** Pridi (weights 500, 600, 700; fallback `'Sarabun', ui-sans-serif, system-ui, sans-serif`)
**Body Font:** Sarabun (weights 400, 500, 600; fallback `'Noto Sans Thai', ui-sans-serif, system-ui, sans-serif`)
**Label/Mono Font:** JetBrains Mono (weights 400, 500; fallback `ui-monospace, 'SFMono-Regular', Menlo, monospace`)

**Character:** Geometric Thai headings in Pridi give room names, page titles, and attendance percentages crisp architectural presence, while Sarabun handles dense Thai rosters and multi-line guidance with open counters and clean diacritic spacing. JetBrains Mono locks student codes, subject codes, and period timestamps to a uniform mechanical rhythm.

### Hierarchy
- **Display** (`600`, `2.5rem` / `40px` desktop, `2.125rem` / `34px` mobile, `1.25` line-height): Public landing search hero headline (`ดูรายงานการเช็คชื่อ`) only.
- **Headline** (`600`, `1.75rem` / `28px` standard; `26px` on compact auth/attendance headers, `30px` on room report headers, `1.25` line-height): Primary screen `<h1>` titles in `PageHeader` and report headers, paired with `text-balance`.
- **Title** (`600`, `1.25rem` / `20px`, `1.35` line-height): Section headings, modal dialog titles, and interactive classroom card names.
- **Figure** (`600`, `1.625rem` / `26px` status counters; `2.125rem` / `34px` attendance rate KPI; `1.0625rem` / `17px` tally summaries, `1.25` line-height, `-0.025em` tracking, `tabular-nums`): Numeric metrics that must align cleanly as values update live during roll call.
- **Body** (`400`, `1rem` / `16px` base; `0.9375rem` / `15px` inside buttons, inputs, table cells, and subtitles, `1.625` line-height): Roster names, table data, modal copy, and form descriptions.
- **Label** (`500`, `0.875rem` / `14px` form labels and `th` headers; `0.8125rem` / `13px` tracked `0.025em` for `field-label` and status chips, `1.4` line-height): Small muted labels positioned directly above bold values or form controls.
- **Mono** (`400`–`500`, `0.875rem` / `14px`, `1.4` line-height, `-0.025em` tracking, `tabular-nums`): Student IDs, roster numbers, subject codes (`ค31101`), 4-digit PIN inputs, and period start/end times (`08:30–09:20`).

### Named Rules

**The Thai Breathing Room Rule.** Maintain a `16px` root font size with `1.625` body line height (`leading-relaxed`) and never drop operational copy below `13px`. Thai above- and below-baseline vowels and tone marks clip or crowd whenever controls shrink below this floor.

**The Tabular Ledger Rule.** Every count badge, attendance rate, period tally, student code, and timestamp must use `tabular-nums` so live roll-call increments never cause horizontal layout jitter.

## Layout

The application adapts its shell to the user's mode while keeping content geometry predictable:

- **Authenticated Operations Shell (Teacher & Admin):** On desktop (`lg` / `1024px+`), a fixed `272px` (`rail-w`) deep-wine sidebar occupies the left edge, offsetting the main column with `lg:pl-[272px]`. A `64px` (`h-16`) sticky translucent white header (`bg-white/95 backdrop-blur`) carries the live Thai school date beside an `8px` rose dot. Below it, `<main>` centers content inside a `1280px` max-width container with `16px` horizontal padding on mobile and `32px` on `sm+` (`640px+`), and `32px` vertical padding. On viewports below `1024px`, the sidebar collapses off-canvas (`-translate-x-full`) and opens as a slide-over drawer triggered by a `44px` menu button in the header over a `40%` Wine Ink backdrop.
- **Public Read Shell (Guests):** Visitors browsing public attendance reports need no sidebar. They receive a sticky `72px` translucent white top bar (`bg-white/90 backdrop-blur`) with the school mark on the left and a single ghost sign-in link on the right, over a `1100px` max-width main column (`px-4 py-8 sm:px-8`).
- **Focused Auth Canvas (`/login`):** Removes all navigation chrome and centers a `384px` (`max-w-sm`) card with `24px` outer padding on the blush canvas (`#efe5f4`).
- **Responsive Data Patterns:** Standard grids progress `1 -> 2 -> 3` columns (`sm:grid-cols-2 xl:grid-cols-3` for teacher room cards) or `2 -> 3 -> 6` columns (`grid-cols-2 sm:grid-cols-3 lg:grid-cols-6` for public grade indexes). Dense roster and admin room lists switch to stacked single-column cards below `640px` (`sm:hidden`) so Thai full names and `44px` action targets never wrap or clip, while 7-period report matrices remain horizontal tables (`min-w-[640px]` / `min-w-[760px]`) with a sticky first column below `768px` (`md`) and an explicit scroll hint.

### Named Rules

**The 44px Classroom Target Rule.** Every primary interactive control — buttons, inputs, select boxes, attendance status buttons, period selectors, and mobile row actions — must be at least `44px` (`h-11`) tall so standing teachers can tap accurately on phones and tablets without mis-taps.

## Elevation & Depth

This system uses a **border-first hybrid** depth model. Surfaces sit on the blush canvas (`#efe5f4`) and establish their primary boundary through `1px` hairlines (`#e1d4ea` for containers, `#cbbadb` for interactive controls). Shadows are subtle, neutral-charcoal tinted, and strictly proportional to z-layer height: flat controls at rest, gentle grounded lift on cards, and deep charcoal diffusion only on floating overlays (toasts, modals, and mobile drawers).

### Shadow Vocabulary
- **Card Rest** (`box-shadow: 0 1px 2px rgba(41,28,70,0.04), 0 2px 8px -2px rgba(41,28,70,0.06)`): Default ambient grounding for all `.card` containers on the blush canvas.
- **Card Hover** (`box-shadow: 0 4px 6px -1px rgba(0,0,0,0.1), 0 2px 4px -2px rgba(0,0,0,0.1)`): Applied on pointer hover to clickable classroom cards (`transition-shadow`).
- **Active Tab Lift** (`box-shadow: 0 1px 3px 0 rgba(0,0,0,0.1), 0 1px 2px -1px rgba(0,0,0,0.1)`): Lifts the selected white tab out of its Recessed Slate (`#efe5f4`) track.
- **Toast Float** (`box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1), 0 4px 6px -4px rgba(0,0,0,0.1)`): Suspends bottom-right Wine Ink feedback toasts at `z-50`.
- **Modal & Drawer Overlay** (`box-shadow: 0 25px 50px -12px rgba(41,28,70,0.20)`): Deep elevation for `z-40` modal dialogs (over `rgba(41,28,70,0.35)` scrim) and `z-30` mobile navigation drawers (over `rgba(41,28,70,0.40)` scrim).

### Named Rules

**The Border-First Lift Rule.** Never rely on drop shadow alone to separate a white surface from `#efe5f4`. Every card, modal, active tab, and sticky bar must pair its shadow with a `1px` border (`#e1d4ea` or `#6c51a0` when selected) so edges stay crisp on low-contrast classroom projectors and mobile screens.

## Shapes

Form language is crisp, utilitarian, and concentrically nested — friendly enough for a school register without becoming toy-like or pill-bloated:

- **Containers & Tracks (`12px` / `rounded-xl`):** Cards, modal shells, tab-strip wells, the hero public search input, and the `40×40px` school mark badge share a measured `12px` corner radius.
- **Controls & Navigation (`8px` / `rounded-lg`):** Buttons, form inputs, sidebar navigation pills, active tabs inside a `12px` well (`4px` inset preserves concentricity), segmented radio groups, icon buttons, and toasts all share an `8px` radius.
- **Compact Inlays (`6px` / `rounded-md`):** Count chips inside tabs, subject suggestion buttons, 7-period room-card status tiles, and report matrix status cells use a tighter `6px` radius so dense grids remain neat.
- **Badges & Indicators (`9999px` / `rounded-full`):** Semantic status chips, sidebar count/alert pills, user avatars, status dots, and proportional `StatusBar` tracks are full pills or circles.
- **Segmented Controls:** Multi-option classroom inputs (the 7-period selector and 4-status attendance bar) join adjacent buttons inside a single `1px` `#cbbadb` outer shell (`rounded-lg overflow-hidden`) separated by internal `1px` vertical dividers rather than loose floating buttons.
- **Motion Discipline:** State transitions (`colors`, `shadow`, `transform`) stay brief and functional; a global `@media (prefers-reduced-motion: reduce)` rule clamps all animations and transitions to `0.01ms`.

## Components

Every component prioritizes legibility, generous hit area, and instant visual state recognition.

### Buttons
Tactile `44px`-tall controls with clear commitment hierarchy.
- **Shape:** Gently rounded rectangle (`8px` radius), `44px` height (`h-11`), `16px` horizontal padding, `8px` icon-label gap, `15px` `500`–`600` weight text, `whitespace-nowrap`.
- **Primary (`btn-primary`):** Dusty Rose (`#e06fb2`) fill with `600`-weight Wine Ink (`#291c46`) text; deepens to Pressed Rose (`#e88cc2`) on hover. Reserved for the screen's main save or create action.
- **Ghost (`btn-ghost`):** Pure White (`#ffffff`) fill, `1px` Control Border (`#cbbadb`), Wine Ink (`#291c46`) text; shifts to Cool Canvas (`#efe5f4`) with Ledger Gray (`#6e5f8a`) border on hover. Used for secondary utilities ("มาเรียนทุกคน", "ยกเลิก", date steppers).
- **Danger (`btn-danger`):** Absent Rose (`#dc2626`) fill with Pure White text; deepens to Pressed Rose (`#b91c1c`) on hover. Used exclusively for destructive confirmation inside delete modals.
- **Hover / Focus / Disabled:** Smooth color transition; global `2px` Slate Pine (`#6c51a0`) focus-visible outline with `2px` offset; disabled buttons drop to `50%` opacity with `not-allowed` cursor.

### Chips
Compact semantic labels that communicate status or homeroom assignment at a glance.
- **Style:** Full pill (`9999px` radius), `2px` vertical by `10px` horizontal padding, `13px` `500`-weight text, `4px` icon gap, and a crisp `1px` inset ring (`ring-1 ring-inset`).
- **Variants:**
  - *Saved / Checked:* `#ecfdf5` fill, `#047857` text, `#a7f3d0` inset ring (often with a check icon).
  - *Homeroom / Brand:* Mist Pine (`#f7f2fb`) fill, Forest Ink (`#291c46`) text, Sage Border (`#dccbeb`) inset ring.
  - *Warning / Unsaved / Missing PIN:* Warm Parchment (`#fbeef0`) fill, Deep Ochre (`#291c46`) text, `mark-400/40` inset ring.
  - *Error / Locked:* `#fff1f2` fill, `#b91c1c` text, `#fecdd3` inset ring.
  - *Neutral / Unchecked:* Cool Canvas (`#efe5f4`) fill, Muted Pine (`#5a4a78`) text, Control Border (`#cbbadb`) inset ring.

### Cards / Containers
Structured register sheets that hold forms, rosters, and classroom overviews.
- **Corner Style:** Measured rounded corners (`12px` radius).
- **Background:** Pure White (`#ffffff`) against Cool Canvas (`#efe5f4`).
- **Shadow Strategy:** Card Rest shadow at rest; interactive room-picker cards step up to Card Hover shadow on hover with title color shifting to Forest Ink (`#291c46`).
- **Border:** `1px` Cool Hairline (`#e1d4ea`), `overflow-hidden` when housing full-bleed tables or sticky footers.
- **Internal Padding:** `20px` (`p-5`) for summary/room cards and modal bodies; `12px` (`p-3`) for table filter toolbars; table cells use `16px` horizontal by `14px` vertical padding (`px-4 py-3.5`) under `bg-page/70` `14px` semibold column headers.
- **Modal Dialog:** Centered white `.card` (`512px` default `max-w-lg`, `672px` wide `max-w-2xl`), `20px × 16px` bordered header with `20px` title and close button, body slot, and Cool Canvas (`#efe5f4`) bordered footer (`rounded-b-xl`) right-aligning ghost Cancel and primary/danger confirm buttons; dismissible via Escape or `brand-900/35` scrim click.

### Inputs / Fields
Generous single-line controls built for fast Thai typing and numeric code entry.
- **Style:** `44px` height (`h-11`), `8px` radius (`12px` and `56px` height on the public hero search bar), `1px` Control Border (`#cbbadb`), Pure White background, `14px` horizontal padding (`px-3.5`), `15px` Wine Ink text, Ledger Gray (`#6e5f8a`) placeholders.
- **Focus:** Border shifts to Slate Pine (`#6c51a0`) with a `3px` Pale Pine (`#efe5f4`) outer ring (`outline-none`); text caret is Deep Pine (`#553d82`).
- **Specialized Variants:** Subject codes and 4-digit teacher PINs combine `.input` with `.mono` (PIN fields center-align `26px` tracked `0.5em` numeric entry). Form labels (`.label`) sit `6px` above inputs in `14px` Muted Pine; read-only card metadata uses `.field-label` (`13px` tracked Ledger Gray over bold values).

### Navigation
Dual-role navigation anchored by the signature dark deep-wine rail.
- **Dark Sidebar Rail (Teacher & Admin):** Fixed `272px` width, Charcoal Slate (`#291c46`) surface. Top `72px` brand bar pairs a `40×40px` Dusty Rose `12px`-rounded school icon with white `19px` Pridi "เช็คชื่อ" and Ash Sage `13px` school subtitle. Collapsible nav groups use `14px` Ash Sage headers with a rotating chevron. Nav links are `48px` (`h-12`) tall, `8px`-rounded, `16px` Chalk Mist text with `20px` icons (`strokeWidth: 1.9` inactive, `2.3` active), hovering to Elevated Slate (`#382960`). The active route turns solid Dusty Rose (`#e06fb2`) with `600`-weight Wine Ink text. Right-aligned count pills show Alert Coral (`#ef4444`) for unresolved admin issues or subtle translucent circles (`bg-white/10` inactive, `bg-ink/10` active) for neutral totals. Bottom user block sits below a `1px` `#3d2d63` line with a `40px` Slate Pine avatar, role/name, quick PIN/password trigger, and logout button.
- **Tab Strip (`tab-strip`):** Recessed Slate (`#efe5f4`) `12px`-rounded track with `4px` padding holding `40px`-tall `8px`-rounded tabs (`15px` Muted Pine). Active tabs flip to Pure White with a `1px` Slate Pine (`#6c51a0`) border, Forest Ink text, subtle shadow, and a Deep Pine (`#553d82`) white-text count badge (`6px` radius, `12px` tabular numerals).

### Attendance Period & Status Matrix
The signature classroom workflow uniting period selection, fast roll call, and live proportion feedback inside one `896px` (`max-w-4xl`) card.
- **7-Period Radio Selector:** A 7-column joined grid (`rounded-lg border border-line-strong`) showing period number (`15px` semibold) over monospace start time (`12px`). Selected period fills Deep Pine (`#553d82`) with white text; already-checked periods carry a `6px` top-right dot (emerald on white, white on selected); the live period carries a `2px` bottom Dusty Rose bar.
- **4-Status Segmented Toggle:** Each student row displays four joined `44px`-tall radio buttons (`มา / สาย / ขาด / ลา` — full-width 4-column grid beneath the student name on mobile, right-aligned `min-w-14` cluster on `sm+`). Tapping a non-present state fills the button with its semantic hue and softly tints the entire roster row (`rose-50/50`, `mark-50/60`, `sky-50/50`) so exceptions pop during a quick scan.
- **Proportional StatusBar & Sticky Save Footer:** Live tabular counters above an `8px` pill `StatusBar` visualize class attendance proportions in real time; a sticky `bg-white/95 backdrop-blur` footer pins the period summary and full-width-on-mobile rose Save button at the bottom edge of the card.

## Do's and Don'ts

### Do:
- **Do** reserve Dusty Rose (`#e06fb2`) strictly for the active rail item, primary CTA buttons, and current-period markers, always paired with Wine Ink (`#291c46`) text (The Rose Beacon Rule & The Dark-On-Rose Rule).
- **Do** keep root body copy at `16px` with `1.625` line height and size every primary interactive control to at least `44px` (`h-11`) for standing classroom use on phones and tablets (The Thai Breathing Room Rule & The 44px Classroom Target Rule).
- **Do** pair every white card, modal, and active tab with a `1px` border (`#e1d4ea` or `#6c51a0`) alongside wine-tinted shadows (`rgba(41,28,70,...)`) so boundaries stay crisp on projectors (The Border-First Lift Rule).
- **Do** apply `tabular-nums` and `JetBrains Mono` to student codes, subject codes, period schedules, and live counters (The Tabular Ledger Rule).
- **Do** convert dense tables into stacked mobile cards below `640px` or keep a sticky first column with an explicit scroll hint on 7-period report matrices below `768px`.

### Don't:
- **Don't** put white text on Dusty Rose (`#e06fb2`) or Pressed Rose (`#e88cc2`) — contrast fails readability for classroom users of all ages.
- **Don't** shrink operational controls below `44px` height or body/roster text back to the rejected `13–14px` pale-gray SaaS density.
- **Don't** render the dark sidebar rail on public guest report pages; keep public lookup frictionless with the `72px` top bar and `1100px` reading container.
- **Don't** mix raw un-tokenized cool-slate grays (`slate-300`) or navy-tinted shadows (`rgba(20,38,64,...)`) into the deep-wine neutral system — stick to the `ink`, `line`, and `rgba(41,28,70,...)` scale.
- **Don't** reassign the four semantic attendance hues (present, late, absent, leave) to arbitrary decorative tags inside roll-call or report views.
