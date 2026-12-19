# API contract — version 2

Everything in [api-v1.md](api-v1.md) still applies unless changed here. Changed or new
shapes are given in full. Base URL `/api`, JSON camelCase, errors are ProblemDetails
(`errors` holds camelCase field names → messages for 400 validation errors).

Roles: every signed-in person is a **user**. A user who owns a provider listing can open the
**merchant panel**. A user with role `admin` (super admin) can open the **admin panel**.
Admins are the phone numbers listed in the server setting `Admin:Phones`.

Provider **type**: `shop` (has a shop; exact map pin and address are public) or `skill`
(shares a skill without a shop; only an approximate location, rounded to about 1 km, is public,
and `address` is always `null` in public responses). Distance, radius and distance sorting for
skill providers use that rounded spot too, so searching can't reveal where they live.

## Users

`User = { "id", "phone", "name": string|null, "profileImageUrl": string|null, "role": "user"|"admin", "onboarded": bool, "providerId": guid|null }`

- `onboarded` is false until the person answers the first-login question
  ("I'm here to find providers" vs "I'm a provider").
- `PUT /api/me` body `{ "name"?: string|null, "profileImageUrl"?: string|null }` → `User`
- `POST /api/me/onboarding` body `{ "as": "user" }` → `User` with `onboarded: true`.
  Choosing "provider" is done by creating a listing with `POST /api/providers`, which also sets
  `onboarded: true`.

## Uploads

`POST /api/uploads` (auth, `multipart/form-data`, field `file`) → `201 { "url": "/uploads/2026/12/<guid>.jpg" }`
JPEG, PNG or WebP only, up to 5 MB. Returned URLs are relative to the API origin
(the Vite dev server proxies `/uploads` too). Every image URL sent in other request bodies
must be one returned by this endpoint (must start with `/uploads/`), otherwise 400.

## Categories

`Category` unchanged: `{ id, slug, name, kind: "service"|"shop"|"craft", providerCount }`.

## Providers

```
Location        = { "lat": 9.18, "lng": 76.63, "approximate": bool }
ProviderImage   = { "id": guid, "url": string, "caption": string|null }
ProviderSummary = {
  "id", "name", "categoryId", "categoryName", "categoryKind",
  "type": "shop"|"skill", "area", "maskedPhone",
  "averageRating", "reviewCount",
  "isVerified": bool, "profileImageUrl": string|null,
  "location": Location,
  "distanceKm": number|null        // only when lat/lng were sent, rounded to 0.1
}
ProviderDetail = ProviderSummary + {
  "description", "createdAt",
  "address": string|null,           // shops only
  "images": ProviderImage[],        // shop photos or portfolio works, oldest first
  "ratingBreakdown": { "1": n, "2": n, "3": n, "4": n, "5": n },
  "isMine": bool                    // the signed-in user owns it
}
```

### `GET /api/providers`
Query (all optional):

| name | meaning |
|---|---|
| `categoryId` | one category |
| `kind` | `service`, `shop` or `craft` (category kind) |
| `type` | `shop` or `skill` |
| `q` | text in name, area or description |
| `lat`, `lng` | the searcher's position; adds `distanceKm` |
| `radiusKm` | only providers within this distance (needs `lat`/`lng`, 0.5–100) |
| `minRating`, `maxRating` | average rating bounds, 0–5 |
| `verifiedOnly` | `true` for verified providers only |
| `sort` | `relevance` (default: verified providers get a +0.5 boost on rating, then review count), `distance` (default when `lat`/`lng` are sent), `rating_desc`, `rating_asc`, `newest`, `name` |
| `page`, `pageSize` | as in v1 (max 50) |

400 when `radiusKm` or `sort=distance` is used without `lat`/`lng`.
Response `{ items: ProviderSummary[], total, page, pageSize }`.
v1's `sort=rating` is still accepted and means `rating_desc`.

### `GET /api/providers/{id}` → `ProviderDetail`

### `GET /api/providers/{id}/phone` (auth) → `{ "phone" }` (unchanged)

### `POST /api/providers` (auth) → 201 `ProviderDetail`
```
{ "name", "categoryId", "type": "shop"|"skill", "phone", "area",
  "address"?: string (shops, up to 200 chars), "description"?: string,
  "lat": number, "lng": number,          // required: location is a must
  "profileImageUrl"?: string }
```
409 if the user already has a listing. Sets the user's `onboarded` to true.

### `PUT /api/providers/{id}` (owner or admin) — same body → `ProviderDetail`

