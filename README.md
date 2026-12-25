# Examination Management Frontend

## Local development

Requires Node.js 22+ and npm. From this directory:

```sh
npm ci
cp .env.example .env
npm run dev
```

The backend's development default is port 5000; `VITE_API_URL` must include
the `/api` prefix. Its development CORS configuration permits
`http://localhost:5173`, Vite's default origin. Configure a different backend
origin only when it is explicitly allowed by that backend. Never put secrets
in a `VITE_` variable.

Run `npm test`, `npm run lint`, and `npm run build` for local checks.

## Rebuild status

The rebuild is in progress. Administrator academic administration, teaching
and staff management, examination setup/configuration, result calculation and
lifecycle review, teacher read-only assigned-subject result review, and a
learner published-results screen use canonical endpoints. Legacy screens that
depend on older integer-ID, question-count or report-card contracts are not
canonical coverage. See
[API endpoint coverage](docs/api-endpoint-coverage.md) for route-level status
and backend limitations.

Guardian linked-learner discovery and teacher-self assignment discovery lack
suitable scoped list endpoints. Administrators can share scoped read-only
subject-result links with assigned teachers; backend assignment checks remain
authoritative. Guardian published-result access is supported by the backend
only when a verified learner relationship and learner ID are known, but this
frontend cannot safely select linked learners until a guardian-scoped listing
endpoint exists. Do not work around missing read endpoints by fabricating
accounts, roles or results.

The canonical administrator dashboard and learner published-results screen
remain active. Legacy teacher/student dashboards, question-count examination
screens and APIs, teacher-subject qualification pages, and old teacher/subject
management pages have been removed or replaced. Examination setup and marks
entry use configured paper maximums; question-count configuration is not part
of the canonical model. Teacher paper entry, draft saving and submission, plus
administrator assessment monitoring, history and reopening, use the canonical
assessment API. Teacher-assignment paper discovery remains unavailable because
the backend has no teacher-scoped paper-list endpoint; administrators can share
direct paper links, which the backend still authorizes. Guardian results,
canonical reports and timetable workflows remain pending; guardian results
remain blocked on linked-learner discovery.

Academic administration supports academic years, terms, divisions, grade
levels, classes, learner profiles, linked login account status, and placement
history and transitions. Searchable selectors page through server records.
Closing years or terms is irreversible; learner-profile deactivation has no
reactivation endpoint. annual rollover has no backend contract and is not implemented.

### First local administrator

Before signing in, bootstrap the first administrator against the backend's
local `ems_dev` database. Follow the secure, hidden-password-prompt steps in
[backend authentication setup](../EXAM_MANAGEMENT_BACKEND/docs/authentication.md).
The frontend has login only; administrator self-registration is not exposed.
Canonical passwords, account roles and current-user data are verified by the
backend.

## File naming

Use PascalCase for React components (`Spinner.jsx`), camelCase for utilities
(`gradeColors.js`) and a `use` prefix for hooks (`useTimetable.js`).
Keep feature folders in lower camelCase and API wrappers in `<feature>.api.js`.
Use `<feature>.ui.test.jsx` for UI tests and `<feature>.test.js` for unit tests.
Use lowercase hyphenated names for assets and documentation. Match import
paths to the exact filename casing so they work on Linux.
