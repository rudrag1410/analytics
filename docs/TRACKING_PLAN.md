# HabitLoop Tracking Plan

Source of truth for every analytics event. `packages/analytics/src/events.ts` must match this file
exactly; `pnpm check:tracking-plan` (run in CI) enforces it: names, source, destinations, GA4
name, and every property's name and required-ness.

- Version: 2.1 (2026-12-12)
- Owner: HabitLoop maintainers
- Destinations: **GA4** and **DB** (`analytics_events` first-party copy). Mixpanel was removed in
  v2.1.

**Change rule:** an event or property change edits this file and `events.ts` in the same PR. Never
rename an event in place: add the new one, mark the old one `deprecated`, remove it one release later
and hide it in GA4 (custom definitions) when it is gone.

**Drift-check format:** every event is documented under a level-3 heading of the form
``### `event_name` ``. The checker collects those headings and compares them with the keys of the
`events` object. Do not use that heading form for anything else.

---

## 1. Conventions

| Rule                                                      | Example                                                        |
| --------------------------------------------------------- | -------------------------------------------------------------- |
| Event names: `snake_case`, `object_action`, past tense    | `habit_created`, `plan_upgraded`                               |
| Variation lives in properties, not names                  | `cta_clicked { cta_id: "hero_start" }`, not `hero_cta_clicked` |
| Property names: `snake_case`                              | `streak_length`                                                |
| Money: number in major units + ISO 4217 `currency`        | `value: 9.99, currency: "USD"`                                 |
| Booleans are real booleans                                | `is_first: true`                                               |
| Enums are lowercase strings                               | `plan: "pro"`                                                  |
| IDs are internal UUIDs, never email                       | `user_id: "4f1c…"`                                             |
| Durations in ms, suffixed `_ms`                           | `duration_ms`                                                  |
| GA4 recommended names are applied only in the GA4 adapter | `signup_completed` → `sign_up`                                 |

**Source** column meaning:

- **client**: fired in the browser via `useTrack()`. UI-level only.
- **server**: fired by the API via `AnalyticsService.track()`. Business-critical events are
  server-only and sent exactly once.

---

## 2. Standard envelope (every event)

Added by `buildEnvelope()`; callers never pass these.

| Field           | Type                           | Notes                                                                          |
| --------------- | ------------------------------ | ------------------------------------------------------------------------------ |
| `event_id`      | uuid v4                        | Generated per event. Used as BullMQ `jobId` and DB unique key.                 |
| `event_name`    | string                         | Internal name (pre GA4 mapping)                                                |
| `timestamp`     | ISO 8601                       | When it happened (not when it was sent)                                        |
| `anonymous_id`  | uuid                           | App-generated, first-party cookie `hl_aid`; joins anonymous and signed-in rows |
| `user_id`       | uuid \| null                   | Internal user UUID once known; GA4 `user_id`                                   |
| `session_id`    | string                         | App session (30 min inactivity); on server events, copied from the request     |
| `ga_client_id`  | string \| null                 | From `_ga` cookie via `gtag('get')`; required for GA4 MP                       |
| `ga_session_id` | string \| null                 | From `_ga_<ID>` cookie; sent as `session_id` param to GA4 MP                   |
| `source`        | `client` \| `server`           |                                                                                |
| `platform`      | `web` \| `api`                 |                                                                                |
| `app_version`   | string                         | Git SHA or package version                                                     |
| `env`           | `local` \| `staging` \| `prod` | Routes to the matching GA4 property                                            |
| `plan`          | `free` \| `pro` \| null        | User's plan at event time (null when anonymous)                                |

---

## 3. Event catalog (summary)

