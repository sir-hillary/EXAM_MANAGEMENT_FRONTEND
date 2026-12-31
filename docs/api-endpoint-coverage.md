# Backend endpoint coverage

This is a work-in-progress inventory of the routes mounted in
`EXAM_MANAGEMENT_BACKEND/src/app.ts`. A route is **pending** until a working
screen invokes it; an API wrapper alone is not integration. Paths are absolute.

## Important backend blockers

- First-administrator provisioning is available only through the local,
  one-time backend CLI bootstrap. No public registration or administrator
  account-creation API exists. Canonical administration requires an active
  canonical account with the `admin` role.
- Canonical authentication returns the account's assigned role set. Legacy
  `student`-based pages are not part of the active routes.
- Guardian linked-learner discovery is available through
  `/api/identity/guardians/me/learners`; it uses canonical guardian identity
  and returns only active learner profiles with verified relationships.
- Teaching assignment history remains administrator-only. Teacher paper
  discovery is available through the effective-assignment-scoped
  `/api/assessments/assigned-papers` endpoint.
- Individual overall-result recalculation is registered at router
  initialization and uses the existing backend calculation service.
- The examination read middleware still denies teachers the examination and
  participating-class directories. The assigned-paper dashboard uses the
  assessment-specific directory instead and does not enumerate learner rosters.
- The administrator status listing remains administrator-only and does not
  expose teacher identity or accept a teacher filter.
- Canonical grading, report-card, term-performance, ranking, annual-rollover,
  notifications and exemption-calculation contracts are not available.

## Conventions and contracts

Canonical collection responses use `{data, meta: {page, limit, total,
total_pages}}`; individual responses use `{data}`. Mutations generally return
the updated resource. Errors are HTTP 400/401/403/404/409 and expose `error`;
the backend's global error handler does not currently return Zod issue details.
Canonical lists accept `page` and `limit` (maximum 100), with domain-specific
filters in the linked backend docs and `*.schemas.ts`. Request bodies are
defined by those same schemas; IDs in paths are UUIDs.

`Admin` means an active canonical administrator. `Assigned teacher` means the
specific effective class-subject assignment verified by the backend. `Own`
means an active canonical learner or a guardian with a verified relationship.
All canonical endpoints require authentication.

## Authentication

The login screen uses canonical accounts and assigned roles. Current-user
retrieval is verified against the backend on application startup. Logout clears
the frontend token; tokens are stateless and remain valid cryptographically
until expiry but the backend rejects them after the account is deactivated.
See `EXAM_MANAGEMENT_BACKEND/docs/authentication.md` for first-admin
provisioning. The auth and academic integration tests use isolated PostgreSQL
schemas; local interactive credentials are not used in automated tests.

