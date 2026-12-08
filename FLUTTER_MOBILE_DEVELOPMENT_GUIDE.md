# AZÔÔDIÉ Mobile Development Guide: Flutter

**Purpose:** engineering specification for building native Android and iOS applications for AZÔÔDIÉ.  
**Source reviewed:** backend, database, routes, controllers, models, middleware, uploads, web UI, tests, and existing Capacitor iOS configuration.  
**Technical baseline:** Node.js/Express 5, PostgreSQL, EJS, Cloudinary, Mapbox, and Brevo.  
**Recommended target:** Flutter 3.x stable, clean architecture, and a JSON REST API added to the existing Express server.

## 1. Product Summary

AZÔÔDIÉ connects clients, construction professionals, and material suppliers in Benin.

The platform has five primary domains:

1. **Announcement and project feed**
2. **Professional discovery and contact**
3. **Material marketplace**
4. **Construction project and daily-report management**
5. **Account, supplier verification, and administration**

The Flutter app must feel native and mobile-first. It should not embed the EJS web pages as its main implementation.

## 2. Existing System Architecture

### Runtime

- Entry point: `server.js`
- Express application: `app.js`
- Database: PostgreSQL through `pg`
- Sessions: `express-session`
- Session store: in-memory in development; PostgreSQL-backed in production
- Views: EJS
- Media: Cloudinary
- Geocoding/routing: Mapbox
- Email: Brevo

### Deployment

The existing Capacitor iOS application loads `https://azoodie.onrender.com`. The Flutter app should use environment-specific API base URLs:

- Development: local machine HTTPS or HTTP using a LAN-accessible address
- Staging: staging API URL
- Production: `https://azoodie.onrender.com` unless a dedicated API hostname is introduced

Do not ship database credentials or API secrets in the Flutter source or binary.

### Repository Notes

- The root is the active Node application.
- A nested `AZOODIE/` directory also contains project copies and should not be used as a second source tree.
- `database/schema.sql` and `database/initialize.js` both initialize or upgrade database structures. Keep migrations consolidated before large Flutter/API work.
- The root already has an iOS Capacitor shell. Flutter should replace it only after the API and feature-completeness decision is approved.

## 3. Recommended Flutter Architecture

```text
lib/
  app/
    app.dart
    router.dart
    theme.dart
    localization/
  core/
    config/
    constants/
    errors/
    network/
    storage/
    permissions/
    utils/
  features/
    auth/
    feed/
    professional/
    search/
    requests/
    favorites/
    marketplace/
    supplier/
    projects/
    reports/
    notifications/
    account/
    legal/
  shared/
    widgets/
    models/
    services/
test/
integration_test/
```

Recommended state-management approach:

- `flutter_bloc` or `riverpod` for feature state
- `go_router` for deep links and role-aware navigation
- `dio` for HTTP and multipart uploads
- `flutter_secure_storage` for access/refresh tokens
- `shared_preferences` only for non-sensitive preferences
- `drift` or `hive` for optional offline cache
- `get_it` only if dependency injection is needed

Suggested packages:

- `dio`
- `flutter_bloc` or `riverpod`
- `go_router`
- `flutter_secure_storage`
- `cached_network_image`
- `image_picker`
- `video_player`
- `geolocator`
- `permission_handler`
- `mapbox_maps_flutter` or a supported Mapbox Flutter package
- `url_launcher`
- `intl`
- `flutter_form_builder` or `reactive_forms`
- `file_picker`
- `share_plus`

Package choices should be confirmed at implementation time for current Flutter compatibility.

## 4. Backend API Work Required

The existing web routes return redirects and HTML. Flutter needs JSON endpoints with explicit status codes, stable DTOs, pagination, and consistent errors.

### API conventions

```text
Base: /api/v1
Content-Type: application/json
Multipart uploads: multipart/form-data
Successful collection: { "data": [...], "meta": { "page": 1, "limit": 20, "total": 0 } }
Successful item: { "data": {...} }
Errors: { "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [] } }
```

Use `snake_case` to match the existing database and web payloads, or deliberately standardize on `camelCase` and document it. Do not mix conventions.

### Authentication

Replace session-only authentication for the mobile client with bearer tokens:

- Access token
- Refresh token
- Short access-token lifetime
- Revocable refresh-token records or rotation
- Secure storage on device
- Logout revokes/invalidates the refresh token
- Suspended accounts are rejected even if a token remains valid