| Stage        | Event                         | Source | GA4 name         | GA4 | DB  |
| ------------ | ----------------------------- | ------ | ---------------- | :-: | :-: |
| Acquisition  | `page_viewed`                 | client | `page_view`      |  ✓  |  ✓  |
| Acquisition  | `cta_clicked`                 | client | —                |  ✓  |  ✓  |
| Acquisition  | `pricing_viewed`              | client | `view_item_list` |  ✓  |  ✓  |
| Acquisition  | `signup_started`              | client | —                |  ✓  |  ✓  |
| Acquisition  | `signup_submitted`            | client | —                |  ✓  |  ✓  |
| Acquisition  | `consent_updated`             | client | —                |     |  ✓  |
| Activation   | `signup_completed`            | server | `sign_up`        |  ✓  |  ✓  |
| Activation   | `login_completed`             | server | `login`          |  ✓  |  ✓  |
| Activation   | `onboarding_step_viewed`      | client | —                |  ✓  |  ✓  |
| Activation   | `onboarding_step_completed`   | client | —                |  ✓  |  ✓  |
| Activation   | `onboarding_completed`        | server | —                |  ✓  |  ✓  |
| Activation   | `habit_created`               | server | —                |  ✓  |  ✓  |
| Activation   | `checkin_completed`           | server | —                |  ✓  |  ✓  |
| Activation   | `user_activated`              | server | —                |  ✓  |  ✓  |
| Engagement   | `session_started`             | client | —                |     |  ✓  |
| Engagement   | `streak_milestone_reached`    | server | —                |  ✓  |  ✓  |
| Engagement   | `habit_archived`              | server | —                |  ✓  |  ✓  |
| Engagement   | `insights_viewed`             | client | —                |  ✓  |  ✓  |
| Engagement   | `export_csv_requested`        | server | —                |  ✓  |  ✓  |
| Engagement   | `reminder_email_clicked`      | server | —                |  ✓  |  ✓  |
| Engagement   | `friend_invited` _(optional)_ | server | `share`          |  ✓  |  ✓  |
| Monetization | `habit_limit_reached`         | server | —                |  ✓  |  ✓  |
| Monetization | `upgrade_prompt_viewed`       | client | —                |  ✓  |  ✓  |
| Monetization | `plan_upgraded`               | server | —                |  ✓  |  ✓  |
| Monetization | `plan_downgraded`             | server | —                |  ✓  |  ✓  |

25 events. Budget: stay under ~40.

There is no payment gateway: Pro is a free, instant upgrade. `plan_upgraded` takes the
place a purchase event would have in funnels and key events.

`session_started` is not sent to GA4 because GA4 records `session_start` itself.
`consent_updated` is first-party only: it records the choice and must work when consent is denied.

---

## 4. Events

Property tables list event-specific properties only (the envelope is always added).
**Req** = required (✓) or optional (–).

### Acquisition

### `page_viewed`

Fired by `PageViewTracker` on initial load and every App Router route change (pathname or search
change). GA4 automatic page views are disabled (`send_page_view: false`) so this is the only one.
Events raised while a new route mounts (e.g. `signup_started`) are held until that route's
`page_viewed` is sent (at most 2 s), so every page starts with its page view. When analytics consent
is granted, the current page's `page_viewed` is sent again (it was dropped before the choice).

| Property       | Type   | Req | Values / notes                          |
| -------------- | ------ | :-: | --------------------------------------- |
| `path`         | string |  ✓  | Pathname only, no query string          |
| `title`        | string |  –  | `document.title`                        |
| `referrer`     | string |  –  | `document.referrer`, origin + path only |
| `utm_source`   | string |  –  | Present when in the URL                 |
| `utm_medium`   | string |  –  |                                         |
| `utm_campaign` | string |  –  |                                         |
| `utm_content`  | string |  –  |                                         |
| `utm_term`     | string |  –  |                                         |

### `cta_clicked`

A tracked call-to-action button or link is clicked.

| Property   | Type   | Req | Values / notes                                                      |
| ---------- | ------ | :-: | ------------------------------------------------------------------- |
| `cta_id`   | string |  ✓  | Stable id, e.g. `hero_start_free`, `pricing_pro_month`              |
| `location` | enum   |  ✓  | `hero`, `navbar`, `pricing`, `footer`, `upgrade_modal`, `dashboard` |
| `label`    | string |  ✓  | Visible text (≤ 100 chars)                                          |

### `pricing_viewed`

The pricing section or page enters the viewport (once per page view).

| Property     | Type | Req | Values / notes       |
| ------------ | ---- | :-: | -------------------- |
| `plan_shown` | enum |  ✓  | `free`, `pro`, `all` |

### `signup_started`

User opens the signup form or clicks "Continue with Google".

| Property | Type | Req | Values / notes    |
| -------- | ---- | :-: | ----------------- |
| `method` | enum |  ✓  | `email`, `google` |

### `signup_submitted`

User submits the email signup form (client-side validation passed). The server's
`signup_completed` is the success signal; the gap between the two is the signup error rate.

| Property | Type | Req | Values / notes    |
| -------- | ---- | :-: | ----------------- |
| `method` | enum |  ✓  | `email`, `google` |

### `consent_updated`

User makes or changes a choice in the consent banner. DB only. Always sent, regardless of the choice.

