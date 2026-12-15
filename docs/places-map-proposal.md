# Proposal: Places map view

- **Status:** **Proposed — not yet approved by Emi.** Kari built it on branch `feat/places-map` so it can be reviewed together with this doc in one PR; nothing ships until Emi approves the PR.
- **Proposed by:** Kari
- **Last updated:** 2026-12-14
- **Affects:** `docs/product-spec.md` (Places, Scope boundaries), `docs/technical-architecture.md` (data model, external services), `place_locations` schema and the `sync_place_locations` / `merge_duplicate_subjects` RPCs, `.github/workflows/deploy.yml`.

## Summary

Add a **Map** view to the Places tab: one pin per saved place location, like Google Maps, but everything shown when you tap a pin comes from our own data. Tapping a pin opens a side panel on desktop and a bottom sheet on phones with the place's photo, name, Kari's and Emi's ratings side by side, linked menu items, our reviews, and our own chips (Visited / Want to try, area, tags).

To place pins we need coordinates. `place_locations` stored only addresses, so this adds latitude/longitude columns, looks addresses up after a place is saved, and lets us find pins for places saved before the map existed.

## Scope change to approve

The product spec currently lists **in-app mapping** under *Proposed future exclusions* ("Place records may still link out to Google Maps"). Approving this means moving in-app mapping of saved places into scope. Location tracking stays excluded: the map never asks for or uses the device's location.

## Goals

- See all saved places on one map and spot clusters by area at a glance.
- Tap a pin and get *our* view of the place: who liked it, what we ordered, what we wrote.
- Reuse the filters we already have on the Places list so the list and map always agree.

## Non-goals

- Google-style extras: opening hours, price level, website, phone, popular times, share buttons, or third-party photos and reviews.
- Search for new places on the map or importing places from Google. Places are still added through the existing Place form.
- Device location, "near me", directions inside the app, or route planning.
- Offline maps.

## User-visible behavior

### Entry point