| Method | Path | Purpose and request | Access | Status |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/login` | Email, password | Public, rate-limited | Integrated: `user_accounts`, bcrypt and canonical role set |
| GET | `/api/auth/me` | Current canonical account | Authenticated | Integrated: account and roles reloaded from database |
| POST | `/api/auth/change-password` | Current and new password | Authenticated | Integrated: canonical account bcrypt hash |
| — | Public registration/reset | — | Not mounted | Intentionally unavailable; bootstrap is a local CLI |
| — | Additional administrator creation | — | Not available | Requires a future authenticated, audited admin workflow |

## Canonical academic structure

All rows below are integrated in **Academic administration**, require an active
canonical administrator, and are subject to the authentication blocker above.
Live authenticated end-to-end testing (including persistence, authorization,
and server-side conflict handling) remains blocked. Automated UI tests use
mock responses. Full request shapes, filters, responses and transition
constraints are in `EXAM_MANAGEMENT_BACKEND/docs/academic-api.md`.

Lists and pickers use server-side pagination and search. Year and term lists
also filter by status; class lists filter by year, grade and active status;
learner lists filter by active status. Current placement is the newest history
record when its `ends_on` is null. The backend preserves prior placement
records; the interface refetches current placement and history after changes.
Closed years and terms are not editable or reopenable. Profile deactivation is
separate from login-account deactivation, and the backend has no profile
reactivation endpoint. Account actions require an existing linked account;
linking and relinking remain separate, pending identity workflows.

No annual rollover preview, validation or confirmation route exists in the
academic router; no rollover interface is simulated.

| Method | Full path | Purpose |
| --- | --- | --- |
| GET, POST | `/api/academic/years` | List/search/create years |
| GET, PATCH | `/api/academic/years/:id` | View/edit year |
| POST | `/api/academic/years/:id/activate` | Activate year |
| POST | `/api/academic/years/:id/close` | Close year |
| GET, POST | `/api/academic/years/:yearId/terms` | List/search/create terms |
| GET, PATCH | `/api/academic/terms/:id` | View/edit term |
| POST | `/api/academic/terms/:id/activate` | Activate term |
| POST | `/api/academic/terms/:id/close` | Close term |
| GET, POST | `/api/academic/divisions` | List/create divisions |
| GET, PATCH | `/api/academic/divisions/:id` | View/edit division |
| GET, POST | `/api/academic/divisions/:divisionId/grades` | List/create grades |
| GET, PATCH | `/api/academic/grades/:id` | View/edit grade |
| GET, POST | `/api/academic/classes` | List/filter/create classes |
| GET, PATCH | `/api/academic/classes/:id` | View/edit class |
| GET | `/api/academic/classes/:classId/learners` | Current class placements |
| GET, POST | `/api/academic/learners` | List/search/create learner profiles |
| GET, PATCH | `/api/academic/learners/:learnerId` | View/edit learner |
| POST | `/api/academic/learners/:learnerId/deactivate` | Deactivate learner |
| GET, POST | `/api/academic/learners/:learnerId/placements` | History/initial placement |
| POST | `/api/academic/learners/:learnerId/placements/transitions` | Transfer, promotion, repetition, completion or leaving |

## Canonical teaching

The administrator **Teaching & staff management** screen integrates the
canonical `/api/teaching` endpoints. It supports paginated teacher and subject
directories, profile/catalogue create and edit, profile/subject activation
state, filtered offerings, and assignment history/create/end/atomic replace.
Teacher and subject edits/deactivations preserve historical records. All
management routes require an active canonical administrator. Offering detail
also permits the currently assigned teacher, but the management UI is
administrator-only.

Lists use `page`/`limit` (maximum 100). Teacher/subject lists additionally
accept `search` and `is_active`; offering lists additionally accept
`academic_year_id`, `class_id`, and `subject_id`. The assignment-list routes
accept pagination; teacher history is filtered by teacher path. Contract
schemas and business constraints are in
`EXAM_MANAGEMENT_BACKEND/docs/teacher-subject-api.md` and
`src/modules/teaching/teaching.schemas.ts`.

| Method | Actual mounted path | Frontend API function | Screen/workflow | Authorization | Loading/error handling | Automated coverage |
| --- | --- | --- | --- | --- | --- | --- |
| GET | `/api/teaching/teachers` | `teachingApi.teachers` | Teacher directory, search/status/page; account link displayed separately from profile status | Active canonical admin | Query loading, empty/error state, retry via query refresh | `teaching.test.js`; `teaching.ui.test.jsx` |
| POST | `/api/teaching/teachers` | `teachingApi.createTeacher` | Add teacher profile; optional existing teacher-account UUID link | Active canonical admin | Zod form errors, backend error in dialog and toast | `teaching.test.js`; `teaching.ui.test.jsx` |
| GET | `/api/teaching/teachers/:teacherId` | `teachingApi.teacher` | Teacher profile details | Active canonical admin | Detail loading/error state | `teaching.test.js`; `teaching.ui.test.jsx` |
| PATCH | `/api/teaching/teachers/:teacherId` | `teachingApi.updateTeacher` | Edit profile/reactivate profile | Active canonical admin | Form validation, backend error and toast | `teaching.test.js`; `teaching.ui.test.jsx` |
| POST | `/api/teaching/teachers/:teacherId/deactivate` | `teachingApi.deactivateTeacher` | Confirm teacher-profile deactivation | Active canonical admin | Confirmation, pending state, error and toast | `teaching.test.js`; `teaching.ui.test.jsx` |
| GET | `/api/teaching/teachers/:teacherId/assignments` | `teachingApi.teacherAssignments` | Teacher detail assignment history, with pagination | Active canonical admin | Query loading/error/empty state | `teaching.test.js`; `teaching.ui.test.jsx` |
| GET | `/api/teaching/subjects` | `teachingApi.subjects` | Subject directory, search/status/page; also subject selectors | Active canonical admin | Query loading, empty/error state | `teaching.test.js`; `teaching.ui.test.jsx` |
| POST | `/api/teaching/subjects` | `teachingApi.createSubject` | Create subject | Active canonical admin | Zod form errors, backend error and toast | `teaching.test.js`; `teaching.ui.test.jsx` |
| GET | `/api/teaching/subjects/:subjectId` | `teachingApi.subject` | Subject detail | Active canonical admin | Detail loading/error state | `teaching.test.js`; `teaching.ui.test.jsx` |
| PATCH | `/api/teaching/subjects/:subjectId` | `teachingApi.updateSubject` | Edit/reactivate subject | Active canonical admin | Form validation, backend error and toast | `teaching.test.js`; `teaching.ui.test.jsx` |
| POST | `/api/teaching/subjects/:subjectId/deactivate` | `teachingApi.deactivateSubject` | Confirm subject deactivation | Active canonical admin | Confirmation, pending state, error and toast | `teaching.test.js` |
| GET | `/api/teaching/offerings` | `teachingApi.offerings` | Offering list/search/filter by year, class, subject | Active canonical admin | Query loading, empty/error state and pagination | `teaching.test.js`; `teaching.ui.test.jsx` |
| POST | `/api/teaching/offerings` | `teachingApi.createOffering` | Create offering with year-scoped active class and active subject selectors | Active canonical admin | Form validation, backend errors and toast | `teaching.test.js`; `teaching.ui.test.jsx` |
| GET | `/api/teaching/offerings/:offeringId` | `teachingApi.offering` | Offering details before managing its assignment history | Admin or currently assigned teacher | Detail loading/error state | `teaching.test.js`; `teaching.ui.test.jsx` |
| PATCH | `/api/teaching/offerings/:offeringId` | `teachingApi.updateOffering` | Reactivate an offering | Active canonical admin | Pending state, backend error and toast | `teaching.test.js`; `teaching.ui.test.jsx` |
| POST | `/api/teaching/offerings/:offeringId/deactivate` | `teachingApi.deactivateOffering` | Confirm offering deactivation | Active canonical admin | Confirmation, pending state, error and toast | `teaching.test.js`; `teaching.ui.test.jsx` |
| GET | `/api/teaching/offerings/:offeringId/assignments` | `teachingApi.offeringAssignments` | Offering assignment history and filters | Active canonical admin | Query loading/error/empty state and pagination | `teaching.test.js`; `teaching.ui.test.jsx` |
| POST | `/api/teaching/offerings/:offeringId/assignments` | `teachingApi.createAssignment` | Assign active teacher profile to exact offering | Active canonical admin | Zod date/required-field checks, backend overlap error and toast | `teaching.test.js`; `teaching.ui.test.jsx` |
| POST | `/api/teaching/offerings/:offeringId/assignments/:assignmentId/end` | `teachingApi.endAssignment` | End assignment with effective date and reason | Active canonical admin | Confirmation form, backend date errors and toast | `teaching.test.js`; `teaching.ui.test.jsx` |
| POST | `/api/teaching/offerings/:offeringId/assignments/:assignmentId/replace` | `teachingApi.replaceAssignment` | Atomic assignment replacement with effective date and reason | Active canonical admin | Confirmation form, backend overlap/date errors and toast | `teaching.test.js`; `teaching.ui.test.jsx` |

The assignment list API returns class, subject and year UUIDs, not their names.
Teacher profile history displays those references; the offering workflow
displays the names supplied by offering detail. The teacher API exposes a
linked account UUID but not linked account active status or an account lookup
route. The interface therefore labels account status as unavailable instead
of inferring it from the teacher profile.

Automated tests use mocked API responses. No authenticated live backend
verification was performed for this phase.

## Canonical identity

Pending integration except where noted. All routes require admin unless otherwise shown. See
`EXAM_MANAGEMENT_BACKEND/docs/identity-api.md` for filters and request bodies;
relationship and account actions require an audit reason.

| Method | Full path | Purpose and access |
| --- | --- | --- |
| GET | `/api/identity/learners/me` | Own learner profile; learner; integrated in My results |
| GET | `/api/identity/guardians/me` | Own guardian profile; guardian; My results header |
| GET | `/api/identity/guardians/me/learners` | `learnerPortalApi.guardianLearners`; authorized linked-learner selector in My results |
| GET | `/api/identity/learners` | List learner account links |
| GET | `/api/identity/learners/:learnerId` | Learner detail and account state; admin or own; integrated in academic administration |
| POST | `/api/identity/learners/:learnerId/account/link` | Link learner account |
| POST | `/api/identity/learners/:learnerId/account/relink` | Replace account link |
| POST | `/api/identity/learners/:learnerId/account/activate` | Activate linked account with reason; integrated in academic administration |
| POST | `/api/identity/learners/:learnerId/account/deactivate` | Deactivate linked account with reason; integrated in academic administration |
| POST | `/api/identity/learners/:learnerId/account/revoke` | Revoke account link |
| GET | `/api/identity/guardians` | List guardian accounts |
| GET | `/api/identity/guardians/:guardianId` | Guardian detail |
| POST | `/api/identity/guardians/:guardianId/account/link` | Link account |
| POST | `/api/identity/guardians/:guardianId/account/relink` | Replace account link |
| POST | `/api/identity/guardians/:guardianId/account/activate` | Activate account |
| POST | `/api/identity/guardians/:guardianId/account/deactivate` | Deactivate account |
| GET, POST | `/api/identity/relationships` | List/create relationships |
| GET | `/api/identity/relationships/:relationshipId` | Relationship detail |
| POST | `/api/identity/relationships/:relationshipId/verify` | Verify |
| POST | `/api/identity/relationships/:relationshipId/reject` | Reject |
| POST | `/api/identity/relationships/:relationshipId/revoke` | Revoke |

## Examinations

The administrator workflows are mounted at `/examinations` and
`/examinations/:examinationId`. The frontend uses the canonical
`/api/examinations` router, not the legacy `/api/exams` contract. All screens
are protected by the administrator role; backend authorization remains
authoritative. Assigned teachers may read some exact class-subject/paper
resources, but those read routes are not exposed in the administrator module.

| Method | Mounted backend route | Frontend function | Connected workflow | Authorization and error handling | Tests |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/examinations` | `examinationsApi.list` | Directory search, year/term/status filters, pagination; same-term periods for weight creation; examination selector in Result Review | Admin for directory; backend read middleware denies teacher directory access. Axios errors are shown in the page. | `examinations.test.js`; `examinations.ui.test.jsx` |
| POST | `/api/examinations` | `examinationsApi.create` | Create draft using academic year, term, title and optional dates | Admin; Zod form validation, term-boundary checks, backend error in dialog | `examinations.test.js`; `examinations.ui.test.jsx` |
| GET | `/api/examinations/:examinationId` | `examinationsApi.get` | Examination detail/overview | Admin screen (backend also permits a matching assigned teacher for a specific examination); query errors are shown with a return action | `examinations.test.js`; `examinations.ui.test.jsx` |
| PATCH | `/api/examinations/:examinationId` | `examinationsApi.update` | Edit title and dates | Admin; hidden for closed examinations; backend enforces dependent-history and date restrictions | `examinations.test.js`; `examinations.ui.test.jsx` |
| POST | `/api/examinations/:examinationId/activate` | `examinationsApi.activate` | Confirmed DRAFT → ACTIVE transition | Admin; only shown for DRAFT; backend response drives refreshed state | `examinations.test.js`; `examinations.ui.test.jsx` |
| POST | `/api/examinations/:examinationId/close` | `examinationsApi.close` | Confirmed ACTIVE → CLOSED transition | Admin; only shown for ACTIVE; closed examinations cannot be reopened | `examinations.test.js`; `examinations.ui.test.jsx` |
| GET | `/api/examinations/:examinationId/classes` | `examinationsApi.classes` | Paginated participating-class list and weight-period discovery; class selector in Result Review | Admin in this UI; teacher access is denied without an exact class | `examinations.test.js`; `examinations.ui.test.jsx` |
| POST | `/api/examinations/:examinationId/classes` | `examinationsApi.addClass` | Add an active class in the examination year; UI also verifies the shared division | Admin; duplicate, inactive and year errors are surfaced from the backend | `examinations.test.js`; `examinations.ui.test.jsx` |
| DELETE | `/api/examinations/:examinationId/classes/:classId` | `examinationsApi.removeClass` | Remove participating class after confirmation | Admin; hidden for closed exams; backend rejects dependent subjects, rosters or results | `examinations.test.js`; `examinations.ui.test.jsx` |
| GET | `/api/examinations/:examinationId/classes/:classId/subjects` | `examinationsApi.subjects` | Class-specific configured subjects and same-term weight-period lookup; subject selector in Result Review | Admin screen; backend allows assigned-teacher reads but its list may include other subjects in that class, so not exposed for teachers | `examinations.test.js`; `examinations.ui.test.jsx` |
| POST | `/api/examinations/:examinationId/classes/:classId/subjects` | `examinationsApi.addSubject` | Configure an active class-subject offering for the examination year | Admin; picker scopes to the exact class/year; backend validation errors are shown | `examinations.test.js`; `examinations.ui.test.jsx` |
| GET | `/api/examinations/:examinationId/classes/:classId/subjects/:subjectId/papers` | `examinationsApi.papers` | View and search configured papers | Admin screen; exact assigned-teacher reads exist but are not exposed here | `examinations.test.js`; `examinations.ui.test.jsx` |
| POST | `/api/examinations/:examinationId/classes/:classId/subjects/:subjectId/papers` | `examinationsApi.createPaper` | Add a paper with code, title, positive maximum marks and display order | Admin; schema validation plus backend duplicate/history errors | `examinations.test.js`; `examinations.ui.test.jsx` |
| PATCH | `/api/examinations/:examinationId/classes/:classId/subjects/:subjectId/papers/:paperId` | `examinationsApi.updatePaper` | Edit paper configuration | Admin; backend rejects changes after assessment history; no delete route exists | `examinations.test.js`; `examinations.ui.test.jsx` |
| GET | `/api/examinations/:examinationId/weights` | `examinationsApi.weights` | List scheme version, status and effective dates | Admin only; backend list omits allocation rows/percentages, disclosed in the UI | `examinations.test.js`; `examinations.ui.test.jsx` |
| POST | `/api/examinations/:examinationId/weights` | `examinationsApi.createWeightScheme` | Create a finalized version after explicitly selecting same-term exam periods and entering weights | Admin; unique periods and exact 100% are checked in the UI; future effective date and immutable finalization are enforced by the backend | `examinations.test.js`; `examinations.ui.test.jsx` |
| GET | `/api/examinations/:examinationId/classes/:classId/rosters` | `examinationsApi.rosters` | Searchable paginated roster and correction audit display | Admin only; errors shown inline | `examinations.test.js`; `examinations.ui.test.jsx` |
| POST | `/api/examinations/:examinationId/classes/:classId/rosters/initialize` | `examinationsApi.initializeRoster` | Confirmed initialization from backend historical-placement eligibility | Admin only; backend determines membership; existing rows are preserved | `examinations.test.js`; `examinations.ui.test.jsx` |
| PATCH | `/api/examinations/:examinationId/classes/:classId/rosters/:rosterId` | `examinationsApi.correctRoster` | Correct learner/placement in a draft roster and submit an audit reason | Admin only; UI limits to DRAFT and backend enforces valid placement/history rules | `examinations.test.js`; `examinations.ui.test.jsx` |
| POST | `/api/examinations/:examinationId/classes/:classId/rosters` | Not exposed | Backend can add a roster entry, but its request schema has no caller-supplied audit reason; the controller supplies a generic reason | Intentionally not connected so administrators cannot submit an unaudited/generic-reason correction | Contract gap documented; no frontend integration test |

