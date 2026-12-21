# CLAUDE.md: School Management System

Read this file at the start of every session. It holds the **rules and conventions**. Feature details live in **`docs/PRD.md`**.

## 1. Where things are
- **`docs/PRD.md`** is the spec:
  - §2 roles and permissions, §3 auth
  - §4 every screen, §5 screen inventory (IDs `P-/A-/T-/S-/X-`, routes, screenshot files)
  - §6 data model, §7 business rules (`BR-*`), §8 non-functional requirements
  - §9 build phases, §10 out of scope and open questions (`OQ-1`…`OQ-40`)
- **`PROJECT_OVERVIEW.md`** holds screen-by-screen notes taken from the designs.
- **`docs/reference/screenshots/`** holds the 78 design screenshots (git-ignored: never commit them). **`docs/design/screens/`** holds the HTML designs, the source of truth for the screens built so far. Both are reference only. Never move, rename or delete them.
- **Status:** Phase 0 (foundation) and the Phase 1 auth slice are built: staff and student login, student register, route protection, the three dashboards (static data), sign out, and My Profile / Update Password for every role. Academic: A-02 Class, A-03 Section and A-04 Shift (admin CRUD on the shared name + status building blocks), A-05/A-06 Class Setup and A-07/A-08 Subject (list, /new and /[id]/edit pages), A-13 Class Room (two-panel). Academic sessions (seeded; admin top-bar switcher; `getWorkingSession()`), A-09/A-10 Subject Assign (session-scoped, list + /new + /[id]/edit, with in-use guards on Class Setup and Subject), A-12 Time Schedule (two-panel, BR-A5 no-overlap). Students: A-33 Student Category (name + status page under Students ▸ Student Info; the admin Students menu follows PRD §4.1), A-53/A-54 Guardian (admin "Parent List" with search, and Parent Create / Edit with three photos) and T-17 (the teacher's read-only Parent List). Uploads: the shared `file` table, `lib/uploads.ts` and `GET /api/files/[id]` (PRD §6.1 Files, BR-G5), images and documents. Students: A-31 Student List (filters, keyword, delete), A-32 Student Create / Edit (login account in the same transaction, username, Default Password with a forced change at first login, documents, siblings), A-55 Student Details (`?tab=` tabs), T-02 / T-18 (the teacher's read-only list and details); students sign in with email or username; guardians, categories, classes, sections, shifts and Class Setup refuse to drop records with students. Staff: A-49 Department (two-panel, optional manager = a teacher account, `department.manager_user_id`); students have a required Department (form, list filter `?department=` and column, Profile tab; `student.department_id` is nullable in the database), and a department with staff or students can't be deleted. A-50 Designation (the shared name + status page; a designation with staff can't be deleted). A-47/A-48 Staff (OQ-23: every staff member is a teacher; `staff` + `staff_document`, one row per teacher user, keyed by the user id in `/admin/staff/[userId]/edit`; seeded teachers are listed without a row until their first save; login in the same transaction, Default Password with a forced change, Inactive ends sessions; delete guards; T-16 name, phone and date of birth read-only for a teacher with a staff row; inactive teachers are not offered as manager or in Subject Assign). Routines: A-14/A-15 and T-04/T-05 Class Routine (one page for admin and teacher, OQ-3: same rights; `class_routine` = one row per period with three unique clash indexes, BR-R1–BR-R3; weekly grid with drag-and-drop via dnd-kit, keyboard and "Move here" moves, Add/Edit modal, Add page for a day's periods; the teacher always comes from Subject Assign, OQ-18; an empty Room auto-assigns the first free room; guards on time slots, rooms, subjects, classes, sections, shifts, Class Setup, Subject Assign and staff), S-03 at `/dashboard/class-routine` (the student's own enrollment, Print Now, Pdf Download via html-to-image + jsPDF, `SCHOOL_INFO` in `lib/school.ts` until OQ-33). A-16/A-17 and T-06/T-07 Exam Routine (one page for admin and teacher, OQ-3; `exam_routine` = one row per class-section, exam type and date, `exam_routine_paper` = one row per paper with copies of its routine's keys, so five unique indexes enforce BR-R4 rules 1–5; list with a View modal and PDF, /new and /[id]/edit pages; guards on exam types, time slots, rooms, subjects, classes, sections, Class Setup and Subject Assign), S-05 at `/dashboard/exam-routine` (Filtering by exam type, Download PDF). S-03 and the exam routine share the printout header and footer (`components/shared/print-sheet.tsx`) and the PDF helper (`lib/pdf-download.ts`). Examination setup: the menus (admin Examination ▸ Type, Marks Grade, Exam Assign, Marks Register, Settings; teacher Examination ▸ Marks Register, and Reports ▸ Report ▸ Marksheet, Merit List, unavailable), A-18 Exam Type (the shared name + status page), A-19/A-20 Marks Grade (list with search + /new + /[id]/edit; whole-number percents, `point` Decimal; BR-E1 overlap check of Active grades inside a serializable save transaction, and a gap note on the list; `gradeForPercent()` ready for Results), A-25 Examination Settings (`setting` key `exam_pass_mark`, `getExamPassMark()`); the 3 exam types, the 7 grades and the pass mark 33 are base seed data (`prisma/seed-exam.ts`, insert-only). A-21/A-22 Exam Assign (admin only, session-scoped; `exam_assign` + `exam_assign_part`: one assign per exam type × section × subject with the subject's mark rows, OQ-15; Decimal total ≤ 1000 computed on the server; all or nothing, existing combinations named in a banner, BR-E2; list with Class / Section / Exam Type / Subject filters and keyword in the URL, /new and /[id]/edit; guards on exam types, subjects, classes, sections, Class Setup and Subject Assign), on the shared MultiSelect (`components/shared/multi-select.tsx`). A-23/A-24 and T-08/T-09 Marks Register (one page for admin and teacher, OQ-3, `teacherMarksScope()` for OQ-2; `marks_register` = one per exam assign, `marks_register_entry` = one per entered student, `marks_register_entry_part` = one per part mark, all Restrict; a row is complete, Absent or blank (not saved), BR-E3; totals computed in Decimal on the server; the edit form's `updated_at` refuses a save from an outdated copy; list with the Exam Assign filters and a View modal, /new and /[id]/edit; an assign with marks can't be deleted and its distribution is read-only). Results (BR-E4/E5, OQ-16 defaults: `buildMarksheet()` in `examination/results/rules.ts`, computed on every load, never stored; the floor(%) band rule): S-09 at `/dashboard/marksheet` (Filtering by exam type; shown once every subject of that exam has the student's entry, else "Result not published yet"; Download PDF on an A4 portrait page) and the A-55/T-18 Exam and Result tabs. S-02 My Subjects at `/dashboard/subjects` (read-only: the Active Subject Assign of the student's own class-section in the current session, Active subjects only, sorted by code numerically, no pagination; `getStudentClassSection()` in `features/students/enrollment.ts`, shared with S-05; "My subjects" in the student sidebar and the phone's More sheet). Homework (OQ-10, OQ-11; admins and teachers share every page, `teacherHomeworkScope()` for OQ-2): A-28 Question Group (the shared name + status page), A-29/A-30 Question List and Create / Edit (five types: Single Choice, Multiple Choice, True / False, Descriptive, File Submission; a used question keeps all but its status), A-26/A-27 and T-10/T-11 Homework (session-scoped; Documents or Quiz, a quiz's marks = the sum of its questions; a homework with submissions locks class, section, subject, type, marks and questions and can't be deleted; the editor's save locks the row `FOR UPDATE`), S-06 at `/dashboard/homework` and `/dashboard/homework/[id]` (one submission per student, `uq_submission_student`, until the end of the Submission Date in school time; choice answers auto-marked; correct options shown only after the deadline), and the Submissions page `/…/homework/[id]/submissions` (Documents marks inline, Quiz hand marks in the Answers modal, "Pending (n to mark)"; the loaded `updated_at` refuses a save from an outdated copy). Files: pdf/doc/docx/jpg/png ≤ 5 MB (`HOMEWORK_FILE_LIMIT`), served by `canViewFile` to admins, teachers, the class's students (an Active homework's document) and the submitter (their own files). Guards on classes, sections, subjects, Class Setup and Subject Assign; a student with submissions can't be deleted. Attendance (OQ-20, OQ-21, OQ-39; admins and teachers share every page with the same rights and any past date, `teacherAttendanceScope()` for OQ-2): `attendance` (daily) and `subject_attendance` store the session, class and section at save time, all Restrict; statuses P/L/A/F, Holiday (a whole class-section, daily only) and Leave (only on approved leave, BR-T5); `attendancePercent()` = (P + L + ½F) ÷ days without Holiday and Leave (BR-T6), daily only. A-37/T-03 Daily Attendance and A-38 Subject Attendance at `/…/attendance/daily` and `/…/attendance/subject` (statistics cards, filters in the URL, radio grid + note, one transaction of upserts), A-39/T-15 Daily Attendance Report at `/…/attendance/report` (Details View for a date, Short View month grid with %, Roll Number, Reset; Print and a PDF that fits the page width over several pages: `downloadSheetPdf(…, { fit: "width" })`), S-10 at `/dashboard/attendance` (the student's own Short / Details View, Print, Pdf Download), the A-55/T-18 Attendance tab and top card (working session). Guards: a class, section or subject with attendance can't be deleted; Subject Assign can't drop a subject with subject attendance in the session; a student with attendance can't be deleted. Leave (OQ-22: student leave only, teachers blocked; no Role field, role saved as STUDENT; `leave_type` + `leave_request` with its session, all Restrict; base seed "Student Sick Leave", "Emergency Leave" in `prisma/seed-leave.ts`): A-40 Leave Type (two-panel, Short Desc; a used type can't be deleted), A-41/A-42 the Request Log with /new and /[id]/edit (admin sets the status; Approved By set on Approved/Rejected, cleared on Pending, BR-L4), S-07/S-08 at `/dashboard/leave`, `/new`, `/[id]` (the student's own, current session, always Pending; edit/delete only while Pending, else read-only); days = calendar days, ≤ 60, counted on the server; no overlapping Pending/Approved request, checked after `SELECT … FOR UPDATE` on the student row (the request row first on edit); attachments PDF/JPG/PNG ≤ 5 MB (`LEAVE_FILE_LIMIT`), served only to admins and the requesting student; the A-55/T-18 Leave tab (read-only) and the top card's "<n> Leaves" (approved days). Approved leave in attendance (BR-T5): "On Leave" rows with a fifth radio Leave, pre-selected when nothing is saved; the saves accept Leave only on approved leave (after locking those students' rows); the attendance guard refuses a request edit or delete that takes approved leave away from a date with Leave attendance; Leave left out of the % and Total; legends add LV Leave. Menus: admin Leave ▸ Type, Request Log; the student's Leave and the phone's More ▸ Leave. A student with leave requests can't be deleted. Public website (OQ-30, OQ-33; PRD §4.2): the `(public)` layout (`PublicHeader` with the sticky nav and phone sheet, `PublicFooter`, `PageBanner`, back-to-top; links without a page, the theme toggle, the language and the newsletter are unavailable, never `#`), P-01 Home at `/` (hero slider without a library, stats, statement, study cards, Explore tabs, excellence, events, blog, gallery filter) and P-02 About at `/about` (8 placeholder Featured Teachers); every text, picture caption, event, post, teacher and contact detail is static in `features/website/content.ts` (contact details are placeholders from home.html; pictures are `PictureSlot` placeholders until a file is given under `public/website/`); "View website" in the admin top bar opens `/`. Online admission (OQ-8 partly: Pending / Approved / Rejected, approving creates no student): P-03 at `/online-admission` (`submitOnlineAdmission`, the only public mutation: honeypot, the shared Zod schema, at most 5 saved applications per IP hash per hour, BR-O1 checks of the session offered, Class Setup, shift and files; `ADM-{year}-{nnnn}` from `online_admission_counter`, never reused; files in `online_admission_file`, not the shared `file` table; IP stored only as HMAC-SHA256 with `BETTER_AUTH_SECRET`), A-35 at `/admin/online-admission` (every session; Class, Status and keyword filters; View page `/[id]`; Change status sets/clears Reviewed By; Delete removes the file rows, the application, then the stored files) and `GET /api/admission-files/[id]` (admins only; the headers of `lib/file-response.ts`). A class, section or shift with applications can't be deleted. Fees, parts 1–4 (admin only, but the student's own fees): the menu Finance ▸ Fees ▸ Group, Type, Master, Assign, Collect (no Due fees or Discount items); A-43 Fees Group at `/admin/fees/groups` (`fees_group`; Online Admission Fees = `is_online_admission_fee`, BR-F6, an "Admission" tag in the list) and A-44 Fees Type at `/admin/fees/types` (`fees_type`; optional Code trimmed, saved in upper case, letters/numbers/hyphens, ≤ 20, unique ignoring case, NULL for none); both two-panel like Leave Type, names BR-G1, Description ≤ 500; the 7 groups and 16 types are base seed data (`prisma/seed-fees.ts`, insert-only; a seed type whose code is taken is skipped); a group or type that a fees master (any session) uses can't be deleted. A-45/A-46 Fees Master at `/admin/fees/masters`, `/new`, `/[id]/edit` (session-scoped: the working session, another session's id is 404; `fees_master` unique per session, group and type, `uq_fees_master_session_group_type`, all Restrict; Search = the keyword inside the group or type name; Fine Type None / Percentage / Fixed, OQ-14: the server saves the fine fields from the fine type, a percentage fine = amount × % ÷ 100 rounded half up to the cent in integer cents, live and read-only in the form; amounts > 0, ≤ 99,999,999.99, 2 decimals; a new or changed group or type must be Active, a saved inactive one stays; no seed data). A-56/A-57 Fees Assign at `/admin/fees/assign`, `/new`, `/[id]/edit` (session-scoped; `fees_assign` = one per session, group and class-section, `uq_fees_assign_session_group_class_section`, with the optional Gender and Student Category filters saved; `student_fee` = one per student × fees master, `uq_student_fee_student_master`, the amount copied, discount / tax / paid 0, status UNPAID; all Restrict. A save = the ticked students × the ticked fees: adds the missing ones, skips a fee the student has from any assign, removes this assign's unticked fees unless one has payment history (any `fee_payment` row, active or reverted; then nothing is saved); every check inside the transaction, the assign row `FOR UPDATE`, the masters in share mode; choosing an existing group + class-section opens its Edit page; BR-F6: no Online Admission Fees group; the list's Students List modal; delete removes its fees, refused once one has payment history). The Fees Master lock: a fees master with student fees can't be deleted, and its group, type and amount can't change (the row `FOR UPDATE` in the save). Guards: a class, section, student category or fees group with fees assigns, and a student with fees, can't be deleted. Student fees (`features/fees/student-fees`, BR-F2–F4; tax 0 for now, OQ-13): an unpaid fee's fine is computed when shown, never stored on `student_fee` (after the due date in school time; Fixed = the fine amount, Percentage = `percentFine` of the student's amount); a paid fee shows its active payment's amount, discount, tax and saved fine (`lineOf`). Payable = Amount + Tax − Discount. `feeTotals`: Fees = Σ amount, Discount = Σ discount, Fine = the active payments' saved fines + today's fines of unpaid fees, Paid = Σ total_paid of active payments, Due = Σ (Payable + today's fine) of unpaid fees, so Fees − Discount + Tax + Fine = Paid + Due. The A-55/T-18 Fees tab (working session, read-only: Fees Overview tiles as "$1,575.00", the table by due date, 10 per page) and the top Due Fees card (Total Due, "Outstanding balance"); S-04 at `/dashboard/fees` (the session user's own fees in the current session: the Fees Overview, then the design's "Fees" card: Type, Due Date, "Amount ($) + Tax + Fine Amount" with the fine in red above 0, Amount, Status, Percentage, Fine Amount ($), Discount, Payable ($), Details = `paymentDetails()` with `paymentReference()` on hover, "—" while unpaid; no Action column, OQ-13; not enrolled → the message; the student's Fees link and the phone's More ▸ Fees). Fees Collect (OQ-12: full payments only, PARTIAL unused): A-58 at `/admin/fees/collect` (the Filtering card's Class, Section, Select Student and Name in the URL; the working session's students with fees, by name) and A-59 at `/admin/fees/collect/[studentId]` (the student card; Fees Details with ticks on unpaid fees and Revert on paid ones, `?q=`, 100 per page; the "Fees Collect" modal: Payment Date ≤ today in school time, Cash / Online Payment (Transaction ID) / Cheque (Cheque No), the lines from `previewFeesCollection` for that date). `collectFees` locks the ticked `student_fee` rows `FOR UPDATE` by id, requires each to be UNPAID with no active payment and the shown total (else STALE), adds one `fee_payment` per fee (amount, discount, tax, fine and total_paid copied) and sets the fee PAID; `revertFeePayment` sets reverted_at/by and the fee UNPAID. A payment is never deleted. Not built: receipts, online payment, the search's + Add. Money: `lib/money.ts` (typed text → whole cents, `centsToText` "120.00", `formatMoney` "1,200.00", `formatDollars` "$1,440.00", re-exported from `format.ts`, `centsOf` a saved Decimal). Fee reports (admin only, read-only, no pagination; one Prisma query each; totals in cents): the admin menu's Reports ▸ Report ▸ Due Fees, Fees Collection (after Finance); A-60 Due Fees at `/admin/reports/due-fees` (BR-F5: the working session's fees not PAID whose due date is before today in school time; Class, Section, Fees Type filters in the URL; Amount = Payable with today's fine as a red "+ 5.00"; Grand Total Due = Amount + Fine; A4 portrait PDF) and A-61 Fees Collection at `/admin/reports/fees-collection` (BR-F7: active payments, `reverted_at` NULL, From–To both included, any session; From/To default the 1st of this month to today, To ≥ From, ≤ 366 days, not after today; the saved fine and total_paid; "By payment method" table; A4 landscape PDF). The Class (Section) of both always comes from the fee's `fees_assign`, never the enrollment. Both use the shared `PrintableCard` (`components/shared/printable-card.tsx`, moved from attendance) through `features/reports/components/report-card.tsx`. The teacher's T-14 is not built. Promote Students (A-34, BR-P9; OQ-37 answered: rolls prefilled and unique, failed students not excluded, the admin decides; admin only): `/admin/students/promote` (Students ▸ Student Info ▸ Promote Students; From = the working session's class-section; Promote Session SAME = the working session, the enrollment's class, section and roll change now, or NEXT = the name + 1, a new enrollment with the shift copied, the old one unchanged, the session created in the transaction Active and never current, an inactive one refused; the choices in the URL; the list = Active students with an Active enrollment, by roll, with the guardian and the Final Exam's Pass / Fail / Pending, information only (`classResults()` in `examination/results/queries.ts`, the Marksheet's `buildMarksheet()`), NEXT leaves out students already enrolled there with a note; rolls prefilled, required, unique in the request and free in the target class-section, every row's message at once; rows paged in the browser (TablePagination's `onChange` callback mode); `promoteStudents` locks the students, then their enrollments, `FOR UPDATE` in id order, all or nothing, "The student list has changed. Search again and retry.", a P2002 or P2034 reruns the request once; attendance, marks, homework, leave and fees untouched, `is_current` never set). `student_promotion` = one row per student per promotion (from and to session, class, section, roll; result; promoted_by), all Restrict, never deleted: the A-55/T-18 Profile tab's Promotion History (newest first, every session); `studentClassSections()` in `students/enrollment.ts` (the current class-section and those left through SAME, with the roll) for the Result tab ("Final Exam: One (A)") and S-09 (the current class-section if it has marks for the type, else the latest one left that has). Continue in PRD §9 order.

## 2. DATABASE SAFETY (NON-NEGOTIABLE)
The database holds real data (students, teachers, marks, fees…). **Keeping it safe matters more than finishing any task.**

**Never run any of these.** Not to fix an error, not "just in dev", and not when a tool suggests it:
- `prisma migrate reset`
- `prisma db push` in any form, including `--force-reset` and `--accept-data-loss`. Every change goes through migrations.
- `npx auth migrate` (also `npx better-auth migrate` or `npx @better-auth/cli migrate`). It writes to the database directly. Use `generate`, then a Prisma migration.
- SQL `DROP DATABASE`, `DROP TABLE`, `DROP COLUMN`, `TRUNCATE`, or `DELETE`/`UPDATE` without a precise `WHERE`.
- Deleting the database, the MySQL data folder, `prisma/migrations/`, or any file inside it, including `migration_lock.toml`.
- `prisma migrate resolve`, or restoring a backup over the live database. Both change history or overwrite data, so ask first.

**Changes are additive only:**
- Add new tables, new nullable columns (or columns with a default), and new indexes, always through a **new** migration.
- **Never edit or delete an existing migration**, even one that looks wrong. Fix it forward with another migration.
- A migration touches only the tables the task is about. Data in every other table stays exactly as it is.
- Do not add `onDelete: Cascade` to an existing relation without asking.

**STOP and ask me first** if any of these happen:
- a migration needs a reset;
- Prisma reports **drift**;
- `migrate dev` asks to reset (answer **no**);
- the generated SQL contains `DROP`, a column rename, a type change that can truncate data, or a new `NOT NULL` column without a default on a table that has rows.

When asking, explain the risk in plain words and offer a safe alternative:
- **Rename** a column: add the new column → copy the data with `UPDATE` → switch the code → drop the old column later, only with my approval.
- **New required column:** add it as nullable → backfill → make it required in a later migration.
- **Drift:** report what differs and propose a baseline migration (`prisma migrate diff`). Never reset.

**Every schema change, in this order:**
1. Back up the database: `npm run db:backup` (mysqldump; see §4). Do not continue if the backup fails.
2. Edit `prisma/schema.prisma` (additive changes only).
3. Run `npx prisma migrate dev --create-only --name <what_changed>`, then **read the generated SQL**.
4. If the SQL is purely additive, apply it with `npx prisma migrate dev`. Then confirm with `npx prisma migrate status`.

**Seed scripts must be safe to rerun:**
- Use `upsert` on a unique key, with `update: {}` so existing rows are never changed.
- Never use `deleteMany`, truncate, or overwrite existing data. Never reset an existing user's password.
- Demo data goes in only when `SEED_DEMO=true`, and it is insert-only too.

**Other rules:**
- **Tests never use the dev database.** Integration and e2e tests use `DATABASE_URL` from `.env.test`, which points to a separate `school_test` database.
- **One-off data fixes:** show me the exact SQL or script and the number of affected rows, and wait for my yes.

## 3. Project summary
- **Product:** a school management system for one school.
  - Public website: home, about, online admission form.
  - Logins: a staff login (Admin + Teacher) and a student login.
  - Three dashboards. All academic data is organised by **academic session** (year).
- **Stack:**
  - Next.js (App Router, TypeScript strict), MySQL or MariaDB (dev: MariaDB 10.4 on XAMPP), **Prisma** (ORM and migrations, through `@prisma/adapter-mariadb`; OQ-36), **Better Auth** (sessions stored in the database)
  - Tailwind CSS + own UI primitives restyled to the designs, Zod, react-hook-form
  - Vitest + Playwright for tests. Package manager: **npm**.
- **Roles** are stored as `user.role`. Each user has exactly one role. The only public sign-up is **student self-registration** at `/register`, which always creates a student.

| Role | Created by | Login | Home | Can see |
|---|---|---|---|---|
| Admin | Seed (`admin1@school.test`, `admin2@school.test`); later Create Staff with Role = Admin | `/admin/login` (email) | `/admin/dashboard` | Everything in PRD §2.2 |
| Teacher | Seed (`teacher1@school.test`, `teacher2@school.test`); later Admin, via Create Staff with Role = Teacher | `/admin/login` (email) | `/teacher/dashboard` | Teacher screens T-01…T-16 (scope: OQ-2) |
| Student | Self-registration at `/register`; later also Admin, via Student Create | `/login` (email) | `/dashboard` | **Only their own records** |

- Wrong area → redirect to the user's **own dashboard**. `/` → `/login` (until the public website), `/admin` → `/admin/dashboard`, `/teacher` → `/teacher/dashboard`.
- **Better Auth rules:**
  - Config lives in `src/lib/auth.ts`: Prisma adapter, email + password, built-in rate limit on, `nextCookies` plugin last. Email verification is off (no email server yet).
  - `role` is an extra field users can never set themselves (`input: false`, default `"student"`). So are `phone` and `dateOfBirth`, which only the profile server action writes.
  - A `before` hook validates sign-in and sign-up bodies with the forms' Zod schemas. A session-create hook enforces the portal rule (`/login` students only, `/admin/login` admins and teachers only), so a refused sign-in leaves no session. It also lets `/change-password` start the same user's new session.
  - The public `/change-password` and `/update-user` routes are off (`disabledPaths`): profile changes go through `features/profile/actions.ts`, which calls `auth.api` (not covered by Better Auth's rate limit, so the action limits wrong current passwords per account).
  - Create Staff and Student Create make accounts in admin server actions (`lib/accounts.ts`: `prepareLogin` hashes with Better Auth's own hasher, `createLoginUser` writes the user and its credential), in the **same transaction** as the staff or student record. Create Staff always makes a teacher (OQ-23); admins come only from the seed.
- **Guardian** is a data record with no login. Live Class, Library, Chat, Accounts and the other undesigned modules are **out of scope** (PRD §10.1). Do not build them.

## 4. Common commands (Windows 11, PowerShell)
The npm scripts below are in `package.json`. Run each command on its own line; Windows PowerShell 5.1 has no `&&`.

| Task | Command |
|---|---|
| Install | `npm install` |
| Dev server (http://localhost:3000) | `npm run dev` |
| Production build / start | `npm run build`, then `npm run start` |
| Lint / format | `npm run lint` / `npm run format` |
| Typecheck | `npm run typecheck` (`prisma generate`, `next typegen`, then `tsc --noEmit`) |
| Unit tests (Vitest, `tests/unit`) | `npm test` |
| Integration tests (Vitest, `tests/integration`) | `npm run test:integration`. The real `school_test` database (refuses any other), each test inside a transaction that is always rolled back: unique indexes and foreign keys. |
| e2e tests (Playwright, `tests/e2e`) | `npm run test:e2e`. Loads `.env.test`, refuses any database but `school_test`, builds and starts its own server on port 3100, uses the installed Chrome. Specs that add or delete classes or sections (class-setup) run in the `chrome-after` project, after the others; subject-assign runs next (`chrome-last`), then students (`chrome-students`), then staff (`chrome-staff`), then class-routine (`chrome-routine`), then exam-routine (`chrome-exam-routine`), then exam-assign (`chrome-exam-assign`), then marks-register (`chrome-marks-register`), then student-subjects (`chrome-student-subjects`), then homework (`chrome-homework`), then homework-submissions (`chrome-homework-submissions`; it leaves its ZZ records behind, as submissions can't be deleted in the UI), then attendance (`chrome-attendance`; it leaves its ZZ records behind too, as attendance can't be deleted in the UI), then leave (`chrome-leave`; ZZ Student 1's approved request stays behind its Leave attendance, with the leave type it uses), then online-admission (`chrome-online-admission`; it deletes its applications, Class Setup, class and section through the UI, but the year's `online_admission_counter` row stays, as numbers are never reused). The website spec runs in `chrome` and only reads. The fees spec runs in `chrome` too: it adds and deletes only its own ZZ groups and types, and reads the seeded ones (`school_test` must have the fees seed). fees-masters runs after online-admission (`chrome-fees-masters`): it adds "ZZ Test Group", "ZZ Test Group 2", "ZZ Test Type" (ZZ-1), "ZZ Test Type 2" (ZZ-2) and fees masters in the sessions 2026 and 2025, and deletes them all through the UI (left-overs of a failed run first). fees-assign runs next (`chrome-fees-assign`): it makes its own class, section, Class Setup, department, designation, ZZ teacher, guardian and two ZZ students (named with the run id; they stay, like the other specs'), then "ZZ Fees Group", "ZZ Fee 1", "ZZ Fee 2", their fees masters and the assigns, and deletes the fees records through the UI (left-overs of a failed run first). fees-collect runs next (`chrome-fees-collect`): it makes its own class, section, Class Setup, department, designation, ZZ teacher, guardian, three ZZ students, "ZZ FC<run> Fees Group", three ZZ fees, their fees masters, an assign and payments (one reverted), all named with the run id (the names are in `fees-collect-data.ts`; the logins' password is `E2E_FC_PASSWORD`, set per run by the config); none of it is removed, as payments are never deleted (never name a group "ZZ Fees Group…": fees-assign checks that prefix is clean). fee-reports runs next (`chrome-fee-reports`): it only reads, the fees, payments and logins fees-collect left in the same run, so it can't run on its own. student-promotion runs last (`chrome-promote`): it makes its own classes, section, department, guardian and three ZZ students (named with the run id, Admission No `ZZPR-…`; they stay), promotes two into 2027 and removes those promotions, the 2027 enrollments and the 2027 session when it ends, and a failed run's left-overs first (`promote-cleanup.ts`: the only e2e write outside the UI, school_test only), as academic-session.spec expects only 2026 and 2025. |
| Back up database | `npm run db:backup` (writes `backups\<db>_<yyyyMMdd_HHmm>.sql`) |
| New migration (review first) | `npx prisma migrate dev --create-only --name add_leave_tables` |
| Apply migrations (dev) | `npx prisma migrate dev` |
| Migration status / drift check | `npx prisma migrate status` |
| Apply migrations (staging/prod) | `npx prisma migrate deploy`. Back up first and ask me first. |
| Regenerate Prisma client | `npx prisma generate` |
| Seed (safe to rerun) | `npm run db:seed` |
| Better Auth schema | `npx auth generate` (the CLI package is `auth`), then create a Prisma migration |

**Windows notes:**
- Paths with spaces need quotes, for example `"Admin Dashboard/Class.png"`.
- Never write a dump with `>` in PowerShell: it saves UTF-16 and the restore breaks. Use mysqldump's `--result-file` instead. Manual backup:
  `mysqldump -u <user> -p --single-transaction --routines --triggers --result-file="backups\school_$(Get-Date -Format yyyyMMdd_HHmm).sql" <db_name>`
- `npm run db:backup` uses `MYSQLDUMP_PATH` (XAMPP: `C:\xampp\mysql\bin\mysqldump.exe`), or `mysqldump` on PATH.
- Keep LF line endings (`.gitattributes`: `* text=auto eol=lf`).
- In Git Bash, `cd E:/school/sunrise-school`, not `/e/...`: with a lower-case drive letter every Vitest suite fails ("reading 'config'"). PowerShell is fine.

**Environment files:**
- `.env` holds local secrets and is never committed: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `SEED_ADMIN_PASSWORD`, `SEED_TEACHER_PASSWORD`, `MYSQLDUMP_PATH`, `UPLOAD_DIR` (`SMTP_*` comes with password reset).
- `UPLOAD_DIR` is where uploaded files are kept (default `uploads`, git-ignored, outside `public/`; never commit or hand-edit it). e2e uses `uploads-test` instead.
- `.env.example` is committed with placeholders only.
- `.env.test` points to the test database `school_test`, with `BETTER_AUTH_URL=http://localhost:3100` and its own seed passwords.

## 5. Folder structure
```
prisma/
  schema.prisma            # models PascalCase, @@map to snake_case tables (PRD §6 names)
  migrations/              # NEVER edit or delete (see §2)
  seed.ts                  # idempotent: skips existing emails, never updates a user
  seed-exam.ts             # examination base data (exam types, grades, pass mark), insert-only
  seed-fees.ts             # fees base data (7 fees groups, 16 fees types), insert-only
prisma.config.ts           # Prisma 7 config (schema, migrations, seed command)
playwright.config.ts       # e2e: .env.test, school_test only, own server on port 3100
src/
  app/
    (auth)/                # P-05 /login, P-06 /register, P-04 /admin/login (later X-01, X-02)
    (student)/             # layout.tsx = requireRole("student"); S-01 /dashboard (PRD §5.4)
    admin/                 # layout.tsx = requireRole("admin"); routes exactly as PRD §5.2
    teacher/               # layout.tsx = requireRole("teacher"); PRD §5.3
    api/auth/[...all]/     # Better Auth handler
    api/files/[id]/        # GET an uploaded file: session + canViewFile, nosniff, private cache
    api/admission-files/[id]/ # GET an online application's photo or document: admins only
    (public)/              # layout.tsx = PublicHeader + PublicFooter, no sign-in; P-01 /,
                           # P-02 /about, P-03 /online-admission
  components/
    ui/                    # primitives restyled to the designs (button, text-input, text-area,
                           # radio, badge, avatar, date-input (text + calendar picker; MonthInput for YYYY-MM),
                           # dialog = native <dialog> popup, sonner = toasts as in success-toast.html…)
    layout/                # DashboardShell, Sidebar, Topbar, UserMenu, PageHeader, Breadcrumb, nav-config
                           # + the public site's PublicHeader, PublicNav, PublicFooter,
                           # PageBanner, BackToTop, SocialIcons
    shared/                # FormField, Card, StatCard, Unavailable, DataTable (`dense` for wide
                           # tables; row selection, `isSelectable` per row), TablePagination,
                           # EmptyState, StatusPill, ConfirmDialog, TwoPanelPage, NameStatus*
                           # (any BR-G1 name + status page), TwoPanelManager + RecordFormCard
                           # (any two-panel page), RecordList + FormPage (list page with
                           # /new and /[id]/edit pages; FormPageCard for a form in several
                           # cards), RecordTable (a read-only list; `serialLabel={null}`,
                           # `empty`, `dense`), SearchBox (?q=),
                           # ImageField / FileField (photo or document upload),
                           # SearchableSelect (type-to-filter list), MultiSelect (chips,
                           # several ids; multi-select-options.ts its pure parts),
                           # ClassSectionSelect,
                           # print-sheet (SheetHeader, SheetFooter, SheetEmpty of the printouts),
                           # PrintableCard (a card with Print and PDF: screen, print and PDF copies;
                           # portrait or landscape)…,
                           # PictureSlot (a picture or its placeholder);
                           # later FilterBar
  features/<module>/       # auth, dashboard, profile, academic, academic-session, students, staff
                           # so far (students/students, /guardians, /categories: sub-features, same
                           # files; students/enrollment.ts: the student's class-section in a
                           # session, and studentClassSections(): those left through a SAME
                           # promotion; students/promotion (A-34: rules, schemas,
                           # queries, actions, components/); students/components: the details page shared by admin and
                           # teacher, details-tabs/ one server component per tab; staff/staff,
                           # staff/departments, staff/designations, staff/entities.ts,
                           # staff/teachers.ts: which teachers are offered; academic/student-subjects
                           # (S-02: rules, queries, components/); routines/entities.ts,
                           # routines/class-routine: rules, schemas, actions, queries, calendar.ts
                           # (grid and URL helpers), in-use.ts (its BR-G3 checks for the
                           # earlier pages), components/); routines/exam-routine: the
                           # same files without calendar.ts; examination/exam-types
                           # (in-use.ts: the exam type's BR-G3 check), /marks-grades,
                           # /settings, /exam-assign (rules, schemas, actions, queries,
                           # in-use.ts, components/), /marks-register (rules, schemas,
                           # actions, queries, components/), /results (rules: the
                           # marksheet, queries: S-09 and the details tabs,
                           # components/) (examination/entities.ts: their
                           # paths and nouns); homework (entities.ts: paths;
                           # rules.ts: marks, autoMark, evaluatedTotal, isOpen,
                           # locks; revalidate.ts; components/: the shared
                           # cells and summary card) /question-groups,
                           # /questions, /homework (in-use.ts: its BR-G3
                           # checks for the earlier pages), /student-homework
                           # (S-06), /submissions (marking);
                           # attendance (rules.ts: statuses, counts,
                           # attendancePercent, months; entities.ts;
                           # history.ts: Student Details' figures and
                           # records; in-use.ts: BR-G3; components/:
                           # the entry pages, DayGrid, status
                           # marks) /report (A-39),
                           # /student-attendance (S-10);
                           # leave (rules.ts: days, overlaps,
                           # decisions, uncoveredRanges;
                           # save.ts: row locks, overlap;
                           # on-leave.ts: approved leave in
                           # attendance + its guard; history.ts:
                           # Student Details) /types (A-40),
                           # /requests (A-41/A-42),
                           # /student-leave (S-07/S-08);
                           # website (content.ts: every static
                           # text, picture, event, post, teacher,
                           # contact detail; rules.ts: slider and
                           # gallery helpers; components/: the
                           # home and about sections);
                           # admission (rules.ts: messages,
                           # numbers, rate limit, sessions offered,
                           # list filter; schemas.ts: the P-03
                           # form; save.ts: IP hash, counter, file
                           # checks; in-use.ts: BR-G3 on classes,
                           # sections, shifts; components/: the
                           # form) /applications (A-35);
                           # fees (entities.ts: paths, nouns;
                           # rules.ts + schemas.ts: the shared
                           # Description) /groups (A-43),
                           # /types (A-44; rules.ts: the code
                           # rule), /masters (A-45/A-46; rules.ts:
                           # fine types, percentFine, the field
                           # readers, search; in-use.ts: the
                           # group and type BR-G3 checks),
                           # /assign (A-56/A-57; rules.ts:
                           # messages, isStudentShown,
                           # assignPlan, paidFeeIn,
                           # tickedTotal; in-use.ts: BR-G3
                           # on classes, sections, categories,
                           # groups, fees masters),
                           # /student-fees (rules.ts: fine,
                           # payable, due, status, payment
                           # lines, paymentDetails, totals;
                           # queries.ts: the Fees tab, the Due
                           # Fees card, S-04; components/:
                           # FeesOverview, the Student Details
                           # table, S-04's MyFeesCard),
                           # /collect (A-58/A-59; rules.ts:
                           # messages, the search URL;
                           # schemas.ts: the payment form;
                           # queries.ts: search, student card,
                           # fees details; actions.ts:
                           # preview, collect, revert;
                           # components/: filters, list,
                           # details, the payment modal);
                           # reports (entities.ts: paths;
                           # rules.ts: the class filter, "All";
                           # components/report-card.tsx: the
                           # sheet, SheetTable, SummaryTiles)
                           # /due-fees (A-60; rules.ts: isDueFee,
                           # the report and totals; schemas.ts:
                           # the URL filters; queries.ts),
                           # /fees-collection (A-61; rules.ts:
                           # the date-range rules, the report,
                           # the method totals; schemas.ts;
                           # queries.ts)
    actions.ts             # "use server" mutations
    queries.ts             # server-only reads ("server-only" import)
    schemas.ts             # Zod schemas shared by form and action
    rules.ts               # pure business rules (BR-*), unit-tested
    components/            # module-specific UI
  generated/prisma/        # Prisma client from `prisma generate`, git-ignored
  lib/                     # auth.ts, auth-client.ts, db.ts (Prisma singleton), permissions.ts
                           # (requireAreaRole, requireRole + the forced password change,
                           # teacher scopes, canViewFile), accounts.ts (a login user + its
                           # credential inside a transaction), account-status.ts (inactive,
                           # must change password, staff record; no "server-only": auth.ts
                           # loads it),
                           # file-type.ts (image and
                           # document type from the first bytes, size and per-save limits;
                           # shared by form and server),
                           # uploads.ts (store under random names in UPLOAD_DIR, remove,
                           # serve through /api/files/[id]), file-response.ts (the
                           # stored-file and short-text responses of both file
                           # routes), format.ts (dates, clock times), money.ts (whole cents, "1,200.00"), action-result.ts ({ ok } results),
                           # errors.ts (logActionError: no personal data), pagination.ts
                           # (?page=/?perPage=), record.ts (ids, status, messages of any record
                           # table), crud.ts (paging, delete with BR-G3 in-use checks),
                           # name-status.ts + name-status-crud.ts (BR-G1 schema, messages,
                           # CRUD), session.ts (getWorkingSession, the top bar's session list),
                           # school.ts (SCHOOL_INFO: the printouts' name, logo, address; OQ-33),
                           # pdf-download.ts (a printable block as an A4 PDF, landscape or portrait;
                           # fit: "width" goes on over several pages, cut between rows)
  proxy.ts                 # cookie-presence redirect only (the Next 16 name for middleware.ts)
tests/unit/                # Vitest
tests/integration/         # Vitest on school_test, rolled-back transactions
tests/e2e/                 # Playwright, school_test only
scripts/                   # db-backup.mjs, unpack-design.mjs
backups/                   # DB dumps, git-ignored
uploads/                   # UPLOAD_DIR: uploaded files, git-ignored (e2e: uploads-test/)
```

**Naming:**
- **Files and folders:** kebab-case (`class-routine-form.tsx`). Route folders match PRD §5 routes exactly.
- **Code:** components in PascalCase; functions and variables in camelCase; constants in `UPPER_SNAKE`.
- **Server actions:** verb + noun (`createClass`, `approveLeaveRequest`). Reads: `getX` / `listX`. Zod schemas: `createClassSchema`.
- **Prisma:** model `StudentEnrollment` maps to the table `student_enrollment`; field `admissionNo` maps to the column `admission_no`. Enum values in `UPPER_SNAKE` (`HALF_DAY`).
- **Page files** start with a comment naming the screen, e.g. `// A-02 Class: PRD §4.3`.
- **Migration names** describe the change in snake_case: `add_leave_request_table`.

## 6. Coding rules
**TypeScript**
- `strict: true` stays on. No `any` (use `unknown` and narrow it).
- No `@ts-ignore` or `@ts-expect-error`. Use `!` (non-null assertion) only with a comment explaining why.

**Server first**
- Pages are Server Components by default. Add `"use client"` only to components that need interactivity.

**Every mutation** (server action or route handler) follows the same steps:
1. Check the session and role with `requireRole(...)`.
2. Validate the input with the module's Zod schema.
3. Apply the business rules from `rules.ts` (PRD §7).
4. Write with Prisma, inside `prisma.$transaction` when there is more than one write.
5. Call `revalidatePath`.
6. Return `{ ok: true, data }` or `{ ok: false, error, fieldErrors }`. Never send stack traces or SQL to the client.

**Role checks on every protected route and API** (PRD §2.3, §3.6):
- Check in the area `layout.tsx` **and** in every page, server action and route handler. `proxy.ts` and hidden buttons are not security.
- Area layouts call `requireAreaRole(...)` (session and role only); pages, actions and route handlers call `requireRole(...)`. A layout is not rendered again between its pages, so a page-dependent redirect (the forced password change) in a layout loops forever.
- A student's ID always comes from the session, never from params, query or form data.
- Teacher scope goes through a single helper in `permissions.ts` (OQ-2), so it can be tightened in one place.

**Input validation**
- The same Zod schema runs on the client (react-hook-form) and on the server.
- Never trust ids, roles or session IDs sent by the client.
- Uploads: check the type by content and the size limit (BR-G5), and store them under random names.

**Session scoping**
- Session-scoped tables (PRD §6 `[S]`) always filter by `getWorkingSession()`. Admins use the session chosen in the top bar; teachers and students use the current session.

**Data types**
- Money is Prisma `Decimal`; never do float arithmetic on it.
- Dates are shown with `format.ts` ("05 Dec 2026", "5:12 AM").
- The week runs **Saturday → Friday**.

**Reusable components**
- Check `components/shared` before creating anything new. Every list uses `DataTable`, with server pagination (10 per page) and the "No Data Available" empty state.
- Every Class → Section dropdown uses `ClassSectionSelect`, which lists only sections linked in Class Setup.

**UI must match the screenshots**
- Before building a screen, **open its screenshot** (path in PRD §5) and its PRD §4 entry.
- Copy the labels, field order, required `*` marks, column order, button text and icons exactly.
- Colours come from the HTML design system (orange primary `#c2410c`, rounded cards, primary Submit buttons). A screenshot's purple is drawn in the primary colour.
- The only changes allowed are the known design errors listed in PRD §10.3.

**Unclear behaviour**
- If a screen or rule is unclear, check PRD §10.2. Use the stated default and tell me. Never invent behaviour.
- Do not build undesigned features or show menu items for them.

**Other**
- **Libraries:** add one only when it is clearly needed, and say why. Preferred: Recharts (charts), dnd-kit (timetable drag-and-drop), date-fns.
- **Never log** passwords, tokens or full personal records. Never put personal data in URLs.
- **Comments** explain *why*, not *what*. Keep functions small and name things clearly.

## 7. Error-fixing workflow
1. **Read the full error.** Include the first error, the whole stack trace and the file/line, not only the last line. Reproduce it.
2. **Find the root cause.** Read the code involved, the types, the query and the data. State the cause in one sentence before changing anything.
3. **Fix it properly at the cause** with the smallest correct change. Add or update a test that would have caught it.
4. **Verify.** Rerun the failing command, then `npm run lint`, `npm run typecheck` and `npm run build`.
5. If it is still failing after 2–3 real attempts, **stop and report** what you tried and what you found.

**Never do any of these to make an error go away:**
- add `@ts-ignore`, `any` or `eslint-disable`;
- loosen `tsconfig` or the ESLint rules;
- skip or delete tests, or change an expected value to match wrong output;
- write a `try/catch` that swallows the error, or comment out failing code;
- use `--force` or `--accept-data-loss`;
- reset, drop or delete data or migrations (see §2).

## 8. Definition of done
A task is done only when **all** of these are true:
- [ ] `npm run lint`, `npm run typecheck` and `npm run build` pass with zero errors and no new warnings.
- [ ] `npm test` passes. New business rules have unit tests.
- [ ] The feature was **tested in the browser as the right role**, using the seeded dev accounts. Another role was checked to be **blocked** (redirect or 403). For student screens, one student was checked to be unable to see another student's data.
- [ ] The screen matches its screenshot. Empty, loading, error and validation states work.
- [ ] Any schema change followed §2: backup taken, SQL reviewed, additive only, `migrate status` clean.
- [ ] PRD.md or PROJECT_OVERVIEW.md is updated if a decision changed or an OQ was answered.
- [ ] I got a short summary: what changed, how it was tested, and anything left open.

## 9. Git rules
- **Commits:** small and focused, one logical change each, with conventional messages (`feat: A-02 class CRUD`, `fix:`, `db:`, `chore:`). A schema change and its migration go in the same commit.
- **Branches:** one per phase or feature (`feat/phase-2-academic-setup`). Never commit directly to `main` once it exists.
- **Never commit** `.env`, `.env.*` (except `.env.example`), `backups/`, uploads, or any credentials. Check `git status` before every commit.
- **Ask before** `git push`, any force-push, rewriting history, `git reset --hard`, or `git clean`. `git clean` deletes untracked files, including the design screenshots if they are not committed.
- Commit only when I ask, or at the end of a finished, verified task.