| Property    | Type    | Req | Values / notes                                    |
| ----------- | ------- | :-: | ------------------------------------------------- |
| `analytics` | boolean |  ✓  | Analytics category granted                        |
| `marketing` | boolean |  ✓  | Ads category granted                              |
| `action`    | enum    |  ✓  | `accept_all`, `reject_all`, `customize`, `revoke` |

### Activation

### `signup_completed`

Server, after the user row is created (email or Google). GA4: `sign_up` (key event).
Also sets user properties `signup_date`, `plan`, `first_touch_*`, `last_touch_*` and calls identify.

| Property               | Type   | Req | Values / notes                           |
| ---------------------- | ------ | :-: | ---------------------------------------- |
| `method`               | enum   |  ✓  | `email`, `google`                        |
| `first_touch_source`   | string |  –  | From the `hl_utm` cookie (first landing) |
| `first_touch_medium`   | string |  –  |                                          |
| `first_touch_campaign` | string |  –  |                                          |
| `last_touch_source`    | string |  –  | Most recent UTM-tagged landing           |
| `last_touch_campaign`  | string |  –  |                                          |

### `login_completed`

Server, after a successful login (not after signup). GA4: `login`.

| Property | Type | Req | Values / notes    |
| -------- | ---- | :-: | ----------------- |
| `method` | enum |  ✓  | `email`, `google` |

### `onboarding_step_viewed`

An onboarding step renders.

| Property    | Type    | Req | Values / notes                              |
| ----------- | ------- | :-: | ------------------------------------------- |
| `step`      | integer |  ✓  | 1–3                                         |
| `step_name` | enum    |  ✓  | `pick_goal`, `create_habit`, `set_reminder` |

### `onboarding_step_completed`

User advances past a step.

| Property      | Type    | Req | Values / notes                              |
| ------------- | ------- | :-: | ------------------------------------------- |
| `step`        | integer |  ✓  | 1–3                                         |
| `step_name`   | enum    |  ✓  | `pick_goal`, `create_habit`, `set_reminder` |
| `duration_ms` | integer |  ✓  | Time from step view to completion           |
| `skipped`     | boolean |  –  | Step 3 (reminder) is skippable              |

### `onboarding_completed`

Server, `POST /v1/onboarding/complete` sets `onboardedAt`. Fired once per user. GA4 key event.

| Property            | Type    | Req | Values / notes                                               |
| ------------------- | ------- | :-: | ------------------------------------------------------------ |
| `duration_total_ms` | integer |  ✓  | From signup to completion                                    |
| `goal`              | enum    |  ✓  | `health`, `productivity`, `learning`, `mindfulness`, `other` |
| `has_reminder`      | boolean |  ✓  |                                                              |

### `habit_created`

Server, after a habit row is inserted (including during onboarding).

| Property       | Type    | Req | Values / notes               |
| -------------- | ------- | :-: | ---------------------------- |
| `habit_id`     | uuid    |  ✓  |                              |
| `is_first`     | boolean |  ✓  | User's first habit ever      |
| `frequency`    | enum    |  ✓  | `daily`, `weekly`            |
| `has_reminder` | boolean |  ✓  |                              |
| `habit_count`  | integer |  ✓  | Active habits after creation |
| `created_in`   | enum    |  ✓  | `onboarding`, `dashboard`    |

### `checkin_completed`

Server, after a check-in row is inserted (`POST /v1/habits/:id/checkins`). Duplicate same-day
check-ins are rejected by the unique index and fire nothing. **Retention returning event.**

| Property        | Type    | Req | Values / notes                                             |
| --------------- | ------- | :-: | ---------------------------------------------------------- |
| `habit_id`      | uuid    |  ✓  |                                                            |
| `is_first_ever` | boolean |  ✓  | First check-in across all of the user's habits             |
| `streak_length` | integer |  ✓  | Streak after this check-in (consecutive scheduled periods) |
| `frequency`     | enum    |  ✓  | `daily`, `weekly`                                          |

### `user_activated`

Server, fired once with the user's first `checkin_completed` **if** it happens within 24 hours of
signup. This is the aha moment (see `docs/ANALYTICS.md` §4). GA4 key event; activation step in
the funnels. Users whose first check-in is later never get this event.

| Property             | Type   | Req | Values / notes              |
| -------------------- | ------ | :-: | --------------------------- |
| `hours_since_signup` | number |  ✓  | 0–24, one decimal           |
| `habit_id`           | uuid   |  ✓  | Habit of the first check-in |

