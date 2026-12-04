# Elevate to PEAK – application context and data model

> **Audience:** developers and AI coding agents working on any repository of this project.
> Read this before changing data access, schema, business logic or adding features.
> It describes **what the app is fora, what is in scope, the business rules, and the relational data model**.
> The model does not depend on any particular backend. When this document and older code disagree on scope
> or schema, this document wins.

---

## 1. What the app is

**Elevate to PEAK** is an internal revenue tracker for the **SAS India practice**. Practice leadership,
project managers and Finance use it to answer one question every month: *are we on track to hit this
year's revenue target, and if not, where is the gap?*

It keeps, per project:

* who the customer is, who runs it (PM, Sr. manager), contract type and dates;
* the **pricing plan** (roles × headcount × hours/day × bill rate) from which **monthly projected revenue** is calculated;
* the **monthly actual revenue and GP%** entered by Finance once a month is closed;
* **pipeline** opportunities with stage and win probability;
* **work-at-risk (WAR)** status — delivering without a signed PO/contract;
* **re-invoiced expenses** and their invoicing / realization status, with attached vendor invoices;
* comments.

From that it produces a dashboard (target vs actual vs forecast, gap, needed per month, rankings, growth),
Excel downloads of every view, and a one-click **management PowerPoint**.

**Users:** ~tens of people inside the organization. Data volume is small (≈ 100 projects, ≈ 1–2 k revenue
rows per year). Revenue data is **confidential**.

**Currency:** all amounts are **USD**. **GP%** is stored as a **fraction** (0.42 = 42 %).

---

## 2. Scope

### In scope

| Area | What users do |
|---|---|
| **Dashboard** | KPIs (target, actual, forecast, gap, needed/month, vs last year, GP% YTD), monthly chart, target ring, path to target, needed per remaining month, ranking and growth drivers by customer / project / PM / Sr. manager, Work-at-risk card. Filters: customer, project, PM, Sr. manager, type. |
| **Projects** | List, filter, add / edit / delete projects; set the yearly target. Project form holds identifiers, status, people, dates, WAR, pricing roles and manual projection overrides. |
| **Pipeline** | Opportunities by stage (Proposing → Solutioning → Negotiating → Won / Wash), weighted value. |
| **Projections** | Month × project grid of projected revenue; staged edits with confirmation; overrides. |
| **Actuals** | Finance enters monthly actual revenue and GP%; compare actual vs projected; month close. |
| **Work at risk** | Projects flagged WAR with since / end dates, urgency and revenue still to bill. |
| **Expenses** | Re-invoiced expenses, status flow, vendor-invoice attachments. |
| **Admin** | Customers, people/profiles and app roles, billing calendar, month close, yearly targets. |
| **Exports** | Excel download on every page; PowerPoint management report. |

### Out of scope — do **not** build or store

* **File imports of any kind** (Finance MIS, CRM connected report, Tableau PO burn, WAR report, bench /
  utilization report, pricing sheets, Excel/PDF project or expense imports). **All data is entered in the app.**
* **Team** page / named team members on projects.
* **Utilization** / bench tracking, employee hierarchy, supervisors.
* **PO burn** / purchase orders.
* AI/OCR features.

If an older codebase contains these (pages `Team`, `Utilization`, `PoBurn`, `CrmImport`, `src/importers/*`,
collections `po`, `util`, `people`, `war`, fields `members`, `aliases`, `crmStage`, `dealSize`,
`estFromDeal`, `source`), treat them as **legacy to be removed**, not as features to port.

---

## 3. Glossary

