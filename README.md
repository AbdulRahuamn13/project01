# Local Providers (project01)

A hyper-local directory for the people you need nearby: shops, service workers
(plumbers, electricians, repair), and artists and craftspeople (miniatures, pottery,
paintings and more). Everyone listed is a **provider**.

**Version 1 (this branch)** is the basic app:

- Browse providers by category, search by name or area, sort by rating.
- See each provider's rating and reviews. No sign-in needed to browse.
- Sign in with your **phone number and a one-time code** (no Google account needed).
  Sign-in is only asked when you want to see/call a number, write a review, or list yourself.
- Signed-in users can write one review (1–5 stars + comment) per provider and list
  themselves as a provider.

Version 2 (provider profiles, photos, map radius search, admin and merchant panels)
lives on the `version-2` branch.

## Stack

| Part      | Tech                                                    |
|-----------|---------------------------------------------------------|
| Backend   | .NET 10, ASP.NET Core minimal APIs, EF Core, JWT         |
| Database  | PostgreSQL 16 (PostGIS image, used from version 2)       |
| Frontend  | React 19, TypeScript, Vite, React Router                 |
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

## API

See [docs/api-v1.md](docs/api-v1.md).