### Engagement and retention

### `session_started`

Client, when a new app session begins (no activity for 30 min, or first load). DB only (GA4 counts
sessions itself).
Sessions only exist with analytics consent, so after a late grant the first event starts one.
`source` comes from the URL and referrer the page load arrived with: `reminder_email` when
`utm_medium=email` and `utm_campaign` starts with `reminder`; `utm` for any other UTM; `referral` for
an external referrer; otherwise `direct`. A session that restarts after inactivity in an open tab is
`direct`.

| Property           | Type    | Req | Values / notes                                |
| ------------------ | ------- | :-: | --------------------------------------------- |
| `source`           | enum    |  ✓  | `direct`, `reminder_email`, `utm`, `referral` |
| `is_authenticated` | boolean |  ✓  |                                               |

### `streak_milestone_reached`

Server, alongside `checkin_completed` when `streak_length` hits a milestone. Once per habit per
milestone value.

| Property        | Type    | Req | Values / notes        |
| --------------- | ------- | :-: | --------------------- |
| `habit_id`      | uuid    |  ✓  |                       |
| `streak_length` | integer |  ✓  | `3`, `7`, `30`, `100` |

### `habit_archived`

Server, when a user archives (soft-deletes) a habit.

| Property         | Type    | Req | Values / notes                |
| ---------------- | ------- | :-: | ----------------------------- |
| `habit_id`       | uuid    |  ✓  |                               |
| `habit_age_days` | integer |  ✓  |                               |
| `total_checkins` | integer |  ✓  |                               |
| `habit_count`    | integer |  ✓  | Active habits after archiving |

### `insights_viewed`

Client, the insights page renders with data (Pro). Free users hitting the page fire
`upgrade_prompt_viewed { reason: "insights_locked" }` instead.

| Property | Type | Req | Values / notes            |
| -------- | ---- | :-: | ------------------------- |
| `range`  | enum |  ✓  | `7d`, `30d`, `90d`, `all` |

### `export_csv_requested`

Server, `GET /v1/export.csv` succeeds (Pro).

| Property    | Type    | Req | Values / notes |
| ----------- | ------- | :-: | -------------- |
| `row_count` | integer |  ✓  |                |

### `reminder_email_clicked`

Server, the tracked redirect link in a reminder email is opened (`/v1/r/:token`), before redirecting.

| Property        | Type | Req | Values / notes            |
| --------------- | ---- | :-: | ------------------------- |
| `reminder_type` | enum |  ✓  | `daily`, `streak_at_risk` |
| `habit_id`      | uuid |  –  |                           |

### `friend_invited`

_Optional feature; implement only if invites are built._ Server, invite email sent. GA4: `share`.

| Property         | Type | Req | Values / notes  |
| ---------------- | ---- | :-: | --------------- |
| `invite_channel` | enum |  ✓  | `email`, `link` |

### Monetization

### `habit_limit_reached`

Server, a Free user's habit creation is rejected because they already have 3 active habits. Feeds the
"Hit habit limit, no upgrade" cohort.

| Property      | Type    | Req | Values / notes                  |
| ------------- | ------- | :-: | ------------------------------- |
| `habit_count` | integer |  ✓  | Always the plan limit (3) today |
| `plan_limit`  | integer |  ✓  |                                 |

### `upgrade_prompt_viewed`

Client, an upgrade modal, banner or locked-feature screen is shown.

| Property       | Type | Req | Values / notes                                                |
| -------------- | ---- | :-: | ------------------------------------------------------------- |
| `reason`       | enum |  ✓  | `habit_limit`, `insights_locked`, `export_locked`, `settings` |
| `plan_current` | enum |  ✓  | `free`                                                        |

### `plan_upgraded`

Server, `POST /v1/plan/upgrade` moves a Free user to Pro. No payment is involved.
Fires once per actual change: upgrading an account that is already Pro sends nothing. Key event in
GA4.

| Property            | Type    | Req | Values / notes                                                     |
| ------------------- | ------- | :-: | ------------------------------------------------------------------ |
| `from_plan`         | enum    |  ✓  | `free`                                                             |
| `to_plan`           | enum    |  ✓  | `pro`                                                              |
| `trigger`           | enum    |  ✓  | Same values as `upgrade_prompt_viewed.reason`, plus `pricing_page` |
| `days_since_signup` | integer |  ✓  | Whole days                                                         |

### `plan_downgraded`