- The Places tab has a compact **List | Map** toggle next to the existing filters. List stays the default.
- The Map view is reflected in the URL as `#/places?view=map`, so it survives reload and Back/Forward. (`#/places/:id` already means a place detail page, so the map doesn't use `#/places/map`.) Covered by `hashRoute` tests.

### Map

- A calm, low-detail basemap (CARTO Positron; Dark Matter in dark mode) tinted to the current Appearance palette, so it blends into Warm Paper, Matcha Linen, Rosewood, Golden Hour and Nordic Slate.
- One pin per `place_locations` row that has coordinates. A place with several branches shows one pin per branch; all of them open the same place.
- Pins use the palette's colors: filled for **Visited**, outlined for **Want to try**, and the palette's second accent for the selected pin. A small legend explains the two styles.
- On open, the map fits all visible pins; a **Show all pins** button re-fits after panning around.
- Pins that overlap on screen (two branches in one mall, or nearby places when zoomed out) fan out slightly so each one stays tappable.
- Places whose address couldn't be located don't get a pin. A note says "N places aren't on the map yet" with a **Find them on the map** button (see *When geocoding happens*).
- Hovering or focusing a pin shows the place name; tapping it opens the panel.

### Filters (our own chips)

The map uses the **same filter state** as the list, so switching views never changes what's selected:

- **Visited / Want to try** (existing `tryStatus` filter).
- **Area** chips, from existing location labels (shown when 2+ areas exist). With an area selected, only that area's branches get pins.
- **Tags** (existing shared tags).
- The existing text search also filters pins.

### Place panel

Desktop: a panel docked on the right side of the map (about 360px); the map stays interactive. Phone: a bottom sheet that sits above the app's bottom tab bar. Half-open it shows the name, chips and both ratings; drag the handle up (or tap it) for the full panel with the photo, and swipe down to collapse or close.

Contents, all from our data, in this order:

1. **Photo**: the place's first attached photo (existing private Storage photos); a simple placeholder when none.
2. **Name** and the tapped branch's address.
3. **Our chips**: Visited or Want to try, the branch's area label, tags (tapping a tag filters by it).
4. **Ratings, side by side**: Kari's rating and Emi's rating in their member colors. **No combined or average score**, consistent with the existing rule that reviews don't produce a couple rating. A member with no rating shows "Not rated yet", with a **Rate** (or **Mark visited**) button.
5. **Menu items** linked to the place, each showing Kari's and Emi's ratings the same way.
6. **Our reviews** of the place, newest first.
7. **Open place** link to the full detail page (`#/places/:id`) for editing, photos, memories, and everything else.

Explicitly left out: hours, price, website, phone, share buttons, and any data fetched from Google or other providers.

### Fixing a wrong pin

Geocoders sometimes land on the wrong spot (strip malls, new buildings). For now, pasting a Google Maps link as the address places the pin exactly (see *Map links* below). Proposed follow-up (not built): an **Adjust pin** action in the location editor to drag the pin by hand. The database function it needs (`set_place_location_coordinates`, source `manual`) is already in the migration.

### Accessibility and responsiveness

- Pins are keyboard-focusable buttons labeled with the place name and status; Enter or Space opens the panel, Escape closes it and returns focus to the pin.
- The List view remains the fully accessible way to browse; the map is an extra view, not a replacement.
- No horizontal overflow on phones (spec acceptance criterion 12). Checked at iPhone SE, iPhone 13 and Pixel 7 sizes in light and dark palettes.

## Map provider

| | **Built: Leaflet + CARTO map images** | Tried: OpenFreeMap via MapLibre | Considered: Google Maps |
|---|---|---|---|
| Look | Low-detail Positron / Dark Matter, tinted to the palette with a color filter | Same low-detail look, palette color applied exactly | Google's map |
| Map code size (gzipped, loaded only when Map opens) | **~50 KB** | ~490 KB | Loaded from Google |
| Key / account | Free CARTO key (personal use), no account | None | Google Cloud billing account with a card |
| Limits | Free for non-commercial use, attribution shown on the map | No limits | Free monthly caps, billed after |

**Kari's pick: Leaflet + CARTO.** It looks almost identical to the MapLibre version at about a tenth of the size, and stays free with no billing account. The tint is a color filter over the map images, so water and parks pick up the palette color too; that's the only visible difference.

Setup:

- `VITE_CARTO_BASEMAP_KEY` in `.env.local` for local development (git-ignored).
- A GitHub Actions secret with the same name; `deploy.yml` passes it to the build.
- Without a key, the map falls back to OpenStreetMap's standard map images. A wrong key shows CARTO's "API key required" watermark.

Address lookups (geocoding) use OpenStreetMap's Nominatim through our own `api/geocode.ts` function; no key needed. The map lives in `src/components/places/` and the lookup in `api/geocode.ts`, so switching providers later only touches those.

## Data model and migration

Migration: `supabase/migrations/20261214230000_place_location_coordinates.sql`, with tests in `supabase/tests/place_location_coordinates.test.sql`.

### Schema change

New nullable columns on `public.place_locations`:

| Column | Type | Notes |
|---|---|---|
| `lat` | `double precision` | `check (lat between -90 and 90)` |
| `lng` | `double precision` | `check (lng between -180 and 180)`; `lat` and `lng` are both null or both set. |
| `geocode_source` | `text` | `'nominatim'`, `'google'`, `'link'` (read from a pasted map link), or `'manual'` (pin set by hand). |
| `geocoded_address` | `text` | The exact address the coordinates were found for, so a changed address never keeps a stale pin. |
| `geocoded_at` | `timestamptz` | When coordinates were last set. |

No new table and no RLS changes: the existing `place_locations` policies (Kari and Emi only) already cover the new columns. No PostGIS; with our data size, plain lat/lng is enough.

### RPC changes

- `sync_place_locations` used to **delete every location and re-insert them** on each save, which would have erased pins on every edit. It now keeps a location's coordinates when its `id` and address are unchanged, takes new coordinates from the save when provided, and clears them when the address changed.
- New `set_place_location_coordinates` stores a pin for one location, **only if the location still has the address it was looked up for**. A lookup that finishes after someone edited the address can't pin the old spot.
- `merge_duplicate_subjects` now copies coordinates along with the locations it moves to the kept place.

### When geocoding happens

- **After saving**, only for locations whose address is new or changed. The lookup runs in the background, so saving is never slower; if it fails, the place simply has no pin yet.
- **Never while typing.** No autocomplete, which Nominatim's policy forbids.
- **One at a time**, more than a second apart, per Nominatim's 1 request/second limit, with an identifying User-Agent (optionally `NOMINATIM_CONTACT_EMAIL`).
- **US and Mexico only** by default, so vague names like "Plaza de Armas" don't land on another continent (`GEOCODE_COUNTRY_CODES` to change).
- **One retry** when nothing is found: unit numbers like "B101" or "Ste 4" are removed and spelled-out house numbers ("One") become digits.
- **Map links:** a pasted Google Maps or OpenStreetMap link with coordinates is used directly. Short `maps.app.goo.gl` links are followed on the server (Google hosts only) to read the pin.
- **Places saved before the map:** the **Find them on the map** button looks up every location without a pin and reports any it couldn't find.
- In local demo mode, the dev server does the lookups without a login so the map can be tried locally.

## Privacy

- Addresses are restaurant/venue addresses, not our home address. `api/geocode.ts` refuses requests without a signed-in Kari or Emi session.
- Viewing the map loads map images from CARTO (or OpenStreetMap as the fallback), so the provider sees which area is viewed and the viewer's IP, like any map site.
- No device location is requested.

## Rollout

Built on `feat/places-map`:

1. Migration, RPC changes, and database tests.
2. `api/geocode.ts` and background geocoding after saves, plus the **Find them on the map** button.
3. Map view, filters, place panel / bottom sheet, palette theming, route and unit tests.

Before deploying (after approval):

1. Apply the migration **before** the new frontend deploys (the app reads the new columns).
2. Add the `VITE_CARTO_BASEMAP_KEY` GitHub secret.
3. After the first deploy, use **Find them on the map** once for places saved earlier.
4. Update `docs/product-spec.md` and `docs/technical-architecture.md` to describe the shipped behavior, and record the decision in `knowledge/` only after it's approved.

Possible follow-ups: *Adjust pin*.

## Open questions for review

1. **Map provider:** OK with Leaflet + CARTO and its free key (stored as a GitHub secret)?
2. **Scope:** OK to move in-app mapping of saved places out of *Proposed future exclusions*?
3. **Ratings with several reviews:** the panel shows each person's most recent rating. OK, or something else?
4. **Open in Maps link:** the Places cards keep their existing **Maps** button. The panel currently leaves it out to stay strictly our own info; add it there too?
5. **Adjust pin:** worth adding as a follow-up?
6. **Default view:** the Places tab opens on List, and on Map only via the `?view=map` link. OK, or remember the last view used?

## References

- [CARTO basemaps](https://carto.com/basemaps/) and [free key](https://carto.com/basemaps/apikey)
- [Nominatim usage policy](https://operations.osmfoundation.org/policies/nominatim/)
- [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/)
- [OpenFreeMap](https://openfreemap.org)
- [Google Maps Platform pricing categories and free caps](https://developers.google.com/maps/billing-and-pricing/pricing-categories)