| Term | Meaning |
|---|---|
| **PS ID** | PeopleSoft project id used by Finance (e.g. `592060`). Reference only; unique when set. |
| **Opp ID** | CRM opportunity id (`O-1234567`). Reference only; unique when set. |
| **Account** | Customer group used in reports (e.g. several Caterpillar entities → account “Caterpillar”). |
| **PM** | Project manager. **Sr. manager** (legacy field `dm`) = delivery / senior manager accountable for the project. |
| **T&M / Fixed fee** | Contract type. Fixed-fee projects have a delivery model (`India` / `Hybrid`). |
| **Pipeline** | Not-yet-confirmed opportunity (status `Pipeline`). Not counted in confirmed revenue. |
| **Won / Wash** | Pipeline outcomes. Won → project becomes `Confirmed`. Wash = lost → `Closed`, excluded everywhere. |
| **Projected** | Revenue expected for a month, calculated from pricing roles (or a manual override). |
| **Actual** | Revenue Finance recognised for a month. |
| **GP%** | Gross profit % for a project-month, entered by Finance. |
| **Billing period / fiscal month** | Finance month: Sunday → Saturday weeks, ending on the **last Saturday** of the calendar month. |
| **Closed month** | A fiscal month Finance has closed; actuals are final and replace projections in the forecast. |
| **Forecast** | Actuals for closed months + projections for open months. |
| **WAR** | Work at risk: delivering without a valid PO / contract extension. |
| **Target** | Practice revenue target for a calendar year (e.g. 2026 = $6,000,000). |

---

## 4. Business rules

Each rule is normative. The reference implementation in the original repo is noted in brackets.

### 4.1 Billing calendar  *(domain/calendar.ts)*
* Fiscal month *m* runs from the day after the previous period end to the **last Saturday of month *m***.
* If Finance has entered period dates for a month (`fiscal_months.period_start/period_end`), they win over the rule.
* Working days = Monday–Friday inside the period (no holiday calendar).

### 4.2 Projections from pricing roles  *(domain/projections.ts)*
* For each role with start, end, rate > 0 and headcount > 0, and each fiscal month it overlaps:
  `projected += working_days(overlap) × hours_per_day × headcount × rate`, rounded to whole dollars.
* `hours_per_day` defaults to 8 (legacy values > 24 are treated as 8).
* **Months that already have an actual are never recalculated.**
* A **manual override** for a month (`projected_override`) wins over the calculated value.
* Effective projection = `coalesce(projected_override, projected)`.
* Recalculation happens when roles / dates change; the user reviews the month-by-month changes and confirms
  before they are saved.

### 4.3 Confirmed revenue, forecast and dashboard  *(domain/revenue.ts › compute)*
* **Confirmed projects** = `status <> 'Pipeline'` **and** `stage IS DISTINCT FROM 'Wash'`. Only these count in
  actual / forecast / target numbers.
* A month is **closed** when `fiscal_months.closed_at` is set (legacy rule “any project has an actual” is replaced).
* Per year, over the filtered confirmed projects:
  * `actual` = Σ actual of closed months (null → 0)
  * `remaining` = Σ effective projection of open months
  * `forecast` = actual + remaining
  * `gap` = target − forecast (only when no filter is applied; target is practice-wide)
  * `needed per month` = max(0, target − actual) ÷ number of open months
  * `vs last year` = actual ÷ last-year value of the same closed months − 1, where last-year value per month is the
    last-year actual if present, else last-year projection
  * `GP% YTD` = Σ(actual × gp_pct) ÷ Σ actual, over closed months where both are present (revenue-weighted)
* Rankings / growth group by customer account, project, PM or Sr. manager. Growth modes: year vs last year,
  YTD vs same period last year, last closed month vs the one before.

### 4.4 Pipeline  *(pages/Pipeline.tsx)*
* Stages and default win probability: **Proposing 25 %, Solutioning 50 %, Negotiating 75 %, Won 100 %, Wash 0 %**.
  Changing stage sets the default probability; users may override `win_prob`.
* Stage → **Won** sets `status = 'Confirmed'`, `won_at = now()`.
  Stage → **Wash** sets `status = 'Closed'`, `washed_at = now()`.
* Weighted pipeline = remaining projection × win_prob ÷ 100.
* A project with status `Pipeline` must have a stage.

### 4.5 Work at risk  *(domain/delivery.ts › warList)*
* A project is at risk when `war = true`. `war_since` = start of WAR, `war_end` = expected resolution.
* Days at risk = today − war_since. Urgency: past `war_end` → **Overdue**; ≤ 14 days → **Ends soon**;
  no end date → **No WAR end date**; otherwise OK.
* Revenue still to bill = effective projection for the open months of the current year.

### 4.6 Expenses  *(pages/Expenses.tsx)*
* Status is derived, first match wins: `revenue_realized` → **Realized**; `revenue_in_tableau` → **In Tableau**;
  `invoiced` → **Invoiced**; `planned_invoice_month` < current month → **Overdue**; else **To invoice**.