### `POST /api/providers/{id}/images` (owner or admin) `{ "url", "caption"? }` → 201 `ProviderImage` (max 12 images)
### `DELETE /api/providers/{id}/images/{imageId}` (owner or admin) → 204

### Verification ("authorized" tag)
Providers added by an admin can be verified straight away. Others ask for it:

`VerificationRequest = { "id", "providerId", "providerName", "status": "pending"|"approved"|"rejected", "message", "evidenceUrls": string[], "adminNote": string|null, "createdAt", "decidedAt": string|null }`

- `POST /api/providers/{id}/verification-requests` (owner) `{ "message": string (up to 1000), "evidenceUrls": string[] (1–5 uploads) }` → 201. 409 if one is already pending or the provider is already verified.
- `GET /api/providers/{id}/verification-requests` (owner or admin) → `VerificationRequest[]`, newest first.

## Reviews

```
Review = {
  "id", "rating", "comment", "authorName", "authorImageUrl": string|null,
  "createdAt", "updatedAt": string|null, "isMine",
  "imageUrls": string[],
  "ownerReply": { "text", "createdAt" } | null
}
```

- `GET /api/providers/{id}/reviews?sort=newest|highest|lowest&withImages=true&page&pageSize` — hidden reviews are left out.
- `POST /api/providers/{id}/reviews` (auth) `{ "rating", "comment"?, "imageUrls"?: string[] (max 4) }` → 201 `Review`. 409 duplicate, 400 own listing (as v1).
- `PUT /api/reviews/{id}` (author) same body → `Review`
- `DELETE /api/reviews/{id}` (author) → 204
- `POST /api/reviews/{id}/reply` (provider owner) `{ "text": 1–1000 chars }` → `Review` (replaces any earlier reply)
- `DELETE /api/reviews/{id}/reply` (provider owner) → 204
- `POST /api/reviews/{id}/report` (auth, not the author) `{ "reason": 3–500 chars }` → 204. 409 if this user already reported it.

## Merchant panel

`GET /api/me/provider` (auth) → `ProviderDetail` of the signed-in user's listing, with exact
location and address even for skills. 404 if none.

`GET /api/me/provider/stats` (auth) →
`{ "averageRating", "reviewCount", "ratingBreakdown", "reviewsLast30Days", "unrepliedReviews", "isVerified", "pendingVerification": bool }`

## Admin panel (role `admin`, otherwise 403)

- `GET /api/admin/stats` → `{ "users", "providers", "verifiedProviders", "reviews", "pendingVerifications", "openReports" }`
- `GET /api/admin/users?q&page&pageSize` → paged `AdminUser = { id, phone, name, role, providerId, createdAt }`
- `PUT /api/admin/users/{id}/role` `{ "role": "user"|"admin" }` → `AdminUser` (an admin can't remove their own admin role: 400)
- `GET /api/admin/providers?q&verified=true|false&page&pageSize` → paged `AdminProvider = ProviderSummary + { ownerPhone: string|null, address, exactLocation: Location, createdAt }`
- `POST /api/admin/providers` — body as `POST /api/providers` plus `"isVerified": bool (default true)`, `"ownerPhone"?: string` (links the listing to that user, creating the user if needed; 409 if they already own one) → 201 `ProviderDetail`
- `PUT /api/admin/providers/{id}/verified` `{ "isVerified": bool }` → 204
- `DELETE /api/admin/providers/{id}` → 204
- `GET /api/admin/verification-requests?status=pending|approved|rejected` → `VerificationRequest[]` (oldest first for pending)
- `POST /api/admin/verification-requests/{id}/decision` `{ "approve": bool, "note"?: string }` → `VerificationRequest`. Approving sets the provider verified.
- `GET /api/admin/reports?status=open|resolved` → `Report[]`
  `Report = { id, reviewId, providerId, providerName, reviewRating, reviewComment, reviewImageUrls, reviewHidden, reporterPhone, reason, status: "open"|"resolved", resolution: "hidden"|"dismissed"|null, createdAt }`
- `POST /api/admin/reports/{id}/resolve` `{ "action": "hide_review"|"dismiss" }` → `Report`. Hiding resolves every open report on that review.
- `PUT /api/admin/reviews/{id}/hidden` `{ "hidden": bool }` → 204 (hidden reviews don't count in ratings)
- `POST /api/admin/categories` `{ "name", "slug", "kind" }` → 201 `Category`; `PUT /api/admin/categories/{id}` same → `Category`
