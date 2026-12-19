# Local Providers — frontend (v1)

Mobile-first React app for finding local merchants, service workers and craftspeople ("providers").
Built with Vite + React + TypeScript + react-router-dom and plain CSS. It talks to the backend
described in [`../docs/api-v1.md`](../docs/api-v1.md).

## Run it

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

The dev server proxies `/api` to the backend at `http://localhost:5080`, so start the backend first.
In development the backend returns a `devCode` for phone login; the login page shows it as a hint.

## Configuration

Copy `.env.example` to `.env` if you need to point at another API:

```
VITE_API_URL=            # empty = same origin (default; uses the dev proxy)
VITE_API_URL=https://api.example.com
```

## Scripts

| Command           | What it does                                  |
| ----------------- | --------------------------------------------- |
| `npm run dev`     | Start the dev server with the `/api` proxy    |
| `npm run build`   | Type-check (`tsc -b`) and build into `dist/`  |
| `npm test`        | Run the component tests once (Vitest + jsdom) |
| `npm run lint`    | Lint with oxlint                              |
| `npm run preview` | Serve the production build locally            |

## Routes

| Path                              | Page                                                           |
| --------------------------------- | -------------------------------------------------------------- |
| `/`                               | Search + categories grouped by Services / Shops / Crafts & art |
| `/providers?categoryId=&q=&sort=` | Provider list with sort and "Load more"                        |
| `/providers/:id`                  | Details, rating summary, show number / call, reviews           |
| `/login?returnTo=`                | Phone + one-time code sign-in, optional name step              |
| `/become-provider`                | Create your listing (sign-in required)                         |

Browsing never needs an account. Sign-in is asked only to see/call a number, write a review or
list yourself; afterwards the app returns to the page you were on (and finishes the action via
`?action=call` / `?action=review`).

## Code layout

```
src/
  api.ts         typed API client + types from the contract
  auth/          auth context (token + user in localStorage, 401 → sign out)
  components/    Header, ProviderCard, StarRating, StarInput, RequireAuth, Status
  pages/         one file per route
  lib.ts         small helpers (safe returnTo, dates, phone check)
  test/          test setup and helpers
```
