# Local Providers (project01)

A hyper-local directory for the people you need nearby: shops, service workers
(plumbers, electricians, repair), and artists and craftspeople (miniatures, pottery,
paintings and more). Everyone listed is a **provider**.

**Version 2 (this branch)** builds on version 1 (see below) and adds:

- **First-login onboarding** with as few questions as possible: "I'm looking for providers" or
  "I'm a provider". Providers pick their category (all categories listed), say whether they have a
  **shop** or share a **skill**, add a name, area, optional photo and their **location (required)**.
- **Provider profiles** with a profile photo, a gallery (shop photos, or a portfolio of works for
  artists and craftspeople), map location and address.
- **Shop and skill tags.** Shops show their exact pin and address. Skill providers (no shop) only
  show an approximate area, rounded to about 1 km, and distance searches use that rounded spot too.
- **Nearby search**: use your location, pick a radius (1–50 km) and sort by distance. Map view
  with OpenStreetMap.
- **Reviews like Google reviews**: photos on reviews (up to 4), edit your review, sort by
  newest/highest/lowest, filter to reviews with photos, owners can reply. Filter providers by
  minimum rating and sort by highest or lowest rating.
- **Report a review** for moderation. Admins can hide abusive reviews (hidden reviews don't count
  in the rating) or dismiss the report.
- **Verified ("authorized") tag.** Providers added by an admin can be verified straight away.
  Others request verification from their merchant panel with proof photos, and an admin approves
  or rejects it. Verified providers get a small boost in the default ranking.
- **Merchant panel** (any user with a listing can switch to it): stats, edit profile and
  location, manage photos, reply to reviews, request verification.
- **Super admin panel**: overview, verification queue, reported reviews, providers (add, verify,
  delete), users (make admin), categories.

Version 1 is the basic app (also on the `main` and `version-1` branches):

- Browse providers by category, search by name or area, sort by rating.
- See each provider's rating and reviews. No sign-in needed to browse.
- Sign in with your **phone number and a one-time code** (no Google account needed).
  Sign-in is only asked when you want to see/call a number, write a review, or list yourself.
- Signed-in users can write one review (1–5 stars + comment) per provider and list
  themselves as a provider.


## Stack

| Part      | Tech                                                    |
|-----------|---------------------------------------------------------|
| Backend   | .NET 10, ASP.NET Core minimal APIs, EF Core, JWT         |
| Database  | PostgreSQL 16 + PostGIS (radius search)                  |
| Frontend  | React 19, TypeScript, Vite, React Router, Leaflet maps   |
| Tests     | xUnit + WebApplicationFactory (real Postgres), Vitest    |

```
backend/   ASP.NET Core API (src/Project01.Api) and tests (tests/Project01.Api.Tests)
frontend/  React app
docs/      API contract
```

## Run it locally

You need the .NET 10 SDK, Node 20+ and Docker (or your own PostgreSQL 16).

```bash
# 1. Database
docker compose up -d

# 2. API on http://localhost:5080 (creates the schema and sample listings in Development)
cd backend
dotnet tool restore
dotnet run --project src/Project01.Api --launch-profile http

# 3. Frontend on http://localhost:5173 (proxies /api to the backend)
cd frontend
npm install
npm run dev
```

In development the SMS sender is a mock: the one-time code is written to the API log and
also shown on the sign-in screen, so you can log in with any Indian mobile number.

**Admin in development:** sign in with `9999999999` to get the super admin panel. In other
environments, list admin numbers in `Admin__Phones__0`, `Admin__Phones__1`, ... (those numbers
become admins when they sign in). Admins can make other users admins from the panel.

**Uploaded images** are stored on the API's disk in `backend/src/Project01.Api/uploads`
(`Storage:UploadsPath`) and served at `/uploads/...`. For production, point this at a persistent
volume or implement `IFileStorage` for cloud storage (S3, Azure Blob).

**Maps** use OpenStreetMap tiles. That's fine for development and light use; for a busy
production site, use a tile provider that allows your traffic.

## Tests

```bash
cd backend && dotnet test      # needs the database from docker compose running
cd frontend && npm test
```

Backend tests create a throwaway database per run (`project01_test_<guid>`) and drop it
afterwards. Point `TEST_DATABASE_URL` at another server if needed.

## Configuration

Settings live in `backend/src/Project01.Api/appsettings*.json` and can be overridden with
environment variables (see `backend/.env.example`). Outside Development you must set:

- `Jwt__SigningKey`: a random string of at least 32 characters.
- `ConnectionStrings__Default`.
- `Otp__Provider=Msg91` with `Otp__Msg91__AuthKey` and `Otp__Msg91__TemplateId` to send real SMS
  (the MSG91 template needs an `otp` variable). Other SMS providers can be added by implementing
  `ISmsSender`.

This repository is public: keep real keys in environment variables or `dotnet user-secrets`,
never in committed files.

## Database migrations

```bash
cd backend
dotnet ef migrations add <Name> -p src/Project01.Api -o Data/Migrations
```

The API applies pending migrations on startup (`Database:MigrateOnStartup`).

**Upgrading a version 1 database:** the version 2 migration runs on startup. Existing listings
keep working but have no location until their owner (or an admin) edits them, so they don't show
up in nearby searches until then. People who signed up in version 1 are not asked the onboarding
question again.

## API

See [docs/api-v1.md](docs/api-v1.md) and the version 2 changes in [docs/api-v2.md](docs/api-v2.md).
