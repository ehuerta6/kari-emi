# Decision: UI architecture and Tailwind CSS v4 design system

- **Status:** Approved and implemented.
- **Date:** 2026-12-06
- **Approval source:** User-requested UI/UX iterations, side-by-side review layout, dedicated visual timeline, Tailwind migration, and UX polish pass.

## Context

Early single-column card stacks created excessive vertical scrolling, hid wishlist/preferences behind extra navigation, and accumulated monolithic form and CSS debt. The user requested a calmer, lower-scroll editorial interface with dedicated views, side-by-side comparisons, and consistent Tailwind CSS styling.

## Decision

- **Navigation & layout:** Four primary tabs (`Home`, `Timeline`, `Places & Things`, `Kari & Emi`) synced to URL hash routing (`window.location.hash`) for native browser Back/Forward support, plus a 4-tab mobile bottom bar. No footer.
- **Home bento:** Two-column desktop layout pairing compact `Upcoming plans` (with inline quick-add) on the left and `Reviews · Side by side` on the right.
- **Side-by-side reviews:** Individual takes for Kari and Emi appear side by side per subject with `All`, `Both`, `Missing mine`, and `Waiting` filters, plus non-numeric consensus cues (`Both loved it`, `Split take`) while strictly preserving no combined couple rating.
- **Dedicated visual timeline:** Centered spine with Month + Year flags, month jump bar, alternating left/right white pointer cards, opposite-side day/time labels, and a compact *"Memory throwback"* resurfacing strip.
- **Profiles & live identity:** Side-by-side columns with both `Wishlist` (with clickable external links) and `Preferences` always visible, `You` badge, and `Edit profile` modal. All UI surfaces read live `profiles` state rather than static member constants.
- **UX polish & accessibility:** Actionable/celebratory empty states with `aria-live="polite"`, per-tab filter reset on tab switch, `/` search shortcut, `Cmd/Ctrl + Enter` modal submit, `Esc` modal close, date quick-picks (`Today`, `Tomorrow`, `This weekend`), and `44×44 px` touch targets under `@media (pointer: coarse)`.
- **Styling & modular modals:** All custom stylesheet rules were replaced with Tailwind CSS v4 (`@tailwindcss/vite` + `@theme` tokens in `src/styles/index.css`) preserving the cozy dusty-blue (`#46698a`), warm cocoa-brown (`#80614c`), mist-gray (`#ebedf0`), and fixed white (`#ffffff`) card palette. Forms were split into focused modules under `src/components/modals/` sharing a single `Modal` wrapper.

## Consequences

- Adding new views or components uses semantic Tailwind theme tokens (`bg-surface`, `text-ink`, `bg-blue`, `bg-brown`) without CSS drift.
- Static deployment works on both root domains and subpaths (`base: './'` + hash routing).
