# Agent Instructions & Writing Conditions

## Code Style & Writing Conditions

1. **Always use block braces `{ }` with newlines for `if` / `else`:**
   - Never write single-line `if (...) action;` or braceless `if` / `else` statements (including short guard clauses such as `if (!x) return;` or `if (!x) throw ...;`).
   - Always format conditionals with explicit braces on separate lines:

     ```ts
     // Bad
     if (!name) return;
     if (isValid) save();
     else cancel();

     // Good
     if (!name) {
     	return;
     }

     if (isValid) {
     	save();
     } else {
     	cancel();
     }
     ```

   - `else if (...)` stays chained cleanly without redundant wrapper braces around the nested `if`:

     ```ts
     if (conditionA) {
     	handleA();
     } else if (conditionB) {
     	handleB();
     } else {
     	handleFallback();
     }
     ```

2. **Indentation & Language:**
   - Use tabs for indentation across TypeScript and Svelte files.
   - Keep UI copy and validation error messages in clear, natural Thai.

## Project Architecture

- **Backend (`api/src/`):**
  - Feature-based modules under `api/src/modules/<domain>/` split into `index.ts` (Elysia controller), `service.ts` (service class), and `model.ts` (TypeBox validation schemas).
  - Shared utilities live in `api/src/shared/` (`db.ts`, `auth.ts`, `mappers.ts`, `schemas.ts`, etc.).
  - Never return binary `Bytes` columns (`logo`, `avatar`, `background`) inside JSON list/detail responses; select only the MIME type field to derive boolean flags (`hasLogo`, `hasAvatar`, `hasBackground`).
- **Frontend (`web/src/lib/`):**
  - Shared types in `web/src/lib/types.ts` and pure helpers in `web/src/lib/utils/`.
  - Shared components grouped under `web/src/lib/components/` (`ui`, `auth`, `report`, `classroom`), and single-route components colocated next to their route under `web/src/routes/`.
  - Reactive Svelte 5 stores split by responsibility under `web/src/lib/stores/` (`api`, `toast`, `avatars`, `school`, `students`, `classrooms`, `teachers`, `academic`, `attendance`, `leaves`, `behavior`, `auth`) with no circular dependencies; `app-data.ts` loads them on start, login and logout.
- **Documentation Maintenance:**
  - Whenever you add, remove, or change any user-facing feature, route, menu item, permission, workflow, or Thai UI label, **always update `docs/user-manual.md`** (and regenerate `docs/user-manual.pdf` when visual steps or layouts change) in the same feature/PR so end-user documentation never drifts behind the app.
  - Keep `docs/code-manual.md` local-only (it is listed in `.gitignore` — never `git add -f` or push it).
- **Security:**
  - Never commit `.env` files (use `.env.example` for template variables).