* Attachments ≤ 20 MB each.

### 4.7 Customers
* Customers are picked from the `customers` table (no free text). `account` groups customers for reporting;
  default account = customer name.

### 4.8 Targets
* One target per calendar year. Shown only when the dashboard is unfiltered.

---

## 5. Data model

### 5.1 Tables at a glance

| Table | Purpose |
|---|---|
| `profiles` | People who use the app and/or are PM / Sr. manager on projects. Linked to the user's login account once they register. Holds the app role (not used yet, see §6). |
| `customers` | Customer list and reporting account group. |
| `projects` | Delivery projects **and** pipeline opportunities. The central entity. |
| `project_roles` | Pricing plan lines (role, headcount, hours/day, rate, dates) → drive projections. |
| `revenue_months` | One row per project per month: projected, override, actual, GP%. Source of all revenue numbers. |
| `fiscal_months` | Billing calendar per month and Finance month close. |
| `revenue_targets` | Yearly practice revenue target. |
| `expenses` | Re-invoiced project expenses and invoicing / realization flags. |
| `expense_attachments` | Metadata for attached files. The files themselves are kept in the app's file storage. |
| `comments` | Notes on a project, optionally for a month. |
| `audit_log` | Automatic change history (who changed what, old/new values). |

### 5.2 Entity-relationship diagram

```mermaid
erDiagram
    profiles {
        uuid id PK
        text auth_user_id UK "login account id, null until they register"
        text name
        text email UK
        app_role role "admin, finance, manager, viewer"
        bool active
    }
    customers {
        uuid id PK
        text name UK
        text account
    }
    projects {
        uuid id PK
        uuid customer_id FK
        text name
        text ps_id UK
        text opp_id UK
        project_status status
        pipeline_stage stage
        smallint win_prob
        uuid pm_id FK
        uuid sr_manager_id FK
        project_type type
        text delivery_model
        date start_date
        date end_date
        int resources "entered headcount"
        numeric value
        date close_date
        text_array delivery_locs
        bool war
        date war_since
        date war_end
        timestamptz won_at
        timestamptz washed_at
        text notes
    }
    project_roles {
        uuid id PK
        uuid project_id FK
        text role
        int headcount
        numeric rate "USD per hour"
        numeric hours_per_day
        date start_date
        date end_date
    }
    revenue_months {
        uuid project_id PK "FK"
        date month PK "first day of month"
        numeric projected
        numeric projected_override
        numeric actual
        numeric gp_pct "fraction"
    }
    fiscal_months {
        date month PK
        date period_start
        date period_end
        date proforma_date
        date vital_date
        date customer_date
        timestamptz closed_at "null = open"
        uuid closed_by FK
    }
    revenue_targets {
        int year PK
        numeric amount
    }
    expenses {
        uuid id PK
        uuid project_id FK
        text description
        numeric total
        date expense_month
        numeric amount_to_invoice
        date planned_invoice_month
        bool invoiced
        date invoiced_month
        bool cost_in_tableau
        bool revenue_in_tableau
        bool revenue_realized
        bool contacted_finance
        text comments
        text link
    }
    expense_attachments {
        uuid id PK
        uuid expense_id FK
        text storage_path UK
        text file_name
        int size_bytes
        text content_type
    }
    comments {
        uuid id PK
        uuid project_id FK
        date month
        text body
        uuid created_by FK
        timestamptz created_at
        timestamptz edited_at
    }

    customers ||--o{ projects : has
    profiles |o--o{ projects : "PM / Sr. manager"
    projects ||--o{ project_roles : "priced by"
    projects ||--o{ revenue_months : earns
    fiscal_months |o..o{ revenue_months : "same month (logical)"
    projects ||--o{ expenses : incurs
    expenses ||--o{ expense_attachments : files
    projects ||--o{ comments : about
    profiles ||--o{ comments : wrote
```

All tables except `revenue_targets`, `fiscal_months` and `audit_log` also carry
`created_at, created_by, updated_at, updated_by` (`*_by` → `profiles.id`), maintained by triggers.

### 5.3 Reference DDL

The DDL below is the intended schema, written in PostgreSQL syntax. Adapt types and syntax to the
repository's database and migration tool; keep the tables, columns, keys and constraints.

