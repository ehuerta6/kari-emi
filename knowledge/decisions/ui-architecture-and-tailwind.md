# Decision: UI architecture and Tailwind CSS v4 design system

- **Status:** Approved and implemented.
- **Date:** 2026-12-14 (reconciled from 2026-12-09)
- **Approval source:** User-requested UI/UX iterations, global member identity, review-linking & SOLID detail refactor, user-flow simplification, the merged [Photos calendar PR #16](https://github.com/ehuerta6/kari-emi/pull/16), the requested sidebar and appearance redesign in [PR #18](https://github.com/ehuerta6/kari-emi/pull/18), and the Album redesign (scrolling months, month rail, photo-less memory markers) requested by Kari, with Emi's go-ahead to update this note.

## Context

Early single-column card stacks created excessive vertical scrolling, hid wishlist/preferences behind extra navigation, and accumulated monolithic form and CSS debt. The user requested a calmer, lower-scroll editorial interface with dedicated views, side-by-side comparisons, and consistent Tailwind CSS styling.

## Decision

- **Navigation & layout:** Six primary content tabs (`Home`, `Timeline`, `Album`, `Places`, `Movies`, `Reviews`) in a collapsible sidebar, with entity-scoped URL hash routing (`#/places/:id`, `#/movies/:id`, `#/menu-items/:id`, `#/items/:id`, and `#/album`, with the older `#/photos` link still accepted), a 5-action `+ Add` menu (`Log memory`, `Review`, `Plan / Idea`, `Place`, `Movie / Show`), global search (`Cmd/Ctrl + K`), and the `Kari & Emi` profile control. The sidebar can be collapsed with `[`.
- **Personal appearance:** `AppearanceDrawer` offers per-member, per-device light/dark mode, color palette, typography, card surface, density, profile-accent colors, and sidebar-collapse preference. `useAppearance` stores these settings in member-keyed browser `localStorage`; they are not shared through Supabase.
- **Album:** `PhotosView` (`src/views/PhotosView.tsx`) presents event and catalog-item photos as a scrolling album: months with photos or completed memories, plus the current month, stacked newest first as square-tile calendars, with a month rail (sticky side list on desktop, horizontal chips on phones) that shows photo counts, highlights the month in view, and jumps between months. Completed memories without photos are marked with a dot. It keeps the day sheet grouped by memory or subject, date-specific memory creation from empty days, and the in-app lightbox. Event photos use the event's local calendar date; subject photos use the subject date or a creation-date fallback.
- **Home bento:** Two-column desktop layout with a quick-capture bar (`Someday / Today / Tomorrow` + custom date and optional saved-place link) above `Plans` and `Ideas` on the left, and `Latest reviews` on the right.
- **Side-by-side reviews & smart linking:** Individual takes appear side by side per subject with single-row category chips, a 1-tap `Missing mine` pill, and a compact comparison `<select>`. Non-numeric consensus cues (`Both loved it`, `Split take`) preserve no combined couple rating, while `reviewLinking.ts` reconciles legacy unlinked reviews with exact catalog matches.
- **SOLID per-entity detail views:** `SubjectDetailView` dispatches to `PlaceDetailView`, `MovieDetailView`, `MenuItemDetailView`, and `GenericItemDetailView`, hiding empty optional sections in favor of compact inline footer actions.
- **Global member identity:** `getGlobalMemberVars(profiles)` injects `--member-kari-*` and `--member-emi-*` CSS custom properties across `.app-shell`. `MemberAvatar` and `MemberSegmentedPicker` surface each member's custom color and avatar consistently across all views and forms.
- **Dedicated visual timeline:** Centered spine with Month + Year flags, month jump bar, alternating left/right white pointer cards, opposite-side day/time labels, and a compact *"Memory throwback"* resurfacing strip.
- **UX polish & accessibility:** Actionable/celebratory empty states with `aria-live="polite"`, per-tab filter reset on tab switch, `/` search shortcut, `[` sidebar toggle, `Cmd/Ctrl + K` global search (navigating memories to Timeline and linked reviews to detail pages), `Cmd/Ctrl + Enter` modal submit, `Esc` modal close, rating-based review sorting, and `44×44 px` touch targets under `@media (pointer: coarse)`.
- **Styling & modular modals:** Tailwind CSS v4 (`@tailwindcss/vite`) combined with semantic theme tokens (`src/styles/tokens.css`) and shared component styles (`src/styles/components.css`). Forms live under `src/components/modals/` sharing a single `Modal` wrapper and `MemberSegmentedPicker`.

## Consequences

- Adding new views or components uses semantic Tailwind theme tokens (`bg-surface`, `text-ink`, `bg-blue`, `bg-brown`) without CSS drift.
- Vercel serves the app at the root path. Hash routing keeps navigation between app views.