Mobile-safe equivalents of the existing auth rules:

```http
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/logout
GET  /api/v1/auth/verify/:token
GET  /api/v1/auth/me
POST /api/v1/auth/refresh
POST /api/v1/auth/password/reset/request
POST /api/v1/auth/password/reset/confirm
```

Add server-side CORS rules for the web application and reject credentials from unknown origins. For Flutter, bearer tokens should not be sent to third-party Mapbox or Cloudinary endpoints unless those integrations explicitly require it.

CSRF middleware used by web HTML routes should remain for web routes. Mobile bearer-token endpoints should use authorization and origin checks instead of CSRF hidden fields.

## 5. Core Domain Entities

Map existing PostgreSQL entities into Flutter immutable data classes or generated models.

### User

- `id`
- `name`
- `email`
- `role`: `client`, `professional`, `supplier`, or `admin`
- `professional_id`
- `photo_url`
- `email_verified`
- `is_suspended`
- `created_at`

Never expose password hashes or verification tokens.

### Professional

- `id`
- `name`
- `trade_category`
- `service_radius_km`
- `base_lat`
- `base_lng`
- `address_text`
- `rating_avg`
- `review_count`
- `verified`
- `availability_status`
- `photo_urls`
- `created_at`

Availability is currently `available` or another string not centralized in the schema. Centralize and validate allowed values in the API.

### Announcement

- `id`
- `author_id`
- `author_label`
- `title`
- `category`
- `description`
- `address_text`
- `media_url`
- `media_type`
- `status`: `draft` or `published`
- `is_demo`
- `created_at`
- `updated_at`
- Like count
- Current-user liked state
- Comments

### Request

- `id`
- `client_id`
- `professional_id`
- `category`
- `description`
- `address_text`
- `lat`
- `lng`
- `budget_estimate`
- `status`
- `created_at`

### Construction Project

- `id`
- `owner_id`
- `title`
- `description`
- `address_text`
- `department`
- `commune`
- `budget_estimate`
- `start_date`
- `target_end_date`
- `status`: `planning`, `in_progress`, `paused`, `completed`, or `cancelled`
- `progress_percentage`
- `access_role`: `owner`, `site_manager`, or `viewer`

### Daily Report

- `id`
- `project_id`
- `author_id`
- `report_date`
- `work_completed`
- `workers_count`
- `materials_used`
- `difficulties`
- `notes`
- `progress_percentage`
- `media`

### Supplier

- `id`
- `user_id`
- `business_name`
- `phone`
- `description`
- `department`
- `commune`
- `address_text`
- `logo_url`
- `verified`

### Material and Supplier Offer

Material fields:

- `id`
- `name`
- `category`
- `description`
- `brand`
- `specification`
- `unit`

Offer fields:

- `id`
- `supplier_id`
- `material_id`
- `price_fcfa`
- `stock_quantity`
- `stock_status`: `available`, `limited`, `out_of_stock`, or `unknown`
- `delivery_available`
- `delivery_details`
- `offer_status`: `active`, `paused`, or `expired`

### Notifications

- `id`
- `user_id`
- `message`
- `link`
- `is_read`
- `created_at`

The Flutter app should treat notification links as typed in-app route identifiers, not raw web navigation strings.

## 6. Proposed Mobile API Surface

### Feed

```text
GET    /api/v1/feed
POST   /api/v1/feed/announcements
GET    /api/v1/feed/announcements/:id
PATCH  /api/v1/feed/announcements/:id
DELETE /api/v1/feed/announcements/:id
POST   /api/v1/feed/announcements/:id/publish
POST   /api/v1/feed/announcements/:id/like
DELETE /api/v1/feed/announcements/:id/like
POST   /api/v1/feed/announcements/:id/comments
DELETE /api/v1/feed/announcements/:id/comments/:commentId
GET    /api/v1/feed/drafts
```

### Professionals

```text
GET    /api/v1/professionals
GET    /api/v1/professionals/:id
POST   /api/v1/professionals
PATCH  /api/v1/professionals/:id
DELETE /api/v1/professionals/:id
GET    /api/v1/professionals/:id/portfolio
POST   /api/v1/professionals/:id/portfolio
DELETE /api/v1/professionals/:id/portfolio/:postId
POST   /api/v1/professionals/:id/credentials
DELETE /api/v1/professionals/:id/credentials/:credentialId
POST   /api/v1/professionals/:id/reviews
```