```sql
-- Enums
create type app_role       as enum ('admin', 'finance', 'manager', 'viewer');
create type project_status as enum ('Pipeline', 'Confirmed', 'On hold', 'Closed');
create type pipeline_stage as enum ('Proposing', 'Solutioning', 'Negotiating', 'Won', 'Wash');
create type project_type   as enum ('T&M', 'Fixed fee');

create table profiles (
  id         uuid primary key default gen_random_uuid(),
  auth_user_id text unique,                          -- id of the login account; null until they register
  name       text not null,
  email      text unique check (email = lower(email)),
  role       app_role not null default 'viewer',
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table customers (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique,
  account    text,                                   -- reporting group; null = same as name
  created_at timestamptz not null default now(), created_by uuid references profiles(id),
  updated_at timestamptz not null default now(), updated_by uuid references profiles(id)
);

create table projects (
  id             uuid primary key default gen_random_uuid(),
  customer_id    uuid not null references customers(id),
  name           text not null,
  ps_id          text unique,                        -- PeopleSoft id, digits, no leading zeros
  opp_id         text unique,                        -- CRM id, format O-1234567
  status         project_status not null default 'Confirmed',
  stage          pipeline_stage,                     -- required when status = 'Pipeline'
  win_prob       smallint check (win_prob between 0 and 100),
  pm_id          uuid references profiles(id),
  sr_manager_id  uuid references profiles(id),       -- required by the form for new projects
  type           project_type not null default 'T&M',
  delivery_model text check (delivery_model in ('India', 'Hybrid')),  -- fixed fee only
  start_date     date,
  end_date       date,
  resources      integer check (resources >= 0),     -- entered headcount (see §5.5)
  value          numeric(14,2),                      -- contract / deal value, USD
  close_date     date,                               -- expected close (pipeline)
  delivery_locs  text[] not null default '{}',
  war            boolean not null default false,
  war_since      date,
  war_end        date,
  won_at         timestamptz,
  washed_at      timestamptz,
  notes          text,
  created_at timestamptz not null default now(), created_by uuid references profiles(id),
  updated_at timestamptz not null default now(), updated_by uuid references profiles(id),
  check (end_date is null or start_date is null or end_date >= start_date),
  check (status <> 'Pipeline' or stage is not null)
);

create table project_roles (
  id            uuid primary key default gen_random_uuid(),
  project_id    uuid not null references projects(id) on delete cascade,
  role          text not null,
  headcount     integer not null default 1 check (headcount > 0),
  rate          numeric(10,2) not null check (rate >= 0),           -- USD per hour
  hours_per_day numeric(4,2) not null default 8 check (hours_per_day > 0 and hours_per_day <= 24),
  start_date    date,
  end_date      date,
  sort_order    integer not null default 0,
  created_at timestamptz not null default now(), created_by uuid references profiles(id),
  updated_at timestamptz not null default now(), updated_by uuid references profiles(id),
  check (end_date is null or start_date is null or end_date >= start_date)
);

create table revenue_months (
  project_id         uuid not null references projects(id) on delete cascade,
  month              date not null check (extract(day from month) = 1),
  projected          numeric(14,2),                 -- calculated from roles
  projected_override numeric(14,2),                 -- manual; wins over projected
  actual             numeric(14,2),                 -- Finance; may be negative (credits)
  gp_pct             numeric(6,4) check (gp_pct between -1 and 1),
  created_at timestamptz not null default now(), created_by uuid references profiles(id),
  updated_at timestamptz not null default now(), updated_by uuid references profiles(id),
  primary key (project_id, month)
);
create index on revenue_months (month);

create table fiscal_months (
  month         date primary key check (extract(day from month) = 1),
  period_start  date,                               -- null = derive with the last-Saturday rule
  period_end    date,
  proforma_date date,
  vital_date    date,
  customer_date date,
  closed_at     timestamptz,                        -- null = open
  closed_by     uuid references profiles(id),
  check (period_end is null or period_start is null or period_end >= period_start)
);

create table revenue_targets (
  year   integer primary key,
  amount numeric(14,2) not null check (amount >= 0)
);

create table expenses (
  id                    uuid primary key default gen_random_uuid(),
  project_id            uuid not null references projects(id),
  description           text not null,
  total                 numeric(14,2) not null default 0,
  expense_month         date check (extract(day from expense_month) = 1),
  amount_to_invoice     numeric(14,2) not null default 0,
  planned_invoice_month date check (extract(day from planned_invoice_month) = 1),
  invoiced              boolean not null default false,
  invoiced_month        date check (extract(day from invoiced_month) = 1),
  cost_in_tableau       boolean not null default false,
  revenue_in_tableau    boolean not null default false,
  revenue_realized      boolean not null default false,
  contacted_finance     boolean not null default false,
  comments              text,
  link                  text,
  created_at timestamptz not null default now(), created_by uuid references profiles(id),
  updated_at timestamptz not null default now(), updated_by uuid references profiles(id)
);

create table expense_attachments (
  id           uuid primary key default gen_random_uuid(),
  expense_id   uuid not null references expenses(id) on delete cascade,
  storage_path text not null unique,                -- location of the file in the app's file storage
  file_name    text not null,
  size_bytes   integer check (size_bytes <= 20 * 1024 * 1024),
  content_type text,
  created_at   timestamptz not null default now(), created_by uuid references profiles(id)
);

create table comments (
  id         uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects(id) on delete cascade,
  month      date check (extract(day from month) = 1),  -- null = general project comment
  body       text not null,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);

create table audit_log (
  id         bigint generated always as identity primary key,
  table_name text not null,
  row_pk     jsonb not null,
  action     text not null check (action in ('INSERT', 'UPDATE', 'DELETE')),
  old_row    jsonb,
  new_row    jsonb,
  changed_by uuid,                                  -- profile id; no FK so history survives profile deletion
  changed_at timestamptz not null default now()
);
```

