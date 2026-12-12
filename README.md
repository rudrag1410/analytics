# HabitLoop

HabitLoop is a small habit tracker. Users create habits, check in daily, build streaks, and can
upgrade to Pro. It exists to show a complete, production-style **product analytics implementation**:

- **One typed `track()` API**, shared by the browser and the server, checked at compile time and at
  runtime.
- **Two destinations:** Google Analytics 4 and a first-party copy of every event in Postgres.
- **Business events are tracked on the server**, after the database write, through a queue, with
  retries and a dead-letter queue.
- **Duplicates are prevented at every hop**, from the button click to the database row.
- **Nothing is tracked before consent**, and no personal data reaches GA4.
- **A tracking plan enforced by CI**, plus tests that prove each event fires once with the right
  data.

## How the data flows

```mermaid
flowchart LR
  subgraph Browser
    UI[UI] -->|"track()"| BT[Tracker]
    BT -->|after consent| GA4C[gtag.js]
    BT -->|batched| ING
  end
  subgraph API
    BIZ[Business action<br/>signup, check-in, upgrade…] -->|"track()"| ST[Tracker]
    ING["/v1/analytics/events"]
  end
  subgraph Queues["Redis · BullMQ"]
    QG[(analytics-ga4)]
    QD[(analytics-db)]
  end
  subgraph Jobs["Background jobs (in the API process)"]
    WG[GA4 forwarder]
    WD[DB forwarder]
  end
  GA4C --> GA4[(GA4)]
  ST --> QG
  ST --> QD
  ING --> QD
  QG --> WG -->|Measurement Protocol| GA4
  QD --> WD --> PG[(Postgres<br/>analytics_events)]
```

1. **UI events** (page views, clicks, onboarding steps) are validated in the browser and sent to GA4
   by gtag, but only after the user accepts analytics. A batched copy goes to our API, which
   re-validates it and queues it for the database.
2. **Business events** (signup, onboarding completed, habit created, check-in, activation, plan
   upgrade) are tracked by the API right after the database transaction. Each is queued once per
   destination, with the event id as the job id.
3. **Background jobs** in the API process deliver each queue on its own: GA4 through the Measurement Protocol, and Postgres
   with `INSERT … ON CONFLICT (event_id) DO NOTHING`. Failures retry with backoff, then go to a
   dead-letter queue that can be replayed.

The full walkthrough is in **[docs/ANALYTICS.md](docs/ANALYTICS.md)**. It has diagrams of the
tracker, the queue lifecycle, identity stitching and consent.

## Preventing duplicates

| Where             | How                                                                                |
| ----------------- | ---------------------------------------------------------------------------------- |
| The user action   | Unique constraints and atomic conditional updates: a double click tracks one event |
| Where events fire | Business events are server-only; the browser cannot send them                      |
| The queue         | BullMQ job id = `event_id`, so the same event is enqueued once                     |
| The database      | `event_id` is unique and inserts ignore conflicts, so replays are safe             |
| GA4               | GA4 has its own queue, so another destination's failure never re-sends to GA4      |
| Reminder emails   | A `reminder_logs` row is claimed before sending: one email per habit, type and day |

## What is tracked

25 events across the funnel. The full catalog, with every property, is in
[docs/TRACKING_PLAN.md](docs/TRACKING_PLAN.md).

| Stage        | Events                                                                                                                                                                       |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Acquisition  | `page_viewed`, `cta_clicked`, `pricing_viewed`, `signup_started`, `signup_submitted`, `consent_updated`                                                                      |
| Activation   | `signup_completed`, `login_completed`, `onboarding_step_viewed`, `onboarding_step_completed`, `onboarding_completed`, `habit_created`, `checkin_completed`, `user_activated` |
| Engagement   | `session_started`, `streak_milestone_reached`, `habit_archived`, `insights_viewed`, `export_csv_requested`, `reminder_email_clicked`, `friend_invited`                       |
| Monetization | `habit_limit_reached`, `upgrade_prompt_viewed`, `plan_upgraded`, `plan_downgraded`                                                                                           |

- **Activation** means the user's first check-in happens within 24 hours of signup
  (`user_activated`).