List queries should support:

- latitude
- longitude
- category
- max distance
- minimum rating
- availability
- sort: `distance` or `rating`
- page and limit

### Search and Maps

```text
GET /api/v1/geocode?q=...
GET /api/v1/routes?origin_lat=...&origin_lng=...&dest_lat=...&dest_lng=...
```

Keep Mapbox credentials on the server. The app should receive geocoding and route DTOs only. Cache place and route results where appropriate.

### Requests and Favorites

```text
GET    /api/v1/requests
POST   /api/v1/requests
GET    /api/v1/requests/:id
GET    /api/v1/requests/feed
GET    /api/v1/favorites
PUT    /api/v1/favorites/:professionalId
DELETE /api/v1/favorites/:professionalId
```

Creating a request must notify professionals whose service radius contains the request location.

### Marketplace

```text
GET  /api/v1/materials
GET  /api/v1/market/offers
GET  /api/v1/market/offers/:id
POST /api/v1/supplier/offers
GET  /api/v1/supplier/offers
PATCH /api/v1/supplier/offers/:id
DELETE /api/v1/supplier/offers/:id
```

Market list filters:

- search
- material category
- department
- commune
- sort: `price_asc`, `price_desc`, or `recent`
- delivery available
- stock status
- pagination

### Supplier

```text
GET  /api/v1/supplier/me
POST /api/v1/supplier
PATCH /api/v1/supplier
POST /api/v1/supplier/verification
GET  /api/v1/supplier/verification/status
POST /api/v1/supplier/logo
```

Supplier verification documents are private and must be served only to authorized suppliers and administrators. Do not expose raw Cloudinary public IDs or private document URLs to normal Flutter API consumers.

### Construction Projects

```text
GET    /api/v1/projects
POST   /api/v1/projects
GET    /api/v1/projects/:id
PATCH  /api/v1/projects/:id
DELETE /api/v1/projects/:id
GET    /api/v1/projects/:id/members
POST   /api/v1/projects/:id/invitations
PATCH  /api/v1/projects/:id/invitations/:membershipId
DELETE /api/v1/projects/:id/members/:membershipId
GET    /api/v1/projects/:id/reports
POST   /api/v1/projects/:id/reports
GET    /api/v1/projects/:id/reports/:reportId
```

Project access roles:

- `owner`: full project control
- `site_manager`: may create reports
- `viewer`: read-only
- pending invitations: no project access until accepted

### Reports and Uploads

One report request may include:

- report date
- progress percentage
- work completed
- workers count
- materials used
- difficulties
- notes
- up to 10 JPEG/PNG/WebP photos
- up to 3 MP4/WebM/MOV videos
- maximum 25 MB per file

The app should compress images where needed, show upload progress, and support retry. It should not claim success until the server transaction and Cloudinary records are complete.

### Profile, Account, and Notifications

```text
GET    /api/v1/account/me
PATCH  /api/v1/account
POST   /api/v1/account/photo
POST   /api/v1/account/deletion-request
GET    /api/v1/account/deletion-request
DELETE /api/v1/account/deletion-request
GET    /api/v1/notifications
POST   /api/v1/notifications/read-all
GET    /api/v1/notifications/unread-count
```

Deletion requests must remain reviewable and must not silently delete data. Add explicit `cancelled`, `pending`, `in_review`, `completed`, and `declined` states.

### Administration

Keep administrative features out of the consumer app unless a formal restricted admin app is planned.

Recommended server endpoints:

```text
GET/PATCH /api/v1/admin/accounts
GET/PATCH /api/v1/admin/account-deletion-requests
GET/PATCH /api/v1/admin/marketplace/offers
GET/PATCH /api/v1/admin/supplier-verifications
GET       /api/v1/admin/supplier-verifications/:id/documents/:documentId
GET       /api/v1/admin/coverage
```

## 7. Role-Based Mobile Navigation

### Shared anonymous tab

- Feed
- Marketplace
- Professional search
- Login/register

### Client

- Feed and drafts
- Publish/publish draft/delete announcements
- Search and favorite professionals
- Submit and track requests
- Construction projects
- Account and deletion request
- Notifications

