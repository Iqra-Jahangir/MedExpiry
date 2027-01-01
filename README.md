# MedExpiry

Household medicine tracker: expiry dates, stock levels, storage, refill reminders and one shared inventory per family.
**Stack:** React (Vite) · NestJS · PostgreSQL (TypeORM) · JWT auth · GitHub Actions CI

# 1. Database (Docker, or any local PostgreSQL 14+ with the same credentials)
docker compose up -d

# 2. Backend
cd backend
cp .env.example .env          
npm install
npm run migration:run           # creates all tables (DB_SYNC=false for this step is also fine)
npm run seed                    # demo household, 2 accounts, 10 medicines, history, notifications
npm run start:dev               # http://localhost:3000/api

# 3. Frontend (new terminal)
cd frontend
npm install
npm run dev                     # http://localhost:5173  (proxies /api to the backend)


Demo logins (from the seed): **admindemo@medexpiry.com / Admin@123** and **memberdemo@medexpiry.com / Member@123** (invite code `DEMO42`).

Tests: `cd backend && npm test` (95 backend tests: end-to-end API tests against real PostgreSQL, scan-service, reminder-email, dose-schedule/adherence and safety-check tests with a mocked drug API; needs a `medexpiry_test` database) ·
`cd frontend && npm test` (4 tests) · Postman: import `postman/MedExpiry.postman_collection.json` and run it (20 requests, 40 assertions).

## Who owns what (each member = one vertical slice: database → API → screens)

| | Member 1 - Auth & Household | Member 2 - Inventory & Audit | Member 3 - Alerts & Insights |
|---|---|---|---|
| **Backend** | `auth/`, `users/`, `households/`, `common/guards`, `common/decorators` | `medicines/` (incl. safety checks), `courses/`, `categories/`, `audit/` | `alerts/` (alerts, notifications, reminders, analytics, daily job) |
| **Frontend** | `pages/auth`, `pages/household`, `context/AuthContext`, `routes/guards` | `pages/inventory` (incl. Dose courses), `pages/admin/AuditLogPage` | `pages/alerts` (Dashboard, Alerts, Insights) |
| **Entities** | User, Household | Medicine, DoseCourse, Category, AuditLog | Notification, ReminderSetting |
| **Screens** | Login/Register, Household & members, Profile | Medicines, Add/Edit form, Details + history, Dose courses, Activity log (admin) | Dashboard, Alerts (5 tabs), Insights & reminders |
| **Endpoints** | 11 | 21 | 11 |
| **Shared** | `components/ui.jsx`, `components/Layout.jsx`, `styles/app.css`, `api/`, `hooks/` - built together in week 1 | | |

## What each module actually does

**Family members** (`people/`, `pages/family`)
- Profiles for children and relatives without accounts: name, birth year (age is derived from it) and allergies.
- `GET/POST /api/people`, `GET/PATCH/DELETE /api/people/:id`. Admins and members can view, add, edit and delete. Every query is scoped to the household.
- A medicine's *Who is it for?* can point to a person, and dose safety checks use that person's allergies. Dose courses are still for account holders only.

**Deploy with Docker**

```bash
cp .env.docker.example .env.docker   # then fill in the passwords
docker compose -f docker-compose.prod.yml --env-file .env.docker up -d --build
```

The app is served on port 8080 (change with `WEB_PORT`). Migrations run when the backend starts. Use HTTPS in front of it for a public site.
After deployed, the app runs on the link provided along with the repo.

**Member 1 - Auth & Household**
- Register as a new household admin *or* join with a 6-character invite code (unambiguous alphabet); login; bcrypt hashing; JWT; same error for unknown email and wrong password.
- Global `JwtAuthGuard` + `RolesGuard` (everything is protected unless marked `@Public()`; `@Roles(Role.ADMIN)` restricts by role). The user is reloaded from the DB on every request, so a removed member loses access immediately.
- Household: rename, regenerate invite code, list members, promote/demote (can't remove the last admin), remove member (can't remove yourself).
- Profile: change name, change password (verifies the current one), large-text mode for older users.

**Member 2 - Inventory & Audit trail**
- Medicine CRUD with search, category/status/storage filters and sorting; categories (admin-managed, 7 defaults per household).
- **Use a dose / Refill** - the multi-entity workflow: ONE transaction locks the row, changes stock, writes the audit entry and raises a low-stock notification for the whole household when stock crosses the threshold. Expired medicine cannot be used without an explicit override. Stock can never go below 0 (API check + DB `CHECK` constraint).
- **Audit trail:** `audit_logs` records who / what / which record / when, with a field-level diff for edits. Written inside the same transaction, so a rejected request leaves no entry. Secrets are stripped by a sanitiser. Admin-only screen with filters + pagination; per-medicine History tab for everyone.
- CSV export (spreadsheet-formula-injection safe).
- **Dose schedules & adherence:** a course (medicine, person, dose, times per day, start/end) generates the scheduled doses; the **Taken** button records each dose through the same use-a-dose workflow, and the courses screen shows adherence %, current/longest streaks, missed doses, and a note when a course ends with tablets left over.
- **Safety checks before a dose:** each medicine can record its `activeIngredient` (the photo scan can suggest it). Before a dose is recorded, the app warns about an allergy match for the chosen person, the same ingredient taken from another medicine in the last 24 hours, and known interactions from the public **openFDA drug labels** API. Warnings open a dialog - cancel, or confirm anyway (the confirmation is written to the audit log). If the interaction check cannot run, that is shown as a warning instead of being silently skipped. A visible note says this is not medical advice and names the data source.

