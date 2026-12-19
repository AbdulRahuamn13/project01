# API contract — version 1

Base URL: `/api` (backend listens on `http://localhost:5080` in development).
All bodies are JSON (camelCase). Errors use ASP.NET Core ProblemDetails:
`{ "title": "...", "status": 400, "detail": "...", "errors": { "field": ["msg"] } }`.

Authenticated endpoints need `Authorization: Bearer <token>`.

## Auth (phone number + OTP)

### `POST /api/auth/otp/request`
Body: `{ "phone": "9876543210" }` — 10-digit Indian numbers get `+91` added; E.164 (`+919876543210`) also accepted.

200: `{ "phone": "+919876543210", "expiresInSeconds": 300, "devCode": "123456" }`
`devCode` is only present when the server runs with the mock SMS sender (development).
429 when more than 5 codes were requested for the number in the last hour.

### `POST /api/auth/otp/verify`
Body: `{ "phone": "9876543210", "code": "123456" }`

200: `{ "token": "<jwt>", "user": User }`
400 when the code is wrong or expired (max 5 attempts per code).

### `GET /api/me` (auth) → `User`
### `PUT /api/me` (auth) body `{ "name": "Ravi" }` → `User`

`User = { "id": "guid", "phone": "+919876543210", "name": "Ravi" | null, "providerId": "guid" | null }`

## Categories

### `GET /api/categories`
200: `Category[]`, sorted by `name`.

`Category = { "id": 1, "slug": "plumbing", "name": "Plumbing", "kind": "service" | "shop" | "craft", "providerCount": 4 }`

## Providers

### `GET /api/providers?categoryId=1&q=ravi&sort=rating&page=1&pageSize=20`
All query parameters optional. `q` matches name, area or description (case-insensitive).
`sort`: `rating` (default, highest average first, then review count), `newest`, `name`.

200: `{ "items": ProviderSummary[], "total": 42, "page": 1, "pageSize": 20 }`

`ProviderSummary = { "id": "guid", "name": "Ravi Plumbing Works", "categoryId": 1, "categoryName": "Plumbing", "area": "Nooranad", "maskedPhone": "+91 98xxxxxx10", "averageRating": 4.5, "reviewCount": 12 }`

`averageRating` is `0` when there are no reviews.

### `GET /api/providers/{id}`
200: `ProviderDetail = ProviderSummary + { "description": "...", "createdAt": "ISO-8601" }`
404 when not found.

### `GET /api/providers/{id}/phone` (auth)
200: `{ "phone": "+919876543210" }` — the full number is shown only to signed-in users.

### `POST /api/providers` (auth)
Body: `{ "name": "...", "categoryId": 1, "phone": "9876543210", "area": "Nooranad", "description": "..." }`
201: `ProviderDetail`. 409 when the user already has a provider listing. 400 on validation errors
(name 2–100 chars, area 2–100 chars, description up to 1000 chars, valid category and phone).

## Reviews

### `GET /api/providers/{id}/reviews?page=1&pageSize=20`
200: `{ "items": Review[], "total": 3, "page": 1, "pageSize": 20 }`, newest first.

`Review = { "id": "guid", "rating": 5, "comment": "Quick and tidy", "authorName": "Ravi" | "User 3210", "createdAt": "ISO-8601", "isMine": false }`

`authorName` falls back to `User` + last 4 digits of the phone when the author has no name.
`isMine` is true only for the signed-in author.

### `POST /api/providers/{id}/reviews` (auth)
Body: `{ "rating": 1-5, "comment": "up to 1000 chars, optional" }`
201: `Review`. 409 if the user already reviewed this provider. 400 if the user reviews their own listing.

### `DELETE /api/reviews/{id}` (auth, author only) → 204