- **GA4 key events** are `sign_up`, `onboarding_completed`, `user_activated` and `plan_upgraded`.
- **Pro is a free upgrade during the beta.** There is no payment step, so the funnel ends at
  `plan_upgraded`.

## Run it

Needs Node 22.12+, pnpm 10 and Docker.

```bash
pnpm install
cp .env.example .env     # add GA4 ids to send to GA4; everything else works without them
pnpm infra:up            # Postgres 17, Redis 7, Mailpit (email inbox at http://localhost:8025)
pnpm --filter @habitloop/db db:deploy
pnpm dev                 # web http://localhost:3000, API :4000/v1 (+ background jobs)
```

Set `NEXT_PUBLIC_ANALYTICS_DEBUG=true` to log every event in the browser console. Without GA4
credentials, GA4 jobs are skipped and the API still writes the first-party copy.

## Test it

```bash
pnpm test                 # unit: schemas, routing, consent, sanitising, GA4 payloads
pnpm test:integration     # API and background jobs against real Postgres and Redis
pnpm test:e2e             # Playwright: consent, event sequences, the full journey
pnpm check:tracking-plan  # fails if docs/TRACKING_PLAN.md and the code disagree
```

## Deploy

Production is two Node services and two managed stores:

| Piece    | What runs                                                                      |
| -------- | ------------------------------------------------------------------------------ |
| `web`    | Next.js. Proxies `/v1/*` to the API, so the browser sees one origin            |
| `api`    | NestJS API **and** the background jobs (analytics forwarding, reminder emails) |
| Postgres | App data and the `analytics_events` copy                                       |
| Redis    | The BullMQ queues (must not evict keys)                                        |

[`render.yaml`](render.yaml) describes all four for Render:

1. Push the repo to GitHub. In Render choose **New → Blueprint** and pick the repo.
2. Enter the values it asks for. `WEB_ORIGIN` and `API_URL` are the services' own addresses: leave
   them as a placeholder, and fill them in once Render shows each URL
   (for example `https://habitloop-web.onrender.com`). Then redeploy both. The web build reads
   `API_URL` and `NEXT_PUBLIC_*`, so changing them needs a rebuild, not just a restart.
3. Google sign-in: add `<web URL>/v1/auth/google/callback` to the OAuth client's redirect URIs.
4. GA4: the server needs `GA4_MEASUREMENT_ID` and `GA4_API_SECRET`. The browser needs
   `NEXT_PUBLIC_GA4_MEASUREMENT_ID` (the same id).

Migrations run when the API starts. Reminder emails are off (`REMINDERS_ENABLED=false`) until you
set `SMTP_URL` and `MAIL_FROM` for an SMTP relay.

On free plans the services sleep when idle. Queued events wait in Redis and are delivered when the
API wakes, but scheduled reminders do not run while it sleeps. Several API replicas can all run
the jobs safely (BullMQ coordinates through Redis); `JOBS_ENABLED=false` makes one serve requests
only.

## Repository layout

| Path                 | What is there                                                                                                                                                                  |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `packages/analytics` | The tracking layer: event catalog, Tracker, sanitising, consent rules, GA4 and DB adapters, queue jobs                                                                         |
| `apps/web`           | Next.js app. `src/lib/analytics` is the browser runtime: consent, identity, sessions, UTMs                                                                                     |
| `apps/api`           | NestJS API: business events, the ingest endpoint, tracked email links, admin reports; `src/jobs` holds the BullMQ forwarders (GA4, DB), dead-letter replay and reminder emails |
| `packages/db`        | Prisma schema and migrations, plus the SQL reports over `analytics_events`                                                                                                     |
| `packages/contracts` | zod schemas shared by web, API and analytics                                                                                                                                   |
| `docs/`              | [ANALYTICS.md](docs/ANALYTICS.md) (how it works) and [TRACKING_PLAN.md](docs/TRACKING_PLAN.md) (what is tracked)                                                               |

## Stack

Turborepo + pnpm · Next.js (App Router) + Chakra UI · NestJS · BullMQ · PostgreSQL 17 + Prisma ·
Redis 7 · zod · nodemailer · Vitest, Supertest, Playwright · GitHub Actions