### 5.4 Conventions

* **Months** are `date` values on the **first day of the month** (`2026-03-01`). Never `YYYY-MM` strings or `m01..m12` keys in the database.
* **Money** is `numeric(14,2)` USD. **Rates** are USD per hour. **GP%** is a fraction.
* **No `NULL`-vs-zero mixing:** `actual IS NULL` = not entered; `0` = entered as zero.
* Store **references** (`customer_id`, `pm_id`), never copies of names. Expenses get customer / PM / PS ID through the project.
* Prefer **views / SQL functions** for calculated values (below) over stored columns.
* Keep TypeScript types in step with the schema (generate them if the stack allows). Types and schema must not drift.

### 5.5 Calculated values (views / functions, not stored)

| Value | Definition |
|---|---|
| `effective_projection` | `coalesce(projected_override, projected)` |
| `forecast_month` | closed month → `coalesce(actual, 0)`; open month → `effective_projection` |
| `is_confirmed(project)` | `status <> 'Pipeline' and stage is distinct from 'Wash'` |
| `resources(project)` | `sum(project_roles.headcount)` when the project has roles, else the entered `projects.resources` |
| `fiscal_period(month)` | stored dates if present, else last-Saturday rule |
| WAR days / urgency | §4.5 |
| Expense status | §4.6 |
| Dashboard aggregates | §4.3; suggested view `v_project_month` (project × month with confirmed flag, effective projection, actual, gp, closed flag) as the single base for dashboard / report queries |

---

## 6. Access control

**Current decision: no restrictions by role.** Any signed-in user can read and change all data. Whether to
restrict features by role, and how, will be decided later.

* **Anyone can register and sign in.** The app has real authentication; the legacy in-browser
  `admin/admin` password check is removed.
* On registration, create or link the user's profile.
  * If a `profiles` row with the same email exists, for example a PM added before they registered, set
    its `auth_user_id`.
  * Otherwise create a new profile.
* `profiles.role` (default `viewer`) is kept so roles can be introduced later without a schema change.
  **Nothing checks it today.** Do not build role-based gating until it is decided.
* **Only signed-in users can reach data.** Every data read, write and file download must check
  authentication **on the server or database side**, not only in the UI. Requests that are not signed
  in get nothing.
* If roles are introduced later, they will be the single `profiles.role` value, with no permissions
  table. Enforce them on the server/database side, and gate UI features through one shared `can()` helper.
* Secrets (database credentials, signing keys) stay on the server and never ship to the browser.

---

## 7. Technical expectations

These are requirements, not a prescribed stack.

