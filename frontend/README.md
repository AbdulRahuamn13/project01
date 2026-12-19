# Local Providers — frontend (v2)

Mobile-first React app for finding local shops, service workers and craftspeople ("providers").
Built with Vite + React + TypeScript + react-router-dom, plain CSS and Leaflet maps. It talks to the
backend described in [`../docs/api-v1.md`](../docs/api-v1.md) and
[`../docs/api-v2.md`](../docs/api-v2.md) (v2 wins where they differ).

## Run it

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

The dev server proxies `/api` **and** `/uploads` to the backend at `http://localhost:5080`, so start
the backend first. In development the backend returns a `devCode` for phone login; the login page
shows it as a hint.

## Configuration

Copy `.env.example` to `.env` if you need to point at another API:

```
VITE_API_URL=            # empty = same origin (default; uses the dev proxy)
VITE_API_URL=https://api.example.com
```

Image URLs from the API are relative (`/uploads/...`); the app prefixes them with `VITE_API_URL`
when it is set (`assetUrl()` in `src/api.ts`).

## Maps

Maps use [Leaflet](https://leafletjs.com/) via `react-leaflet` with the standard
**OpenStreetMap tiles** (`https://{s}.tile.openstreetmap.org/...`). The "© OpenStreetMap
contributors" attribution is required by the OSM tile usage policy and is always shown on the map.
The public OSM tile servers are fine for development and light use; for real traffic switch
`TILE_URL` / `TILE_ATTRIBUTION` in `src/components/map/config.ts` to a tile provider you have an
agreement with (MapTiler, Stadia, Thunderforest, your own server…). The default map centre (Nooranad,
Kerala) lives in the same file.

Leaflet and its CSS are lazy-loaded (`src/components/map/index.tsx`), so pages without a map don't
download them. `LeafletMaps.tsx` imports `leaflet/dist/leaflet.css` and re-points the default marker
icon at the bundled images (the usual bundler fix).

- **Shops** show an exact pin and their address.
- **Skill providers** show a faint ~1 km circle: the API only publishes an approximate position.

## Scripts

| Command           | What it does                                       |
| ----------------- | -------------------------------------------------- |
| `npm run dev`     | Start the dev server with the `/api` + `/uploads` proxy |
| `npm run build`   | Type-check (`tsc -b`) and build into `dist/`       |
| `npm test`        | Run the component tests once (Vitest + jsdom)      |
| `npm run lint`    | Lint with oxlint                                   |
| `npm run preview` | Serve the production build locally                 |

## Routes

| Path                       | Page                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `/`                        | Search, "near me" shortcut, categories grouped by Services / Shops / Crafts & art          |
| `/providers`               | Browse: search, filters, sort, near me + radius, list / map toggle, "Load more"           |
| `/providers/:id`           | Details: photos/works gallery + lightbox, map, ratings breakdown, reviews, call            |
| `/login?returnTo=`         | Phone + one-time code sign-in (first login continues to onboarding)                        |
| `/onboarding?returnTo=`    | "What brings you here?" — user path, or the short provider path (sign-in required)         |
| `/become-provider`         | Straight into the provider path (sign-in required)                                         |
| `/merchant`                | Merchant panel: stats, reviews + replies, photos, edit profile, verification               |
| `/admin`                   | Admin panel (role `admin` only): overview, verification, reports, providers, users, categories |

Browse filters live in the URL (`q`, `categoryId`, `kind`, `type`, `verified=1`, `minRating`, `sort`,
`near=1`, `radius`, `view=map`), so results can be shared and the back button works. The position
itself is never put in the URL.

## v2 features

- **Onboarding** (as few questions as possible): after the first sign-in (`user.onboarded === false`)
  people answer "What brings you here?". *I'm looking for providers* → `POST /api/me/onboarding`
  (+ optional name). *I'm a provider* → category (all categories, grouped, searchable) → shop or skill
  → name, area, optional address (shops), optional profile photo, and **location** (required:
  "Use my current location" or tap/drag a pin on the map) → `POST /api/providers` → merchant panel.
  The customer phone defaults to the sign-in number; everything else can be added later.
  Signed-in people who haven't answered are redirected to the question (`OnboardingGate`).
- **Browse**: category, kind, shop/skill, verified only, minimum rating; sort by best match,
  nearest, highest/lowest rating, newest, name. "Near me" asks for the browser location, sends
  `lat`/`lng`/`radiusKm` (1, 2, 5, 10, 25, 50 km), shows distances and sorts by distance by default.
- **Cards** show profile photo (or initials), Shop/Skill tag, Verified badge, stars, distance, area.
- **Details**: gallery ("Works" for crafts) with a keyboard-friendly lightbox; exact pin + address for
  shops, approximate circle for skills; rating breakdown bars; reviews sortable (newest / highest /
  lowest) and filterable (with photos); review photos; owner replies; write/edit a review with up to
  4 photos; "Report" on other people's reviews.
- **Uploads**: JPEG/PNG/WebP up to 5 MB, checked in the browser before `POST /api/uploads`.
- **Merchant panel** (header link when you own a listing): stats, reply / edit / delete replies,
  photos (max 12, with captions), full profile editor incl. map picker, verification requests with
  1–5 proof photos and the admin's notes. People without a listing get a "Become a provider" prompt.
- **Admin panel** (header link for admins): stats, verification queue (evidence photos, approve /
  reject with note), reported reviews (hide or dismiss), providers (search, verified filter,
  verify/unverify, delete, add with owner phone), users (make/remove admin), categories (add/edit).

## Code layout

```
src/
  api.ts           typed API client + types (v2), uploads, assetUrl()
  filters.ts       browse filters <-> URL <-> API query
  auth/            auth context (token + user in localStorage, 401 → sign out)
  components/      Header, ProviderCard, Avatar, Badges, StarRating/StarInput, RatingBreakdown,
                   ImagePicker, Lightbox, LocationField, CategoryPicker, ProviderForm, ReviewForm,
                   ReviewItem, Tabs, OnboardingGate, RequireAuth, Status
  components/map/  Leaflet maps (lazy-loaded) + tile config
  pages/           one file per route; merchant/ and admin/ hold the panel sections
  lib.ts           small helpers (safe returnTo, dates, distance, initials, geolocation)
  test/            test setup, fetch/geolocation mocks, fixtures, map mock
```

Tests mock the map module (`vi.mock('../components/map', () => import('../test/mapMock'))`);
`components/map/LeafletMaps.test.tsx` mounts the real Leaflet components as a smoke test.