### Professional

- Everything available to clients
- Professional profile and availability
- Portfolio
- Credentials
- Lead notifications
- Reviews
- Like and comment on announcements
- Construction project membership

### Supplier

- Supplier profile and logo
- Verification submission
- Verification status
- Material offers
- Stock and delivery settings
- Marketplace dashboard

### Admin

The web admin interface can remain separate until a dedicated, hardened Flutter admin client is approved. Do not grant an admin role to the regular account UI by accidental navigation or client-side checks.

## 8. Recommended Screens

### Global

- Splash
- Onboarding
- Role selection during registration
- Login
- Register
- Email verification notice
- Forgot password
- Email verification success/error
- Suspended account error
- Deep-link not found
- Offline/error/empty states

### Feed

- Publication cards
- Media viewer
- Likes
- Comment sheet
- Create/edit announcement
- Draft manager
- Filters and category selection

### Professionals

- Professional search
- Map/list toggle
- Filter sheet
- Professional profile
- Portfolio gallery
- Credentials
- Reviews
- Contact/request form
- Favorites

### Marketplace

- Market offer list
- Search
- Department/commune filters
- Price and recent sorting
- Offer detail
- Supplier detail
- Supplier dashboard
- Offer editor
- Verification upload flow

### Construction

- Project list
- Project detail
- Progress indicator
- Member list and invitations
- Accept/decline/revoke member flow
- Daily report list
- Report creation
- Media preview and upload progress

### Account

- Profile
- Change photo/logo
- Notifications
- Account deletion
- Privacy
- Support
- Logout

## 9. UI and Design System

Use the web application's existing design tokens:

- Teal: `#0F6E6E`
- Teal light: `#E6F4F4`
- Orange: `#E8853B`
- Dark: `#1F2937`
- Gray: `#9CA3AF`
- Gray light: `#E5E7EB`
- Gray background: `#F3F4F6`
- Error red: `#C0392B`
- Standard radius: 14 px
- Headings: Poppins
- Body: Inter

Flutter implementation notes:

- Use Material 3 and a custom `ThemeData`
- Use Roboto as fallback if Poppins/Inter assets are not licensed or bundled
- Add Poppins and Inter as bundled fonts only after satisfying licensing requirements
- Use 16 px minimum horizontal page padding
- Use safe-area-aware bottom navigation
- Use skeleton loaders rather than blocking spinners
- Use bottom sheets for filters and comments
- Use SliverAppBar for long feeds and profiles
- Preserve French copy and currency formatting
- Use `0` and decimal formatting appropriate to locale `fr_BJ`
- Format FCFA as `X FCFA`, with grouping if applicable

## 10. Validation Rules

Preserve these existing limits:

### Authentication

- Name required
- Valid email
- Password and account role valid
- Role only: `client`, `professional`, or `supplier`
- Email verification required before login
- Suspended accounts cannot log in

### Professional

- Name required
- Trade category required
- Service radius numeric and non-negative
- Latitude between -90 and 90
- Longitude between -180 and 180

### Request

- Category required
- Description required
- Address required
- Valid professional ID
- Latitude/longitude valid
- Budget optional and non-negative

### Announcement

- Title required, maximum 180 characters
- Category required, maximum 80 characters
- Description required, maximum 5,000 characters
- Address maximum 255 characters
- Draft or publish status only
- Professional accounts cannot remain as drafts
- Comment required, 1 to 1,000 characters
- Media maximum 40 MB

### Construction Project

- Title required, maximum 180 characters
- Address required, maximum 255 characters
- Description maximum 5,000 characters
- Department must be one of Benin's 12 departments
- Commune maximum 100 characters
- Budget maximum `999999999999.99`
- End date cannot precede start date
- Progress 0 to 100

### Daily Report

- Valid project and user access
- Valid date
- Progress 0 to 100
- Work completed required, maximum 10,000 characters
- Workers count optional, non-negative integer
- Materials/difficulties/notes maximum 5,000 characters each

### Supplier Offer

- Existing material ID required
- Price FCFA greater than zero
- Stock quantity optional and non-negative
- Valid stock status
- Delivery details maximum 1,000 characters

## 11. Geolocation and Maps

The app should request location only after explaining why it is needed.

Required behavior:

- Use a default Cotonou area only if permission is denied
- Show a clear permission-denied state
- Never silently use a stale or fake location
- Use the returned coordinates for requests and professional search
- Use map markers for professionals and offer/supplier locations
- Cache geocoding and routing results through the server
- Handle network, API quota, and "no route" failures explicitly
- Use deep links for external navigation when in-app map navigation is unavailable

Android configuration:

- Runtime location permission
- Foreground and background permission only if background features are added
- Google Play location declaration compliance
- Mapbox token without privileged server permissions

iOS configuration:

- `NSLocationWhenInUseUsageDescription`
- `NSLocationAlwaysAndWhenInUseUsageDescription` only if justified
- Background location not required for this app's current features

## 12. Upload Strategy

Cloudinary credentials must remain server-side.

The Flutter app should:

- Resize and compress photos
- Validate file type and size before upload
- Upload with multipart progress callbacks
- Preserve original quality for IDs or reports only when required
- Preview selected media before submission
- Show per-file failure
- Provide retry and cancellation
- Support draft report recovery after an interrupted network call
- Remove temporary local files when no longer needed

Server behavior should:

- Validate MIME and extension independently
- Authorize access before uploading
- Clean partially uploaded Cloudinary assets on failure
- Store public media IDs and URLs
- Prevent private supplier documents from being returned publicly

## 13. Offline and Synchronization

Recommended MVP cache:

- Last feed page
- Marketplace offers
- Favorite professional list
- Account role/profile
- Projects list
- Selected project detail
- Daily reports already downloaded

Do not cache:

- Refresh/access tokens in plain preferences
- Supplier verification documents
- Admin data
- Sensitive account responses

Offline actions:

- Show clear offline banners
- Queue announcement drafts locally
- Queue draft project-report metadata locally
- Do not queue media until network recovery unless the device has enough storage
- On reconnect, upload and reconcile with server IDs

Use local database primary keys and server IDs separately until synchronization succeeds.

## 14. Notifications

The existing backend stores in-app notifications but has no push provider in the current code.

For MVP:

- Poll unread count when the app returns foreground
- Refresh on app resume and after relevant actions
- Use a notification list and unread badge

For production:

- Add Firebase Cloud Messaging for Android
- Add Apple Push Notification service for iOS
- Store per-device tokens and platform
- Add notification preferences
- Send notifications for new nearby requests, account status changes, supplier verification outcomes, project invitations, and reports
- Deep-link based on typed notification action data

Do not expose user or professional IDs in push payloads beyond what is needed for routing.

## 15. Security Requirements

- Use TLS everywhere
- Keep secrets in server environment variables
- Store tokens in secure storage
- Redact authorization headers and tokens from logs
- Add request IDs for tracing
- Validate every parameter server-side
- Use parameterized PostgreSQL queries
- Rate-limit auth, verification, account deletion, and upload endpoints
- Lock down Cloudinary folders and destroy assets with server-side credentials
- Verify email and role server-side
- Recheck suspended status on every authenticated request
- Recheck project, supplier, and professional ownership at write time
- Do not rely on Flutter role checks as security controls
- Use signed or authenticated private supplier document URLs
- Sanitize HTML and text output
- Avoid logging uploaded documents or request bodies containing personal data

## 16. Error Handling

Flutter should map API errors to:

- `unauthorized`
- `forbidden`
- `not_found`
- `validation_error`
- `conflict`
- `rate_limited`
- `upload_error`
- `network_error`
- `server_error`

Use:

- Retry for safe network failures
- Inline field errors for validation
- Snackbars or banners for recoverable actions
- Full-screen retry for fatal list/detail failures
- Re-authentication flow for expired refresh tokens

The app must never return success after an upload or transaction fails.

## 17. Localization

The app and API should use French as the primary language.

Implementation:

- Use Flutter ARB files
- Add Beninese French copy under `fr`
- Keep technical English keys only in code
- Format dates and times by the active locale
- Store timestamps in ISO-8601 UTC
- Convert timestamps for display in Benin local time
- Keep API values as stable English enums
- Keep user-facing enum labels in localization files

Benin administrative data should be bundled or served through the API:

- 12 departments
- Commune names
- Trade category groups
- Material category catalog

## 18. Testing Strategy

### Backend

Use the existing Jest suite and add API tests:

- Auth and role authorization
- Email verification
- Suspended account enforcement
- Feed lifecycle
- Professional search and distance filtering
- Review rules
- Request notifications
- Marketplace filters and offer moderation
- Construction access and invitations
- Daily-report validation and media cleanup
- Supplier verification
- Account deletion workflows

### Flutter

- Unit tests for repositories and data mappers
- Bloc/riverpod state tests
- Widget tests for role-aware navigation
- Golden tests for major cards and forms
- Integration tests for auth, feed, search, marketplace, and project reports
- Upload retry and cancellation tests
- Offline cache tests
- Deep-link tests

### Device QA

Test:

- Android 10+
- iOS supported versions
- Small phones
- Tablets
- Low-memory devices
- Slow/unstable network
- Camera, photo library, video, and file permissions
- Background upload/resume behavior
- Dark mode
- Text scaling
- French RTL safety, though French is LTR

## 19. Analytics and Diagnostics

Do not collect data without a privacy/legal decision.

If enabled:

- Use one privacy-respecting provider for crash and non-sensitive event reporting
- Log feature usage, not personal content
- Add consent or opt-out if required
- Redact names, emails, addresses, report text, and media URLs
- Add a session or installation ID only if non-identifying

Useful anonymous events:

- search initiated
- professional viewed
- request created
- announcement published
- offer published
- project created
- report created
- upload succeeded/failed

## 20. Release and Store Requirements

### Android

- Package ID: reuse `com.azoodie.app` if it is available
- App signing
- Play Console privacy declarations
- Location, camera, photo, notification, and storage disclosures
- Modern target API
- Deep-link intent filters
- Store screenshots and French descriptions
- Account deletion instructions

### iOS

- Bundle ID: reuse `com.azoodie.app`
- Apple Developer signing
- Xcode capabilities
- Location and notification usage descriptions
- Photo and camera usage descriptions
- Privacy manifest and App Store privacy questionnaire
- Deep-link and universal-link setup
- Account deletion method visible in-app
- Store screenshots and French metadata

The privacy and support URLs already exist as web drafts. Complete and validate those flows before store submission.

## 21. Suggested Delivery Phases

### Phase 1: API Foundation

- Stabilize migrations
- Add JSON API error and DTO conventions
- Implement bearer authentication
- Implement auth verification and logout
- Implement `/me` and account status enforcement
- Add API integration tests
- Migrate existing web session logic without breaking web users

### Phase 2: Flutter Shell

- Create project
- Add flavors/development configuration
- Add theme and localization
- Add secure token storage
- Add router and role-aware navigation
- Implement splash/login/register/profile

### Phase 3: Discovery and Feed

- Implement feed
- Implement professional search
- Implement professional profile
- Implement favorites and requests
- Implement geocoding and maps

### Phase 4: Marketplace

- Implement materials and offers
- Implement supplier profile
- Implement verification workflow
- Implement supplier dashboard

### Phase 5: Construction

- Implement project CRUD
- Implement invitations and roles
- Implement daily reports
- Implement multipart media uploads

### Phase 6: Reliability

- Add notifications
- Add caching and offline states
- Add retry and upload recovery
- Complete test suite
- Complete store configuration and QA

### Phase 7: Release

- Staging environment
- Security review
- Production store builds
- Data/privacy/legal review
- Monitoring
- Rollout and feedback

## 22. MVP Scope

Build MVP as:

- Authentication and email verification
- Client/professional/supplier roles
- Public feed
- Announcement create/publish/draft
- Professional discovery and profile
- Favorites
- Contact/request
- Marketplace browsing
- Supplier offer management
- Construction projects
- Daily reports with media
- Notifications
- Account deletion request

Defer or isolate:

- Full admin Flutter app
- Real-time chat
- Payment processing
- Auction or bidding
- Complex offline report editor
- Background push routing
- Advanced analytics

## 23. Definition of Done

A Flutter mobile release is ready only when:

- It uses a versioned JSON API
- It does not depend on HTML/EJS screens
- It supports Android and iOS
- It enforces all role and ownership rules server-side
- It passes API and Flutter tests
- It handles network and upload failures without false success
- It securely stores credentials
- It supports account deletion
- It includes privacy and support information
- It has production environment configuration without secrets
- It passes store privacy and permission reviews
- It allows users to verify, suspend, and reactivate accounts through existing server workflows
- It maintains existing web behavior while the Flutter app and API are rolled out