Server, `POST /v1/plan/downgrade` moves a Pro user back to Free. Habits above the Free limit are
kept; creating more is blocked again.

| Property      | Type    | Req | Values / notes                    |
| ------------- | ------- | :-: | --------------------------------- |
| `from_plan`   | enum    |  ✓  | `pro`                             |
| `to_plan`     | enum    |  ✓  | `free`                            |
| `tenure_days` | integer |  ✓  | Whole days since the last upgrade |

---

## 5. User properties

Validated on every `identify()`. Properties marked GA4 are sent as GA4 `user_properties` from the
browser; the rest are validated but have no destination today. **Never** email, name, phone or any
free text the user typed.

| Property               | Type               | Set when                          |          GA4          |
| ---------------------- | ------------------ | --------------------------------- | :-------------------: |
| `signup_date`          | ISO date           | `signup_completed`                |           ✓           |
| `signup_method`        | enum               | `signup_completed`                |                       |
| `plan`                 | `free` \| `pro`    | `set`                             |           ✓           |
| `first_touch_source`   | string             | `signup_completed`                |           ✓           |
| `first_touch_medium`   | string             | `signup_completed`                |                       |
| `first_touch_campaign` | string             | `signup_completed`                |           ✓           |
| `last_touch_source`    | string             | signup, login                     |                       |
| `last_touch_campaign`  | string             | signup, login                     |                       |
| `habit_count`          | integer            | `habit_created`, `habit_archived` |                       |
| `onboarding_completed` | boolean            | `onboarding_completed`            |           ✓           |
| `activated`            | boolean            | `user_activated`                  |                       |
| `longest_streak`       | integer            | `streak_milestone_reached`        |                       |
| `country`              | ISO 3166-1 alpha-2 | signup, from request geo (coarse) | (GA4 derives its own) |

---

## 6. UTM attribution

1. On any landing with `utm_*` in the URL, the web app writes the `hl_utm` first-party cookie
   (30 days) **only if it does not already exist** (first touch), and always updates `hl_utm_last`
   (last touch).
2. The UTMs ride on that `page_viewed`.
3. At signup the browser sends both cookies' contents to `POST /v1/auth/signup`; the API stores
   `User.firstTouchUtm` and puts them on `signup_completed` and the user properties.
4. Cookies are first-party and set only after analytics consent; before consent, UTMs are kept in
   `sessionStorage` and promoted to cookies on grant. Signup and login send whichever store holds
   them. Known gap: a Google signup before any consent choice reaches the API without UTMs (the API
   reads the cookies during the OAuth callback).

---

## 7. Identity and GA4 client/server join

| Moment         | Browser                                                                                               | Server                                                              |
| -------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| First visit    | Create `anonymous_id` (`hl_aid`); gtag creates the GA4 `client_id` after consent                      | —                                                                   |
| Signup / login | Send `anonymous_id`, `ga_client_id`, `ga_session_id` with the request; on success `identify(user_id)` | Store `gaClientId` on User; events carry `user_id` + `anonymous_id` |
| Logout         | GA4 `user_id` cleared, rotate `anonymous_id`                                                          | —                                                                   |

Details: `docs/ANALYTICS.md` §8.

---

## 8. Consent and destinations

| Data                                             | Requires analytics consent?                                                                                |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| Client events → GA4                              | Yes. SDKs are not loaded before consent; Consent Mode v2 defaults all to `denied`                          |
| Client events → DB (`POST /v1/analytics/events`) | Yes (except `consent_updated`)                                                                             |
| Server events → GA4 MP                           | Yes, checked against `User.analyticsConsent`; anonymous server events need the consent flag on the request |
| Server events → DB                               | No: operational record of business actions, no vendor involvement. Deleted on account deletion             |

`ANALYTICS_ENABLED=false` disables every destination (tests, local work).
Details: `docs/ANALYTICS.md` §7.

**Delivery (docs/ANALYTICS.md §4).** Server events are enqueued per destination (`analytics-ga4`,
`analytics-db`, job id = `event_id`) and delivered by the API's background jobs, with retries
and a dead-letter queue. One failing destination never blocks or re-sends to another.

**First-party ingest** (`POST /v1/analytics/events`, batches of at most 50, returns 202
`{ accepted, rejected: [{ index, code }] }`):

- Each event is re-validated against the catalog. Rejection codes: `unknown_event`,
  `source_mismatch` (server-only events cannot be sent by the client), `invalid_properties`,
  `no_consent` (no analytics consent in the `hl_consent` cookie and not consent-exempt).
