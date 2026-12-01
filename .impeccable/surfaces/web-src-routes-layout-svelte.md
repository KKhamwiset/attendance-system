---
version: 1
slug: "web-src-routes-layout-svelte"
primary_target: "web/src/routes/+layout.svelte"
related_targets: []
---

# Surface brief: attendance app (all screens)

Scope: whole web app — public landing/search and reports, login, teacher room picker / attendance / homeroom pages, admin rooms / teachers / subjects / import. Mode: Operate (public reports lean Read). Build path: code-led (app screens).

Audience and job: teachers check a room's period on any device; admin maintains rooms, teachers, PINs, subjects, imports; parents and students look up attendance without signing in. Constraint from the user: the previous UI was too small to read — everything grows (16px body, 44px controls, larger tables).

## Direction contract

THESIS: A calm operations console where the active place is always amber — the user's pinned CRM reference ("ผมอยากได้ประมาณนี้"), refusing the pale all-white SaaS shell with tiny gray text the app had.

OWN-WORLD: Charcoal-green sidebar (#2C3836) with muted group headers and chevrons; amber (#F5C342) active pill and primary buttons with dark text; red count badges; light gray page (#F1F3F4); white cards, 1px cool border, 12px radius, soft offset shadow; small gray labels over bold values; green check pills for "checked/saved"; dark-green selection for tabs and periods.

STORY: A teacher sees where they are (amber pill), picks a room, the period and subject, taps statuses with big targets, saves. Admin scans tables and badges for what needs attention (teachers without PIN). Parents search and read a plain report.

FIRST VIEWPORT: Desktop: 272px dark sidebar left (school mark top, grouped nav, user block bottom); main column on gray: page title 28px, primary amber action top-right, content in white cards. Mobile: sidebar becomes an overlay; header bar with menu button.

FORM: Operate shell, standard web controls; signature move = amber active pill + count badges in the dark rail, echoed by the tab strip with count chips. seed: none (pinned) — "ผมอยากได้ประมาณนี้แล้วตอนนี้ UI มันดูเล็กไปอ่านลำบากขยายขนาดเพิ่มด้วย" with the attached CRM reference image.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
