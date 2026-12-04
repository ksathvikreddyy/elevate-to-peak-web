# Agent instructions – elevate-to-peak-web

Frontend for Elevate to PEAK. Read [docs/APP-CONTEXT.md](docs/APP-CONTEXT.md) for the app's purpose, scope,
business rules and data model, and [README.md](README.md) for the stack and conventions.

* Respect scope (APP-CONTEXT §2): no imports, Team, Utilization or PO-burn features.
* **UI comes from libraries.** Add components with the shadcn CLI (`npx shadcn@latest add ...`) or Supabase UI
  registry blocks. Don't hand-write UI primitives or add custom CSS. Pages put library components together.
* Theme only through the CSS variables in `src/index.css`, using semantic Tailwind classes. No hex colours in components.
* Talk to the database only through `createClient()` (`src/lib/client.ts`), typed with `src/lib/database.types.ts`,
  and TanStack Query. Use the anon key only. Never the service-role key.
* Access rules live in the database (signed-in users have full access; no role checks yet). Don't add role-based
  UI gating until it is decided.
* Business calculations (forecast, projections, totals) go in pure, unit-tested functions, not in components.
* New pages: register in `src/nav.ts` and the `pages` map in `src/App.tsx`, implement in `src/pages/`.
* Reads go through `src/data/queries.ts` hooks, writes through `src/data/mutations.ts`; business rules live in `src/domain/`.
* Run `npm run build`, `npm test` and `npm run lint` before finishing.