* **Frontend:** React 18 + TypeScript + Vite, React Router 6, Recharts (charts), SheetJS `xlsx` (Excel
  export), pptxgenjs (PowerPoint), and Vitest (unit tests).
* **Shared live data:** many people use the app at once. A change made by one user should show up for
  everyone else without a manual refresh, as in the legacy app.
* **Multi-row writes are atomic.** Confirming projections for many months and closing a month must
  succeed or fail as a whole.
* **File attachments** (≤ 20 MB) are stored privately and served only to signed-in users.
* **Hosting:** an internal Linux machine reachable by everyone in the organization. Revenue data is
  confidential. Use HTTPS, and back up the database and files daily.
* **Storage boundary:** the legacy code isolates storage behind a `DataAdapter` interface
  (`load / subscribe / set / update / remove / uploadFile`). Pages and `domain/*` never talk to
  storage directly; keep that separation.
* **Branding:** Actalent palette: navy `#021A32`, green `#C0D330`, steel `#4D86A0`, tomato `#E64C38`.

---

## 8. Migrating data from the legacy JSON store

The legacy app stores one JSON document (`server/data/db.json`; seed in `server/seed.json`) with collections
keyed by id. One-time mapping:

| Legacy | New |
|---|---|
| `projects[id]` | `projects` (new uuid; keep a legacy-id → uuid map) |
| `project.customer` / `account` (text) | find-or-create `customers(name = customer, account)` → `customer_id` |
| `project.pm` / `dm` (free text, e.g. “Chandra”, “AH/SP”) | find-or-create `profiles(name)` → `pm_id` / `sr_manager_id`; **review combined names manually** |
| `project.status = 'Proposed'` | `Pipeline` |
| `project.stage = ''` | `null` (or `Proposing` if status is `Pipeline`) |
| `project.roles[]` (`count`, `hours`) | `project_roles` (`headcount`, `hours_per_day`; hours > 24 → 8) |
| `project.overrides['YYYY-MM']` | `revenue_months.projected_override` |
| `project.dealSize` | `projects.value` when `value` is empty |
| `project.wonAt / washAt / warSince / warEnd / war` | `won_at / washed_at / war_since / war_end / war` |
| `project.resources` | `projects.resources` |
| `project.members`, `aliases`, `crmStage`, `estFromDeal`, `source` | dropped |
| `revenue['{pid}__{year}'].proj / act / gp .mNN` | one `revenue_months` row per month: `projected / actual / gp_pct` |
| `config.settings.targets.y2026` | `revenue_targets(2026, amount)` |
| `config.calendar.periods.y2026[i]` | `fiscal_months(month, period_start, period_end, proforma_date, vital_date, customer_date)` |
| months that have any actual | `fiscal_months.closed_at = migration time` |
| `expenses[id]` (`"Yes"/"No"` strings, `YYYY-MM` months) | `expenses` booleans and first-of-month dates; drop copied `psId / projectName / customer / pm / dm / account / type` |
| `expense.attachments[]` + files in `server/data` | copy files to the app's file storage, insert `expense_attachments` |
| `comments[id]` (`year`, `month` 1–12 or null) | `comments.month` (null when legacy month is null) |
| `config.settings.auth`, `po`, `war`, `util`, `people`, `customers` (empty) | dropped |

Known data facts at handover: 88 projects (42 Confirmed, 46 Closed), revenue for 2024–2027, 21 expenses, one
negative actual (credit), 11 projects without Sr. manager, 24 without PM, 2 expenses marked invoiced without an
invoiced month — the schema allows all of these.

---

## 9. Guidance for agents

* **Respect scope (§2).** Do not add imports, Team, Utilization or PO-burn features or tables unless the user explicitly asks.
* **Schema changes** go in new SQL migrations; update this document's §5 in the same change.
* **Business rules** live in pure, unit-tested functions or SQL — not inside React components. Keep §4 in sync when a rule changes.
* **Every new table** is reachable only by signed-in users (§6) and gets the audit trigger.
  Do not add role-based restrictions or permission tables until the business decides on them.
* **Never** put secrets, keys, real data or credentials in the repo or in the frontend bundle.
* Use the conventions in §5.4 (first-of-month dates, numeric money, fractions for GP%, ids not names).
* Revenue numbers are business-critical: when changing forecast / dashboard logic, add a test with a small
  hand-calculated example.