**Member 3 - Alerts, Dashboard & Insights**
- Dashboard: counts, "needs attention" list, recent activity. Alerts: expiring / expired / low stock, **shopping list** (copy or print), notifications (read/unread).
- Reminders: admin sets the warning window (days) and low-stock alerts on/off. A `@Cron` job runs daily at 07:00 and creates notifications for every household member; a de-duplication key means running it twice never creates duplicates. "Check now" button runs it on demand.
- Insights: by category, expiry timeline (next 6 months), doses per day (last 14 days, from the audit log) and a waste check.

## Beyond the brief (added so the project is not "too simple")
Invite codes & role management · expired-medicine safety check · dose courses with adherence streaks · allergy/duplicate-ingredient/interaction warnings (openFDA) · row locking so two people can't over-use the last tablets · notification de-duplication · shopping list · CSV export · large-text mode · responsive layout with phone bottom-nav · server-side activity log with diffs · global consistent error format.

### Daily email reminders

Every morning at 07:00 (after the daily check) each member gets **one** email with their new alerts: expired, expiring soon, running low. Each alert is emailed at most once, a failed send is retried on the next run, and nothing is sent on days with nothing new. Everyone can switch it off under **My profile**, where **Send me a test email** also checks the setup.

- Setup: add `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` and `APP_URL` to `backend/.env` (see `.env.example`; for Gmail create an *App password*). Then run `npm run migration:run` (adds `users.emailReminders` and `notifications.emailedAt`).
- Without `SMTP_HOST` the app works as before; the test button prints the email in the server log instead.
- Medicine names are HTML-escaped in the email, and the reserved `.test` demo addresses are never emailed.

### Snap to add (photo scan)

On **Add medicine**, take or upload a photo of the box and the form is pre-filled with the name, expiry date, quantity and unit. The person always reviews and saves; nothing is stored automatically.

- Backend: `POST /api/medicines/scan` (login required) sends the photo to Google Gemini and **validates** the answer (real dates only, known units, sane quantities) before returning it. Limited to 20 scans per user per hour.

## Look and feel

A calm, clinical-but-friendly interface for a healthcare tool: a soft mint canvas, deep-teal accents, pastel status cards, and rounded cards and pills. Colour is never the only signal (every status also has a text label and icon), text meets WCAG AA contrast, the focus ring is always visible, and the **large-text** mode and the phone layout (bottom navigation, 2x2 stat cards) are kept. The dashboard charts (cabinet-health donut, doses-per-day bars, mini bar glyphs on the stat cards) are drawn from real data with plain SVG and CSS, so there is no chart library to install. After `npm run seed`, the demo household includes two family members (Zainab, 6, allergic to penicillin; Dada Jan, 74) linked to medicines, so the Family page and the allergy checks have something to show.

## Requirements checklist
| Requirement | Where |
|---|---|
| 5+ screens, responsive, search/filter, loading & error states | 11 screens; `Spinner`/`SkeletonList`/`Alert`/`EmptyState` in `components/ui.jsx` |
| Custom hook + Context | `hooks/useFetch`, `hooks/useDebounce`; `AuthContext`, `ToastContext` |
| 8+ endpoints, 3 business modules | 43 endpoints; households / inventory (incl. courses) / alerts modules |
| 4+ related entities, constraints | 8 entities; unique email & invite code, `CHECK quantity >= 0`, FKs with cascade / set-null |
| Two roles enforced by guards | `RolesGuard` + `@Roles()`; UI hides admin screens but the API is the real enforcement |
| Multi-entity workflow | `MedicinesService.useDose()` |
| Audit trail + protected admin screen | `audit/`, `pages/admin/AuditLogPage.jsx` |
| Validation, errors, no secrets | `class-validator` DTOs + `ValidationPipe(whitelist, forbidNonWhitelisted)`; `AllExceptionsFilter`; `.env` git-ignored |
| Migrations + seed | `backend/src/database/migrations`, `npm run seed` |
| Postman tests | `postman/` (20 requests incl. 401, 403, 400, workflow, safety check, course + Taken) |
| CI | `.github/workflows/ci.yml` (typecheck, build, backend tests on a Postgres service; frontend test + build) |