- `user_id` and `plan` come from the session cookie; `source`, `platform` and `env` from the server.
  Client-sent values for them are ignored.
- A client `timestamp` older than 7 days or more than 5 minutes ahead is replaced by the receive time.
- Ingested events go to the DB only.
- Rows store the rest of the envelope (`platform`, `app_version`, `env`, `plan`, GA ids) in
  `analytics_events.context`.

---

## 9. Sanitization (`sanitize.ts`)

1. **Allow-list:** only keys listed in this plan (envelope + event properties) survive; unknown keys are
   dropped and logged in debug mode.
2. **Scrub:** any string value matching an email-like or phone-like pattern is replaced with
   `[redacted]`.
3. **Truncate:** strings longer than 256 characters (100 for `label`) are cut.
4. **URLs:** query strings and fragments are stripped from `path` and `referrer`.

---

## 10. GA4 configuration

| Internal event     | GA4 event        | Notes                                                                                                                                                       |
| ------------------ | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `page_viewed`      | `page_view`      | Map `path` → `page_location` (origin + path, with `utm_*` re-attached so GA4 attributes the campaign), `title` → `page_title`, `referrer` → `page_referrer` |
| `pricing_viewed`   | `view_item_list` | `item_list_name: "pricing"`                                                                                                                                 |
| `signup_completed` | `sign_up`        | `method`                                                                                                                                                    |
| `login_completed`  | `login`          | `method`                                                                                                                                                    |
| `friend_invited`   | `share`          | `method: invite_channel`                                                                                                                                    |

This map lives in one file in the GA4 adapter. Everything else keeps its internal name.

**Server events (Measurement Protocol):** `client_id` is the browser's `_ga` client id sent with the
request (`X-GA-Client-Id`) or stored on the user; when neither exists, a stable pseudo id derived from
`user_id`. `user_id`, `session_id` (when known), `engagement_time_msec: 1` and
`non_personalized_ads: true` are always set. User properties come from the browser only.

- **Key events:** `sign_up`, `onboarding_completed`, `user_activated`, `plan_upgraded`.
- **Custom dimensions (event scope):** `cta_id`, `location`, `step_name`, `reason`, `method`.
- **Custom dimensions (user scope):** `plan`, `first_touch_source`, `first_touch_campaign`.
- **Settings:** 14-month event data retention, Google signals off, enhanced-measurement page views off,
  internal traffic filter for local/staging.

## 11. Funnels and reports

Built as GA4 Explorations and in the first-party admin dashboard (`/admin/analytics`, queries
`analytics_events`).

- **Funnel:** `page_viewed` (landing) → `signup_started` → `signup_completed` → `onboarding_completed`
  → `user_activated` → `plan_upgraded`.
- **Retention:** cohort by `signup_completed` week, return event `checkin_completed`, weekly.
- **Segments:** "Activated within 24h" (did `user_activated`), "Streak ≥ 7" (did
  `streak_milestone_reached` with `streak_length ≥ 7`), "Hit habit limit, no upgrade" (did
  `habit_limit_reached`, did not `plan_upgraded`).
- **Path exploration:** starting at `upgrade_prompt_viewed`.

---

## 12. QA checklist (per event change)

- [ ] Event documented here and present in `events.ts` (drift check green)
- [ ] Unit test for schema (valid + invalid payload)
- [ ] Fires once, from the documented source, at the documented moment
- [ ] Visible in GA4 DebugView / `debug/mp/collect` (dev property)
- [ ] One DB row per `event_id`
- [ ] No PII in any property (inspect the raw payload)
- [ ] Playwright tracking test updated if the event is part of a tested journey

## Changelog

| Date       | Version | Change                                                                                                                                          |
| ---------- | ------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-11 | 1.0     | Initial plan: 29 events across acquisition, activation, engagement, revenue                                                                     |
| 2026-12-11 | 1.1     | Phase 4: page-view ordering, session source rules, Mixpanel field renames                                                                       |
| 2026-12-11 | 1.2     | Phase 5: queued delivery, ingest rules, GA4 MP and Mixpanel server identity                                                                     |
| 2026-12-11 | 2.0     | No billing: removed the six Stripe events (never shipped), added `plan_upgraded` and `plan_downgraded`, dropped `pricing_viewed.interval_shown` |
| 2026-12-12 | 2.1     | Mixpanel removed: MP column gone; `habit_archived` and `plan_downgraded` now also go to GA4                                                     |