Configuration delete endpoints for examination subjects and papers, weight
allocation reads/edits, and reason-bearing direct roster additions do not exist.
The backend's class-add service enforces active status and matching academic
year but does not enforce division equality; the frontend additionally filters
and verifies the selected class division against current participants. The
weight list query returns scheme metadata only, not saved allocation details.
See `EXAM_MANAGEMENT_BACKEND/docs/examination-api.md` and
`src/modules/examinations/examination.schemas.ts` for authoritative contracts.

## Assessments

The administrator monitor is `/assessment-management`. Teacher paper entry
uses `/assessments` to discover current assigned papers and
`/assessments/examinations/:examinationId/classes/:classId/subjects/:subjectId/papers/:paperId`
for the exact paper. In `subjectId`, the backend expects the
`examination_subjects.id`. All learner and paper data is fetched from the
scoped backend routes; the UI does not derive roster membership or result
calculations.

| Method | Mounted route | Frontend function | Connected screen/workflow | Authorization and error handling | Tests |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/assessments/assigned-papers` | `assessmentsApi.assignedPapers`; My assessments | Teacher directory filtered by search/status on the returned page; direct links into paper entry | Active canonical teacher; server returns only effective exact class-subject assignments, paginated and without roster data. Loading, retry/error, empty, submitted and reopened states. | `assessments.test.js`; `assessments.ui.test.jsx`; backend `assessment.integration.test.ts` |
| GET | `/api/assessments` | `assessmentsApi.schoolPapers` | Administrator status list; server filters by examination, class, status; subject filter is limited to the returned page | Active canonical admin; query errors include backend message and retry. Teacher discovery uses the separate assigned-paper endpoint. | `assessments.test.js`; `assessments.ui.test.jsx` |
| GET | `/api/assessments/examinations/:examinationId/classes/:classId/subjects/:subjectId/papers/:paperId/roster` | `assessmentsApi.roster` | Direct paper workspace; paginated roster plus current drafts, marks, outcomes and learner identity | Active admin or currently assigned teacher for the exact paper; errors are shown with retry. | `assessments.test.js`; `assessments.ui.test.jsx` |
| POST | `/api/assessments/examinations/:examinationId/classes/:classId/subjects/:subjectId/papers/:paperId/learners/:learnerId` | `assessmentsApi.saveDraft` | Save one learner assessment | Currently assigned teacher; outcome/maximum validation errors remain visible and preserve the local draft. | `assessments.test.js`; `assessments.ui.test.jsx` |
| POST | `/api/assessments/examinations/:examinationId/classes/:classId/subjects/:subjectId/papers/:paperId/batch` | `assessmentsApi.saveBatch` | Atomic save of all changed learner drafts, including edits retained while paging the roster | Currently assigned teacher; backend batch error is retained and mapped to an admission number/name when the learner is in the loaded roster page. | `assessments.test.js`; `assessments.ui.test.jsx` |
| POST | `/api/assessments/examinations/:examinationId/classes/:classId/subjects/:subjectId/papers/:paperId/submit` | `assessmentsApi.submitPaper` | Confirmed paper submission with backend roster/resolved/unresolved counts | Currently assigned teacher; backend completeness/conflict errors remain visible and changes are not cleared. | `assessments.test.js`; `assessments.ui.test.jsx` |
| GET | `/api/assessments/examinations/:examinationId/classes/:classId/papers/:paperId/status` | `assessmentsApi.status` | Paper header, completion counts, submission lock and reopened state | Active admin or currently assigned teacher; request errors are shown on the paper page. | `assessments.test.js`; `assessments.ui.test.jsx` |
| POST | `/api/assessments/examinations/:examinationId/classes/:classId/papers/:paperId/reopen` | `assessmentsApi.reopenPaper` | Admin confirmation dialog requiring a reason | Active canonical admin; validation and backend conflicts remain in the dialog; success refreshes status and list. | `assessments.test.js`; `assessments.ui.test.jsx` |
| GET | `/api/assessments/examinations/:examinationId/classes/:classId/papers/:paperId/history` | `assessmentsApi.submissionHistory` | Read-only submission/reopening event history in admin monitor | Active canonical admin; actor account ID, event time and reason are displayed as returned; history errors are shown. | `assessments.test.js`; `assessments.ui.test.jsx` |
| GET | `/api/assessments/examinations/:examinationId/classes/:classId/papers/:paperId/learners/:learnerId/history` | `assessmentsApi.assessmentHistory` | Read-only learner assessment change history in paper workspace | Active admin or currently assigned teacher; query errors are shown. Actor identity is an ID in the current response. | `assessments.test.js`; `assessments.ui.test.jsx` |

The assigned-paper list, school-wide list, roster, and learner assessment-history
list accept `page`/`limit` (default 1/20, maximum 100); submission-event history
is an unpaginated list. The school-wide status list additionally accepts
`examinationId`, `classId`, and `status` (`DRAFT`, `SUBMITTED`, `REOPENED`).
Assessment outcome rules and maximum marks are validated against the
configured paper. `ABSENT` is sent as zero; `NOT_ASSESSED` requires a reason
and has no substitute mark; `INCOMPLETE` requires an explanation and remains
unresolved. No official result calculation is performed in the frontend.

The assessment history endpoint exposes assessment change snapshots but no
separate `result_record_versions` read endpoint. Submission history returns
actor IDs rather than display names. Subject filtering in the administrator
screen applies to the current backend page because the endpoint does not take
a subject filter.

## Calculations and publication

The administrator Result review screen now selects an examination, participating
class, and subject; inspects backend readiness and source assessments; calculates
and reviews subject/overall results; and performs the per-record lifecycle.
Assigned teachers have a read-only subject view opened from an administrator-
shared scoped link. My results shows only the authenticated learner's published
results; guardians select only learners returned by the canonical linked-learner
directory, which is independently enforced by the backend.
See `EXAM_MANAGEMENT_BACKEND/docs/results-api.md` for exact schemas and
calculation semantics. Lists accept `page`/`limit`; mutation bodies are empty
except reopening, which requires `{reason}`. The frontend performs no marks,
percentage, grade, or ranking calculations. Examination dates/status are displayed separately from the
assignment-effective and paper-submission status; current backend assessment
authorization does not impose an examination date/status gate.

| Method and full path | Frontend wrapper and consumer | Role | Request/response, loading/error behavior, and automated coverage |
| --- | --- | --- | --- |
| GET `/api/results/examinations/:examinationId/classes/:classId/readiness` | `examinationResultsApi.readiness`; admin Result review | SCHOOL_ADMIN | `{data: readiness[]}` includes backend blockers, source snapshots, current version/status/stale; loading, retry, and API error states. `tests/results.ui.test.jsx` |
| POST `/api/results/examinations/:examinationId/classes/:classId/subjects/calculate` | `examinationResultsApi.calculateSubjects`; admin Result review | SCHOOL_ADMIN | Empty body; `{data: calculationState[]}`. Confirmation, pending guard, error display, refresh. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| POST `/api/results/examinations/:examinationId/classes/:classId/subjects/:subjectId/learners/:learnerId/calculate` | `examinationResultsApi.calculateSubject`; admin subject-row Recalculate | SCHOOL_ADMIN | Empty body; backend creates a new immutable version; UI refreshes response data. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| POST `/api/results/examinations/:examinationId/classes/:classId/overall/calculate` | `examinationResultsApi.calculateOverall`; admin Result review | SCHOOL_ADMIN | Empty body; class-wide result states. Confirm, pending guard, error display, refresh. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| POST `/api/results/examinations/:examinationId/classes/:classId/overall/learners/:learnerId/calculate` | `examinationResultsApi.calculateOverallLearner`; admin overall-result row Recalculate action | SCHOOL_ADMIN | Empty body; backend recalculates only the selected roster learner and returns the new calculation version. Confirmation, pending/error state and result refresh. `tests/result-review.test.js`, `tests/results.ui.test.jsx`, backend `assessment.integration.test.ts` |
| GET `/api/results/examinations/:examinationId/classes/:classId/subjects/:subjectId` | `examinationResultsApi.subjectResults`; admin/teacher Result review | SCHOOL_ADMIN; assigned TEACHER | Paginated `{data, meta}`. Admin sees rows and actions; teacher link is read-only and backend assignment-checked. Loading, retry and API errors. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| GET `/api/results/examinations/:examinationId/classes/:classId/overall` | `examinationResultsApi.overallResults`; admin Result review | SCHOOL_ADMIN | Paginated `{data, meta}` with marks, percentage, status, version and calculation timestamp when present. Loading, retry and API errors. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| GET `/api/results/examinations/:examinationId/classes/:classId/records/:resultId/history` | `examinationResultsApi.history(..., "history")`; admin/assigned teacher result details | SCHOOL_ADMIN; assigned TEACHER for assigned subject result | Paginated immutable calculation snapshots and source references. Teacher can inspect only calculation history. Loading, retry and API errors. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| POST `/api/results/examinations/:examinationId/classes/:classId/records/:resultId/submit` | `examinationResultsApi.transition(..., "submit")`; admin row action | SCHOOL_ADMIN | Empty body; backend event response. Confirmation and pending/error state; the UI first reads latest lifecycle history and blocks a reopened version until recalculated; backend rejects incomplete/stale/invalid transitions. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| POST `/api/results/examinations/:examinationId/classes/:classId/records/:resultId/approve` | `examinationResultsApi.transition(..., "approve")`; admin row action | SCHOOL_ADMIN | Empty body; only offered for complete, non-stale SUBMITTED rows; backend revalidates. Confirmation and API error state. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| POST `/api/results/examinations/:examinationId/classes/:classId/records/:resultId/publish` | `examinationResultsApi.transition(..., "publish")`; admin row action | SCHOOL_ADMIN | Empty body; only offered for current APPROVED rows. Confirmation warns that authorized learners/guardians can see it; success is stated only after backend confirmation. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| POST `/api/results/examinations/:examinationId/classes/:classId/records/:resultId/reopen` | `examinationResultsApi.transition(..., "reopen", reason)`; admin row action | SCHOOL_ADMIN | `{reason}` (trimmed, required, max 1000). Confirmation explains publication withdrawal, preserved versions, and fresh recalculation/approval. Backend errors remain visible. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| GET `/api/results/examinations/:examinationId/classes/:classId/records/:resultId/lifecycle` | `examinationResultsApi.history(..., "lifecycle")`; admin result history | SCHOOL_ADMIN | Paginated append-only events with actor ID, timestamp, reason and referenced snapshot. Teacher is not offered this endpoint. Loading, retry and API errors. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| GET `/api/results/learners/:learnerId/published` | `learnerPortalApi.published`; My results | LEARNER; backend also permits a guardian with active verified relationship | Paginated published/current results only; learner ID comes from the learner's own profile or the guardian's backend-authorized linked-learner list, never arbitrary input. Loading, retry and empty state. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| GET `/api/identity/learners/me` | `learnerPortalApi.me`; My results | LEARNER | Own canonical learner profile; its ID scopes the published-results request. Loading/error state. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| GET `/api/identity/guardians/me` | `learnerPortalApi.guardianMe`; My results header | PARENT/GUARDIAN | Own canonical guardian profile. Loading and authorization errors are shown. `tests/result-review.test.js`, `tests/results.ui.test.jsx` |
| GET `/api/identity/guardians/me/learners` | `learnerPortalApi.guardianLearners`; My results selector | PARENT/GUARDIAN | Paginated active learner profiles with active verified relationships only. Selector is populated solely from returned IDs; empty, loading, authorization-error, pagination, and relationship-change states are handled. `tests/result-review.test.js`, `tests/results.ui.test.jsx`; backend `identity.integration.test.ts` |

Result history displays only fields/snapshots returned by the API. The current
result APIs do not return grade labels/points or human-readable subject names in
result rows; none are synthesized in the frontend. Publication is a separate
action on each result record within the selected class; no class-wide publish
endpoint exists. The backend endpoint returns only complete, current,
non-stale published records and withdraws access when a result is reopened or
its sources become stale.

Publication remains per result record, not class-wide: partial publication and
mixed lifecycle states within a class are possible. Reopening one record
withdraws that record; reopening a subject result also withdraws that learner's
overall result while leaving other learners and classes unchanged.

The admin result scope and learner labels use these existing examination
endpoints; teacher review links skip the teacher-denied directory APIs and
request only the assigned subject-result endpoint:

| Method and full path | Frontend wrapper and consumer | Role | Request/response, loading/error behavior, and automated coverage |
| --- | --- | --- | --- |
| GET `/api/examinations` | `examinationsApi.list`; Result review examination picker | SCHOOL_ADMIN | Paginated list; picker displays loading/retry/error and page controls. `tests/examinations.test.js`, `tests/results.ui.test.jsx` |
| GET `/api/examinations/:examinationId/classes` | `examinationsApi.classes`; participating-class picker | SCHOOL_ADMIN | Paginated participating classes; picker displays loading/retry/error and page controls. `tests/examinations.test.js`, `tests/results.ui.test.jsx` |
| GET `/api/examinations/:examinationId/classes/:classId/subjects` | `examinationsApi.subjects`; class subject picker and readiness labels | SCHOOL_ADMIN | Paginated class-specific examination subjects; picker displays loading/retry/error. `tests/examinations.test.js`, `tests/results.ui.test.jsx` |
| GET `/api/examinations/:examinationId/classes/:classId/rosters` | `examinationsApi.rosters`; administrator learner labels in result/readiness rows | SCHOOL_ADMIN | Paginated roster loaded across pages; error is surfaced while results remain inspectable by learner ID. `tests/examinations.test.js`, `tests/results.ui.test.jsx` |

## Attendance (`/api/attendance`)

Implemented in `src/api/attendance.api.js` and `src/features/attendance/Attendance.jsx`.

| Backend route | Frontend exposure | Notes |
|---|---|---|
| `GET /classes` | Staff class selector | Uses Attendance class discovery with pagination and grade/division/academic-year context; legacy `/api/classes` is not used. |
| `GET /classes/:classId/learners` | Staff roster loading | Fetches all eligible learners for the register date across roster pages; placement-based membership is the source of truth. |
| `POST /registers` | Staff “Open a register” | Exact `{ class_id, attendance_date }` body; duplicate-safe response is selected. |
| `GET /registers` | Staff register list and filters | Supports page/limit, class, date range, and status filters. |
| `GET /registers/:registerId` | Staff register editor | Displays ordered records returned by the API. |
| `PUT /registers/:registerId/records` | Draft/reopened editor | Reconciles eligible roster learners with existing records, supports first-record insertion, validates all four statuses, and preserves existing records. |
| `POST /registers/:registerId/submit` | Staff submit action | Confirmation and pending-state protection; pending edits are saved successfully before submission. |
| `POST /registers/:registerId/reopen` | Admin only | Required reason and confirmation; enables correction/resubmission. |
| `GET /learners/me` | Learner attendance view | Date filters and API pagination metadata. |
| `GET /learners/:learnerId` | Guardian selected-learner attendance view and API method | Called only after the existing verified guardian relationship endpoint returns the selected learner. |
| `GET /guardians/me/learners` | API method only; not used for selection | The endpoint returns flat paginated attendance records, so the UI uses the existing verified identity relationship workflow for learner discovery. |

`EXCUSED` is supported with the required reason. Empty optional date filters are removed before requests. No live backend or browser testing is claimed here.

## Communications (`/api/communications`)

Implemented in `src/api/communications.api.js` and `src/features/communications/`. Class discovery reuses the canonical Attendance endpoint (`attendanceApi.listClasses`); the legacy `/api/classes` endpoint is not used.

| Backend route | Frontend exposure | Notes |
|---|---|---|
| `POST /announcements` | Communications “New announcement” | Admin schoolwide/class; teacher class-only for assigned classes (schoolwide hidden). |
| `GET /announcements` | Communications list | Server-scoped per role; status/class/date filters; manager rows include recipient counts. |
| `GET /announcements/:id` | Announcement detail modal | Recipient views are identity-stripped by the backend; targets/counts only for managers. |
| `PATCH /announcements/:id` | Edit dialog (draft/scheduled) | Targeting sent as audience+class_ids pair; published edits surface backend 409. |
| `DELETE /announcements/:id` | Delete confirmation (draft/scheduled) | Published/withdrawn deletions surface backend 409. |
| `POST /announcements/:id/publish` | Publish action (confirm) | Immediate draft publish; scheduled publish is backend-authoritative (409 before due); idempotent republish. |
| `POST /announcements/:id/withdraw` | Withdraw dialog (reason required) | Admin or creator teacher; published only. |
| `GET /announcements/:id/recipients` | Recipients dialog (manager only) | Paginated snapshot incl. delivered/read state and context learner/class IDs. |
| `GET /notifications` | Notification inbox | Own published/unexpired only; unread and UTC date filters; guardian contexts server-filtered to currently verified learners. |
| `GET /notifications/unread-count` | Sidebar badge + inbox header | Per recipient account; not queried for administrators. |
| `POST /notifications/:notificationId/read` | Inbox row open / mark read | Idempotent; preserves server `read_at`. |
| `POST /notifications/read-all` | “Mark all read” | Single backend update over visible unread rows; returns updated count. |

Tests: `tests/communications.test.js` (wrapper contract) and `tests/communications.ui.test.jsx` (admin/teacher creation, learner read-only view, guardian contexts, mark read/all, sidebar badge + admin hiding).

## Other mounted endpoints

The following legacy routes are **excluded from the active frontend routes**
because they use the old integer-ID/question-count schema, legacy account
model, or unsupported report/term rules. Legacy source files and their API
wrappers are retained where they are still referenced by unfinished screens;
they are not reachable through the rebuilt navigation and must not be treated
as canonical integrations. Their exact validation and response shapes are in
the corresponding `src/routes/*` backend files.

The active sidebar now exposes the canonical administrator academic,
teaching, and result-review screens plus learner published results. Old
`/teachers`, `/subjects`, and `/assignments` URLs redirect to their canonical
Teaching & staff tabs; `/classes` and `/students` redirect to academic
administration. Legacy exam entry, marks entry, report-card, fee, timetable,
and banner routes are not registered in the frontend router. Their business
capabilities remain pending canonical rebuild rather than being represented
by the old question-count or integer-ID pages.

Replaced legacy teacher/subject/assignment screens and qualification tabs were
removed. Obsolete admin/teacher/student dashboards and their legacy dashboard
hook were removed; canonical admins get the data-backed overview, learners go
to published results, teachers get an effective-assignment paper directory and
a read-only assigned-subject result screen, and guardians can select verified
linked learners for published results. Old API modules still referenced by
unfinished legacy source files were retained; package dependencies were not
removed because those source files continue to import them.

| Prefix | Methods and relative paths | Access |
| --- | --- | --- |
| `/api/classes` | GET `/`, `/:id`, `/:id/students`, `/:id/timetable`, `/:id/performance`, `/:id/term-report-cards`; PUT and DELETE `/:id/timetable/period`; PATCH `/:id/students/:studentId/archive` | Legacy admin/teacher |
| `/api/classes` | POST `/`; PUT, PATCH, DELETE `/:id`; PATCH `/:id/students/:studentId/unarchive`; DELETE `/:id/students/:studentId` | Legacy admin |
| `/api/students` | GET `/`, `/stats/gender` | Legacy admin/teacher |
| `/api/students` | GET `/:id`, `/:id/results`; GET `/:id/report-card`, `/:id/term-report-card` | Authenticated; report cards legacy admin/teacher/student |
| `/api/students` | POST `/`, `/:id/photo`; PUT, DELETE `/:id` | Legacy admin |
| `/api/teachers` | GET `/`, `/:id` | Legacy admin/teacher |
| `/api/teachers` | GET `/me` | Legacy teacher |
| `/api/teachers` | POST `/`, `/:id/photo`; PUT, DELETE `/:id`; PATCH `/:id/designation`, `/:id/deactivate`, `/:id/activate` | Legacy admin |
| `/api/subjects` | GET `/`, `/for-class`, `/:id` | Legacy admin/teacher |
| `/api/subjects` | POST `/`; PUT, PATCH, DELETE `/:id` | Legacy admin |
| `/api/exams` | GET `/`, `/:id`, `/:id/results`; POST `/`; PUT, PATCH, DELETE `/:id` | Legacy admin/teacher |
| `/api/results` | GET `/`, `/:id`, `/exam/:examId/summary`; POST `/`, `/bulk`; PATCH, DELETE `/:id` | Canonical admin gate plus legacy role checks |
| `/api/teacher-subjects` | GET `/`; POST `/`; DELETE `/:id` | Legacy admin/teacher for read; admin for writes |
| `/api/class-subjects` | GET `/`; POST `/`; PATCH, DELETE `/:id` | Legacy admin/teacher for read; admin for writes |
| `/api/exam-fees` | GET `/exam/:examId`; POST `/`, `/bulk` | Legacy admin/teacher for read; admin for writes; no canonical fee contract |
| `/api/dashboard` | GET `/stats`, `/teacher-stats` | Legacy admin, legacy teacher respectively; old schema |
| `/api/banners` | GET `/`; GET `/all`; POST `/`, `/reorder`; PATCH, DELETE `/:id` | Public active banners; other actions legacy admin; blocked locally because `banners` is absent from canonical schema |
| `/health` | GET | Public service health; excluded from user workflows |

### Browser session transport

Use the shared credentialed API client. Sign-in and GET /api/auth/me return
the user in data and a session-specific csrf_token. Only an opaque tab-sync
marker (ems.session) persists in localStorage. The browser owns the HttpOnly
cookie. Keep CSRF proofs in memory and out of URLs. POST /api/auth/logout
clears this browser's cookie. Logout-all and password changes revoke the
session generation. Keep signed storage uploads credential-free.

Use localhost for both local servers. Production needs HTTPS, a dedicated
school API hostname and the exact frontend ALLOWED_ORIGIN in the backend.

### Temporary access interruptions

Protected routes hide their contents during failed identity or permission
checks. After a transient error the recovery screen retries the read after
15 seconds or when connectivity returns. Access must be verified before
the workspace reopens. Protected caches and open drafts can be discarded.

For HTTP 429 the shared client normalizes Retry-After (seconds or HTTP date)
to retryAt in milliseconds. When cross-origin headers are unavailable, the
fallback is 60 seconds for access checks and 15 minutes for sign-in, invitation
acceptance and password changes. Expose Retry-After through API CORS to use
the precise remaining interval on a separate origin. Sign-in and activation
forms show a countdown and require manual resubmission. Mutations are never
automatically retried by the recovery screen.
