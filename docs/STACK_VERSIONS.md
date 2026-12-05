# STACK_VERSIONS — GÓC ĂN NGON V3.0

Recorded during **Phase 0 — Project Foundation** from actual workspace environment and `package.json` (lockfile: `bun.lock`).

| Runtime / Package | Actual Installed Version | Notes |
| :--- | :--- | :--- |
| Node.js | `v22.23.5` | Container runtime |
| npm | `10.9.9` | Package tooling |
| Python (Oracle QA) | `3.11.2` | Runs reference oracle `tests/test_reference.py` |
| React / React DOM | `^19.0.1` | Active UI library |
| Vite | `^8.3.0` | Dev server (port 3000) & production bundler |
| React Router DOM | `^7.18.7` | Client-side routing for all 11 app routes |
| TypeScript | `^7.0.2` | Strict type checking (`tsc --noEmit`) |
| Tailwind CSS / Vite Plugin | `^4.3.3` | Utility-first styling with `@theme` design tokens |
| Lucide React | `^0.546.0` | Accessible UI icons |
| Motion | `^12.23.24` | Reduced-motion-safe transitions |
| Express | `^4.21.2` | Ready for Phase 2–6 server API routes |
| tsx | `^4.21.0` | TypeScript execution & `node:test` runner |

## Deferred / Target Production Stack (Pending Phase 4–5 Approval)
- **Leaflet / Map Tile Provider:** Deferred to Phase 4 (schematic demo map active in Phase 0; tile provider terms/quotas require Gate G2 confirmation).
- **PostgreSQL / Auth / Storage:** Deferred to Phase 5 (AI Studio supports Cloud SQL / Firebase or external Supabase; requires human confirmation at Phase 0/5 gate).
- **Next.js App Router / Vercel:** Target deployment stack in V3.0 spec; current AI Studio workspace runs Vite + React + Express. Domain logic and data adapters are kept framework-agnostic to preserve portability.
