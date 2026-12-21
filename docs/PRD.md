# Product Requirements Document: School Management System

| | |
|---|---|
| **Document** | PRD v1.2 (v1.1: Phase 1 decisions in 2.1, 3, 5 and OQ-1/OQ-24; v1.2: profile and password pages, 3.4, 3.5, 4.3–4.5, 5, 6) |
| **Date** | 2026-12-14 |
| **Status** | Draft for review. Open questions in Section 10.2 must be answered before the affected phases start. |
| **Main reference** | `PROJECT_OVERVIEW.md` (screen-by-screen notes from all 78 design screenshots). Section numbers like "Overview 2.4.3" point there. |
| **Stack** | Next.js (App Router, TypeScript), MySQL, Better Auth |
| **Roles** | Admin, Teacher, Student |

### How to read this document
- **Screen IDs** (`P-xx` public, `A-xx` admin, `T-xx` teacher, `S-xx` student, `X-xx` system) are used throughout and listed in the Screen Inventory (Section 5).
- **MUST / SHOULD / MAY** follow the usual meaning: MUST = required for the release, SHOULD = expected unless there is a good reason, MAY = optional.
- **(no design)** = the screen or element is needed but no screenshot exists. Its requirements are limited to what other screens depend on.
- **OQ-n** = an open question in Section 10.2. Any requirement tagged with an OQ is provisional until the question is answered.
- **"As designed"** means the behaviour is taken directly from the screenshots, even where it may need a product decision.

---

## 1. Product overview

### 1.1 Summary
A web-based School Management System for a single school. It has:
- a **public website** (home, about, online admission form),
- a **staff login** (Admin and Teacher) and a **student login**, and
- **three role-based dashboards** (Admin, Teacher, Student).

It covers academic setup, class and exam routines, attendance, examinations and results, homework, students and staff, online admission, leave and fees. All academic data is organised by **academic session** (year).

The designs come from a ready-made template, "NESTSCHOOL" v2.3.2. The website copy uses the name "Radar School" and printouts say "School Management System"; the final school name is OQ-33.

### 1.2 Problem
School administration, attendance, exam results, homework and fee tracking are often handled on paper or in disconnected spreadsheets. Teachers repeat the same entry work. Students and families have no single place to see routines, results, attendance and fees.

### 1.3 Goals
| # | Goal | How we will know |
|---|---|---|
| G1 | One system for school setup, students, staff, academics and fees | Every designed admin screen (Section 4.3) works end to end against MySQL |
| G2 | Fast daily work for teachers | A teacher can take attendance for a class-section, or enter marks for a subject, in one screen with one submit |
| G3 | Self-service for students | A student can see their subjects, routines, homework, marksheet, attendance and fees, and apply for leave, without asking the office |
| G4 | Secure role separation | Every route and every server action checks the user's role; students can only ever see their own records |
| G5 | Accurate results | Marks → grade → GPA → pass/fail follow the Marks Grade table and Exam Settings exactly (Section 7.6) |
| G6 | Public face and admissions | Parents can read about the school and submit an online admission application, which appears in the admin list |

### 1.4 Non-goals (for this release)
Guardian login, online payment gateway, live classes, library, chat/forums, accounting, multi-language, and every other menu item without a design. See Section 10.1.

### 1.5 Target users
| User | Who they are | Main needs | Device |
|---|---|---|---|
| **Admin** ("Super Admin" in the design) | School office / principal / IT person | Set up the school year, classes, subjects, staff, students and fees; approve leave; review admissions; see school-wide stats | Desktop |
| **Teacher** | Teaching staff (a staff record with role = Teacher) | Take attendance, enter marks, post homework, view and edit routines, run reports | Desktop, sometimes tablet |
| **Student** | Enrolled student (account created by Admin) | View own subjects, routines, homework, marksheet, attendance, fees; request leave | Phone and desktop |
| **Public visitor / parent** | Anyone, no login | Read about the school; submit online admission | Phone and desktop |

---

## 2. User roles and permissions

### 2.1 Roles
| Role | How the account is created | Logs in at | Lands on | Avatar |
|---|---|---|---|---|
| **Admin** | Seeded (`npm run db:seed`). Create Staff does not make admins (OQ-23, BR-P7). | Staff login `/admin/login` (P-04) | `/admin/dashboard` | Initials (design: "SA") |
| **Teacher** | Seeded, or created by Admin in Create Staff (A-48, built Dec 2026): every staff member is a teacher. | Staff login `/admin/login` (P-04) | `/teacher/dashboard` | Initials (design: "T") |
| **Student** | Registers at `/register` (P-06). Later also created by Admin in Student Create (A-32). | Student login `/login` (P-05) | `/dashboard` | Initials (design: "AB") |

- **Students may register themselves** at `/register`. Registration always creates a student: the browser can never set or change a role. Admin accounts come only from the seed; teacher accounts come from the seed or from Create Staff (A-48).
- A self-registered student has no Student record (class, roll, guardian) yet. How such accounts link to Student records is decided with the Student module.
- Each user has **exactly one role**. A user's role is stored on the auth user record.
- **Guardian** exists only as a **data record** linked to students (needed by Student Create, A-32). There is no guardian login in this release (OQ-7).
- The design's "Super Admin" label is treated as the Admin role. Whether a separate Super Admin level is needed is OQ-38.

### 2.2 Permissions matrix
Legend:
- **V** = view, **C** = create, **E** = edit, **D** = delete.
- **own** = only records that belong to the logged-in student.
- **—** = no access.
- Teacher permissions are **as designed**. Whether teachers are limited to their assigned classes and subjects is OQ-2; the matrix will be updated once that is answered.

| Area / entity | Admin | Teacher | Student | Screens |
|---|---|---|---|---|
| Dashboard stats & charts | V (all widgets) | V (subset, school-wide as designed; OQ-4) | V (own info, counts, events) | A-01, T-01, S-01 |
| Academic session (current session) | V, switch (C/E/D: no design, OQ-26) | V (fixed) | — | Top bar |
| Class, Section, Shift | V C E D | — | — | A-02–A-04 |
| Class Setup (class ↔ sections) | V C E D | — | — | A-05, A-06 |
| Subject | V C E D | — | V own (via Subject page) | A-07, A-08, S-02 |
| Subject Assign (subject + teacher per class-section) | V C E D | — | V own (subject + teacher names) | A-09, A-10, S-02 |
| Optional Subject Assign | V C E | — | — | A-11 |
| Time Schedule, Class Room | V C E D | — | — | A-12, A-13 |
| Class Routine | V C E D | V C E D (OQ-3: as the admin) | V own class-section, print/PDF | A-14, A-15, T-04, T-05, S-03 |
| Exam Routine | V C E D | V C E D (OQ-3: as the admin) | V own class-section, PDF | A-16, A-17, T-06, T-07, S-05 |
| Exam Type, Marks Grade, Exam Assign, Exam Settings | V C E D (Settings: V E) | — (exam type, grade names visible in dropdowns) | — | A-18–A-22, A-25 |
| Marks Register (enter marks) | V C E D | V C E D | — | A-23, A-24, T-08, T-09 |
| Marksheet | V (report, no admin design; OQ-20) | V (report) | V own | T-12, S-09 |
| Merit List | V (no admin design; OQ-20) | V | — | T-13 |
| Homework | V C E D | V C E D (OQ-10: as the admin) | V own class-section; submit once (OQ-10) | A-26, A-27, T-10, T-11, S-06 |
| Homework submissions (marks) | V E | V E (OQ-10: teachers mark) | V own submission and marks | Submissions (4.3) |
| Question Group, Question | V C E D | V C E D (OQ-11: as the admin) | — | A-28–A-30 |
| Student (profile, enrollment, login) | V C E D, Export, Promote | V (read-only list and details; every student until OQ-2), Export | V own info (dashboard) | A-31, A-32, A-34, A-55, T-02, T-18, S-01 |
| Student Category | V C E D | — | — | A-33 |
| Guardian | V C E D (A-53, A-54) | V (read-only list, T-17; every guardian until OQ-2) | V own guardian name + phone | A-32, A-53, A-54, T-17, S-01 |
| Online Admission application | V D, Change status (OQ-8) | — | — | A-35 (public C via P-03) |
| Admission Fees | V C E D | — | — | A-36 |
| Daily Attendance | V C E | V C E (any past date, OQ-21) | V own | A-37, T-03, S-10 |
| Subject Attendance | V C E | V C E (OQ-21: the admin's page, `/teacher/attendance/subject`) | — | A-38 |
| Attendance Report | V | V | V own | A-39, T-15, S-10 |
| Leave Type | V C E D | — | — (used in own leave form) | A-40 |
| Leave Request | V C E D, approve/reject | — (no Leave menu or pages; student leave only, OQ-6, OQ-22); V a student's Leave tab on T-18 | V C own; E D own while Pending | A-41, A-42, S-07, S-08 |
| Fees Group, Fees Type, Fees Master | V C E D | — | — | A-43–A-46 |
| Fees Assign | V C E D | — | — | A-56, A-57 |
| Fees Collect | V, collect payments, revert a payment (OQ-12; discounts 10.1) | — | — | A-58, A-59 |
| Student fees (my fees) | V (Student Details ▸ Fees, with payments) | V (Student Details ▸ Fees, read-only); Due Fees report | V own | A-55, T-18, T-14, S-04 |
| Due Fees, Fees Collection reports | V (read-only, print and PDF) | — (T-14 not built yet) | — | A-60, A-61 |
| Staff (incl. teacher accounts) | V C E D | — | — | A-47, A-48 |
| Department, Designation | V C E D | — | — | A-49, A-50 |
| Events (calendar, upcoming) | V (management: no design; OQ-29) | V | V | A-01, T-01, S-01 |
| Own profile & password | V E | V E | V E | A-51, A-52, T-16, S-11 |

### 2.3 Authorization rules (apply to every role)
1. Permissions are enforced **on the server** in every page, server action and route handler. Hiding a menu item or button is never the only protection.
2. A **student's identity comes from the session**, never from the URL, query string or form. No student request can read or change another student's data.
3. A **teacher** uses the teacher screens only. Teacher pages call the same server logic as admin pages with the teacher's permission set applied.
4. Records with status **Inactive** stay visible in admin lists but are hidden from dropdowns on create/edit forms.
5. A user whose staff or student record is **Inactive** cannot log in, and their open sessions are ended when the status changes.

---

## 3. Authentication (Better Auth)

### 3.1 Identity model
- One Better Auth **user** per person, with a **role** field (`admin`, `teacher`, `student`).
- The password hash is kept by Better Auth (credential account). Sessions are stored in MySQL.
- Admin and Teacher users link 1:1 to a **Staff** record. Student users link 1:1 to a **Student** record.
- Login identifiers:
  - **Staff:** email only for now, although the field keeps the design's label "Email or username". Mobile-number login comes with the Staff module.
  - **Student:** email **or username** (OQ-24). Built Dec 2026 with A-32: every student an admin creates gets a username (unique, 3–30 letters, digits, `.`, `_` or `-`, kept in lower case; the Admission No when left empty). A student without an email signs in with the username only; the account keeps a placeholder address `<username>@students.invalid` that nobody types. Self-registered students (P-06) have no username and sign in with their email.
- Email is unique across all users, ignoring case. Staff mobile numbers are unique among staff.
- Email verification is off until an email provider exists (OQ-25).

### 3.2 Login
The HTML designs in `docs/design/screens/` are the source of truth for these pages.

**Staff login: `/admin/login` (P-04, `staff-sign-in.html`)**

| Element | Requirement |
|---|---|
| Title | "Staff sign in", subtitle "For admins and teachers. Use your school email or username." |
| Email or username * | Required, must be a valid email (3.1) |
| Password * | Required, with show/hide toggle |
| Remember me on this device | Checked → 7-day session, renewed while in use. Unchecked → session ends when the browser closes, with a 1-day server-side maximum. |
| Forgot password? | Shown disabled until X-01 is built |
| Sign in button | Shows a spinner and is disabled while submitting |
| "Student? Sign in here" | Link to `/login` |

- Only users with role **admin** or **teacher** can sign in here, checked on the server.
- Wrong password, unknown email and wrong portal all get one generic message: "Invalid email or password" ("Check both and try again."). A refused sign-in leaves no session and no cookie. The message never reveals whether the account exists.
- **Staff made in Create Staff (built Dec 2026, OQ-23):** an inactive staff member's right password gets "Your account is inactive. Please contact the school office." (BR-P6). One created with the Default Password must replace it first, as students do: every teacher page and action sends them to `/teacher/profile/password` ("Please set a new password to continue."); after **Update** they go to `/teacher/dashboard` (`staff.must_change_password` is cleared). The forced change lives in `requireRole()`, which every page and action calls, not in the area layout (a layout is not rendered again between its pages, so a redirect there loops).

**Student login: `/login` (P-05, `student-sign-in.html`)**
- Title "Student sign in". Fields **Email or username *** and **Password *** (show/hide), Remember me, Sign in button, the same messages as P-04.
- An inactive student's right password gets "Your account is inactive. Please contact the school office." (BR-P6); a wrong one gets the generic message.
- **First login with the default password (built Dec 2026, OQ-24):** a student created with Default Password must replace it first. Every student page and action sends them to Update Password (`/dashboard/profile/password`), which says "Please set a new password to continue."; after **Update** they go to the dashboard (`student.must_change_password` is cleared).
- Links: "New student? Create an account" (`/register`) and "Are you a teacher? Staff login" (`/admin/login`).
- No self-service password reset (OQ-24): the page says "Forgot your password? Ask your class teacher or the school office to reset it."
- Only role **student** can sign in here.

**Student register: `/register` (P-06, built from `student-sign-in.html`)**
- Fields: **Full name *** (2–100 characters), **Email *** (valid; if taken: "An account with this email already exists"), **Password *** (3.5 policy, at most 128 characters), **Confirm password *** (must match).
- **Create account** signs the student in and opens `/dashboard`. Link: "Already registered? Sign in" (`/login`).
- The same Zod schemas validate the forms in the browser and every request on the server. Errors show under each field.

**Rate limiting:** Better Auth's built-in limit, on in every environment: at most 3 sign-in or register requests per IP per 10 seconds. Then the user sees "Too many attempts. Please try again later." The counters live in server memory. A per-account limit (5 failed attempts per identifier per 15 minutes) is not built yet.

### 3.3 Redirects
| Situation | Result |
|---|---|
| Successful login or register, no return URL | Admin → `/admin/dashboard`, Teacher → `/teacher/dashboard`, Student → `/dashboard` |
| Successful login with a `callbackUrl` | Go there only if it is a same-site path under the user's own area (for example `/teacher/...` for a teacher, `/dashboard/...` for a student); otherwise go to the dashboard |
| Logged-in user opens `/login`, `/admin/login` or `/register` | Redirect to their own dashboard |
| Not logged in, opens `/admin/*` or `/teacher/*` (except `/admin/login`) | Redirect to `/admin/login?callbackUrl=<path>` |
| Not logged in, opens the student area `/dashboard/*` | Redirect to `/login?callbackUrl=<path>` |
| Logged in, opens another role's area (for example a student opens `/admin/...`) | Redirect to **their own dashboard** |
| `/`, `/admin`, `/teacher` | `/` is P-01 Home (public, also for signed-in users); `/admin` → `/admin/dashboard`; `/teacher` → `/teacher/dashboard` |
| Session expired during use | Next request redirects to the right login page with `callbackUrl`. Unsaved form input is lost. (The message "Your session expired, please log in again." is not built yet.) |
| Unknown route | 404 page (X-04; the Next.js default until X-04 is built) |

### 3.4 Logout
- Available from the **account menu** (the avatar in the top bar) on every dashboard page. Its items are **My Profile** and **Change password** (links to the user's own profile tabs, 4.3) and **Sign out**.
- Sign out ends the session on the server, clears the cookie, and redirects to `/admin/login` (Admin, Teacher) or `/login` (Student).
- After logout, the browser Back button must not show protected data. Protected pages are never cached.

### 3.5 Password reset and change
**Forgot password (staff): `/forgot-password` (X-01, no design) → `/reset-password` (X-02, no design)**
1. The user enters their **email**.
2. The page always shows the same message: "If an account exists for this email, a reset link has been sent."
3. If the email belongs to an active admin or teacher, the system emails a **single-use link valid for 60 minutes**.
4. `/reset-password?token=…` asks for **New Password *** and **Confirm Password ***. On success, **all of that user's sessions are ended** and the user is sent to `/login` with a success message.
5. Expired or used tokens show "This link is invalid or has expired" and a link back to `/forgot-password`.
6. Needs an email provider (SMTP). Which provider is OQ-25.

**Students**
- No self-service reset (OQ-24). **An admin will reset a student's password** from the student edit form (Account Information section): back to the default or to a custom password.
- **Not built yet:** Student Edit (A-32) shows the username read-only and has no password fields, so there is still no way to reset a forgotten student password.

**Change password while logged in** (A-52 "Update Password" tab; the same screen for every role, T-16, S-11)
- Fields: **Current Password ***, **New Password ***, **Confirm Password ***, each with show/hide. **Update** button.
- The current password must be correct, New and Confirm must match, and New must differ from the current password. Errors show under each field ("Current password is incorrect" comes from the server).
- On success: the toast "Password updated successfully", the fields are cleared, and all **other** sessions of the user are ended. This browser stays signed in on a new session.
- **Limit:** after 5 wrong current passwords for one account within 15 minutes, the form answers "Too many attempts. Please try again later." until the oldest of them is 15 minutes old. Counted per account in server memory (Better Auth's own limit does not cover server actions).
- The change goes only through the profile server action. Better Auth's public `/api/auth/change-password` and `/api/auth/update-user` routes are switched off.

**Password policy:** at least 8 characters (at most 128), with at least one letter and one number. Self-registered students choose their own password under this policy. The student default password "123456" from the A-32 design does not meet it. **Decided (Dec 2026, OQ-24):** it is kept as designed and accepted at sign-in only (Better Auth checks the policy on new passwords, not at sign-in); a student created with it must change it at first login (3.2). A Custom Password on A-32 follows the policy.

**Initial staff password (decided Dec 2026, OQ-23):** the Create Staff design has no password section, so A-48 has an **Account Information** card: Login Email (read-only, follows Email), then Default Password ("123456", changed at first login, 3.2) or Custom Password + Confirm Password under this policy. Edit Staff does not change the password ("The password is not changed here.").

### 3.6 Route protection
- **Area layouts:** the admin (`/admin`), teacher (`/teacher`) and student (`/dashboard`) areas each have a protected layout that loads the session on the server and checks the role with `requireRole()`. Every page calls it again. A missing session redirects to the login page (3.3). A wrong role redirects to the user's own dashboard.
- **Proxy (`src/proxy.ts`):** a fast check that the session cookie exists, for `/admin/*`, `/teacher/*` and `/dashboard/*`. This is a convenience only; the layout, page and action checks are the real protection.
- **Server actions and route handlers:** every one checks the session and the role again, and loads the record scope (for example "this student only") before reading or writing data.
- **Public routes:** `/` (redirects to `/login` for now), `/login`, `/register`, `/admin/login`, and `/api/auth/*` (Better Auth; `change-password` and `update-user` are switched off, see 3.5). Later also `/about`, `/online-admission`, `/forgot-password` and `/reset-password`.
- **Session cookie:** HTTP-only, SameSite=Lax, Secure when the site runs on HTTPS. Session lifetime is 7 days, renewed while in use. Without Remember me the cookie ends when the browser closes, and the session after 1 day.

---

## 4. Modules and features

Every designed screen is described below with its screen ID, its source screenshot and its route. The routes are also in the inventory (Section 5).

### 4.1 Dashboard shell (shared by Admin, Teacher and Student)
_Source: every dashboard screenshot; first seen in `Admin Dashboard/Class.png`, `Teacher Dashboard/Teacher Dashboard.png`, `Student Dashboard/Student Dashboard.png` (Overview 5.1)_

**Top bar**

| Element | Admin | Teacher | Student |
|---|---|---|---|
| "Website" button (opens the public home page in a new tab) | ✅ | ✅ | ✅ |
| Session selector | "2026" dropdown: switches the **working session** for all session-based screens | Shows the current session, **read-only** | Not shown |
| Language selector ("English") | Shown; English only until OQ-32 is answered | same | same |
| Theme toggle (light/dark) | ✅ (dark mode is in the last phase; OQ-32) | ✅ | ✅ |
| Fullscreen toggle | ✅ | ✅ | ✅ |
| Notifications bell, messages icon | Hidden until OQ-31 is answered (no design behind them) | same | same |
| Extra arrow-into-circle icon | — | — | Not built until its meaning is confirmed (OQ-31) |
| Avatar (initials) → menu: My Profile, Logout | ✅ | ✅ | ✅ |

**Sidebar**
- NESTSCHOOL logo and a hamburger button that collapses the sidebar.
- **"Search Page" box (⌘K / Ctrl+K):** filters and jumps to the menu pages that the current role can open.
- **Menu items in this release.** Only designed modules are shown; items for undesigned modules are hidden (Section 10.1).
  - **Admin:**
    - Dashboard
    - **Academics:**
      - Academic ▸ (Class, Section, Shift, Class Setup, Subject, Subject Assign, Optional Subject, Time Schedule, Class Room)
      - Routines ▸ (Class Routine, Exam Routine)
      - Examination ▸ (Type, Marks Grade, Exam Assign, Marks Register, Settings)
      - Homeworks ▸ (Homeworks, Question Group, Question List)
    - **Students:**
      - Student Info ▸ (Students, Guardian [A-53, A-54], Student Category, Promote Students)
      - Online Admission ▸ (Online Admission, Admission Fees)
      - Attendance ▸ (Daily Attendance, Subject Attendance, Daily Attendance Report)
      - Leave ▸ (Type, Request Log)
    - **Finance:** Fees ▸ (Group, Type, Master, Assign, Collect)
    - **Reports:** Report ▸ (Due Fees, Fees Collection)
    - **Staff:** Staff Manage ▸ (Staff, Department, Designation)
    - **Built so far (Dec 2026):** the Students section follows this list (decided Dec 2026, with A-33): Student Info ▸ Students, Guardian, Student Category, Promote Students. Students (A-31), Guardian (A-53) and Student Category are links so far; Inactive Students stays hidden (10.1). Online Admission, Attendance and Leave follow it in that order, and Staff has its own section after Finance. The other groups keep the labels of the HTML shell design (`admin-shell-navigation-and-menus.html`), e.g. Academic ▸ Classes, Sections, Class setup.
    - **Examination (built Dec 2026):** Examination ▸ Type, Marks Grade, Exam Assign, Marks Register, Settings, in that order. Exam Assign and Marks Register are built (Dec 2026); the group stays open with the item highlighted on their list, add and edit pages. The shell design's Results, Marksheet and Merit list items are not in the admin menu.
    - **Homework (built Dec 2026):** Homeworks ▸ Homeworks, Question Group, Question List, in that order (`Homework 2.png`); the group stays open with the item highlighted on their sub-pages (add, edit, Submissions).
    - **Leave (built Dec 2026):** Leave ▸ Type, Request Log (`Leave Type 2.png`), after Attendance; Request Log stays highlighted on its Add and Edit pages. Teachers have no Leave menu (student leave only, OQ-22).
    - **Fees (built Dec 2026, parts 1–4):** Finance ▸ Fees ▸ Group, Type, Master, Assign, Collect, with the labels of `Fees Group 2.png`. Group (A-43), Type (A-44), Master (A-45/A-46), Assign (A-56/A-57) and Collect (A-58/A-59) are built, and the group stays open with the item highlighted on their pages (Master and Assign also on their /new and /[id]/edit pages, Collect also on a student's page). Due Fees is not in the Fees group: it is under Reports ▸ Report (A-60). The design's Discount Setup, Special Discount and Discount Report are left out (10.1). The student's Fees link opens S-04 (`/dashboard/fees`, also in the phone's More); the teacher's Due fees link stays unavailable until T-14 is built.
    - **Reports (built Dec 2026, as `Due Fees 2.png`):** a **Reports** section right after Finance (so Staff now follows Reports) with one group, **Report** (file icon) ▸ Due Fees (A-60, `/admin/reports/due-fees`) and Fees Collection (A-61, `/admin/reports/fees-collection`); the group stays open with the item highlighted on its page. The design's other Report items have no page and are left out (OQ-20, 10.1).
  - **Teacher:**
    - Dashboard
    - **Academics:** Routines ▸ (Class Routine, Exam Routine), Examination ▸ (Marks Register), Homeworks ▸ (Homeworks, Question Group, Question List; OQ-11)
    - **Students:** Student Info ▸ (Students, Guardian), Attendance ▸ (Daily Attendance)
    - **Reports:** Report ▸ (Marksheet, Merit List, Due Fees, Attendance)
    - The designed teacher sidebar also has Website Setup and Gallery; they are hidden (OQ-5).
    - **Built so far (Dec 2026, with T-17):** a Students section follows `Teacher Dashboard/Guardian List.png`: Student Info ▸ Students (T-02, built with the Students module), Guardian (T-17), then Attendance. It replaces the shell design's "My students" link; the other teacher groups keep the shell design's labels.
    - **Examination (built Dec 2026):** the Teaching section has Routines, Examination ▸ Marks Register, Homework; a **Reports** section has Report ▸ Marksheet, Merit List. Marks Register is built (Dec 2026, T-08/T-09); Marksheet and Merit List are unavailable (no link, "Not available yet") until they are built. The shell design's "Exams" section is gone. Due Fees stays in the Class teacher section and Attendance in Students until those modules are built; whether they move into Report (as listed above) is decided then.
    - **Homework (built Dec 2026):** the same Homeworks ▸ group as the admin's, with the same pages under `/teacher/homework` (OQ-10, OQ-11).
    - **Attendance (built Dec 2026, OQ-21):** the same Attendance ▸ group as the admin's (`Daily Attendance 2.png`): Daily Attendance, Subject Attendance, Daily Attendance Report, with the same pages under `/teacher/attendance`. The teacher's attendance report is `/teacher/attendance/report` (T-15), not under Report ▸.
  - **Student** (flat list): Dashboard, Subject, Class Routine, Fees, Exam Routine, Homeworks, Leave, Marksheet, Attendance.
    - **Homework (built Dec 2026):** the menu's **Homework** link and the phone tab bar's **Homework** open S-06 `/dashboard/homework`.
    - **Marksheet (built Dec 2026):** the menu's Marksheet and the phone tab bar's **Results** open S-09 `/dashboard/marksheet`.
    - **Subject (built Dec 2026):** the menu item keeps the shell design's label **My subjects**; it and the phone's More ▸ My subjects open S-02 `/dashboard/subjects`, highlighted there.
    - **Leave (built Dec 2026):** the menu's **Leave** and the phone's More ▸ Leave open S-07 `/dashboard/leave`, highlighted on its sub-pages (`/new`, `/[id]`).
- The active item is highlighted and its group stays open.

**Page header and footer**
- Page title and breadcrumb (`Home > Page`, `Home > Page > Add New` on add pages, `Home > Page > Edit` on edit pages).
- Footer: "© {current year} School. All rights reserved." and the app version. The "All Systems Operational" pill MAY be left out because nothing feeds it.

**Common behaviour (all list and form screens)**

*Lists*
- **Pagination:** "Show 10 Per Page" (options 10 / 25 / 50 / 100) with page buttons. Pagination, filtering and search all run **on the server**.
- **Filters** sit in the table card header. **Section dropdowns depend on Class**: they list only the sections linked to that class in Class Setup.
- **Keyword search** ("Enter Keyword") is debounced and searches the main text columns of that table.
- **Empty state:** icon + "No Data Available" + "Please Add New Entity Regarding This Table".
- **Status** shows as a pill (green dot "Active", grey "Inactive").

*Row actions and forms*
- **Edit** (pencil) opens the edit page or loads the record into the left-hand form on two-panel pages. Edit pages reuse the add form, prefilled (no design for edit; OQ-28).
- **Delete** (trash) asks for confirmation ("Delete this {item}? This cannot be undone."). Delete is **blocked with a clear message** when other records use the item (for example a class that has students).
- **Forms:** required fields have a red `*`. Errors show under each field and are checked again on the server. Submit shows a loading state and prevents double submission.
- **Toasts:** "{Item} created / updated / deleted" on success; a readable error message on failure.
- **Two-panel setup pages:** "Add X" form on the left, list on the right. After saving, the form clears and the list refreshes.

---

### 4.2 Public website
_Source: `Frontend/homepage.png`, `Frontend/aboutus page.png`, `Frontend/onlineadmission.png` (Overview 1.0–1.5)_

**Public layout** (all public pages; `src/app/(public)/layout.tsx`, `PublicHeader` and `PublicFooter` in `components/layout/`). Every page works signed out and signed in, and sets its title and description.
- **Top bar (dark):** phone, email (mailto), the theme toggle and the language dropdown ("English"), social icons, **Login** (→ `/login`). On phones only the social icons and Login show.
- **Main nav (white, sticky):**
  - Logo (→ `/`), links **Home, About, News, Events, Notices, Contact Us**, and the primary **Online Admission** button (→ `/online-admission`). The active page is marked (`aria-current="page"`).
  - Below `lg` a menu button opens a sheet with the same links; it closes on a link and on Escape.
- **Links and controls without a page** (as built, OQ-30): News, Events, Notices, Contact Us, the footer policy pages, the blog's and the hero's "Contact Us", and social icons without a URL are **shown as unavailable** (`UnavailableLink`: the designed look, disabled, "Not available yet"), never `#`. The theme toggle, the language dropdown (English only) and the newsletter box look as designed and are unavailable too. "Learn More", the hero's "Read More" and "Our Missions" go to `/about`.
- **Inner-page banner (`PageBanner`):** the title and the breadcrumb "Home / {title}" over a dark overlay on a picture placeholder.
- **Footer (dark):** the white logo and a short description; Menus (Home, About, News, Events); Pages (Privacy Policy, Support Policy, Terms & Conditions, Our Missions); "Subscribe To Newsletter" (unavailable) and social icons; "© {year} Sunrise School. All Rights Reserved."; a back-to-top button.
- **Pictures:** none exist yet. Every picture spot is a placeholder (muted box, border, image icon, caption), unless `content.ts` gives a path under `public/website/`. Decorative spots without a picture are left out.
- **Brand:** our design system (orange primary), not the template's purple and pink (§6 Coding rules). The admin top bar's **View website** opens `/` in a new tab.

**P-01 Home: `/`** (`Frontend/homepage.png`)
1. Hero slider (3 slides): heading, text, **Contact Us** and **Read More** buttons.
2. Stats bar: 20+ Curriculum, 1200+ Students, 85+ Expert Teachers, 1500+ Users. Static or live counts: OQ-30.
3. "Statement Of Radar School": Mission and Vision text, **Learn More**, image.
4. "Study at Radar School": intro + 3 feature cards (Qualified Teachers, Modern Facilities, Holistic Development).
5. "Explore Radar School": image, quote, **tabs** Campus Life / Academic / Athletics / School.
6. "Excellence In Teaching And Learning": 4 highlight cards.
7. "What's Coming Up?": **upcoming events** (date badge, time range, title) read from the **Events** table. This is the same data as the dashboards.
8. "Latest From Our Blog": 2×2 news cards (image, title, excerpt, Read More, date).
9. "Our Gallery": filter buttons All / Admission / Annual Program / Awards / Curriculum + image grid.
- **Content source in this release (as built, OQ-30):** every text, slide, stat, event, blog post, gallery item, teacher card, contact detail and social link is **static, in one file: `src/features/website/content.ts`**. Stats are fixed numbers. The events (4) and blog posts (4) are static too, not the Events table. "Radar School" reads "Sunrise School" (the name from `SCHOOL_INFO`, OQ-33).
- As built: the hero slider autoplays every 6 s, pauses on hover and focus, doesn't autoplay with reduced motion, and has dot buttons and arrow keys (no library); Explore's tabs are a `tablist` with arrow keys; the gallery's buttons (`aria-pressed`) filter 12 pictures. One column on phones, two on tablets, the design on desktop; no sideways scrolling at 375 px.

**P-02 About: `/about`** (`Frontend/aboutus page.png`)
- Banner "About US".
- Statement card (Mission; the design shows vision text by mistake, to be fixed).
- "Study at Radar School" + 3 cards.
- About items: Special Campus Tour, Graduation, Powerful Alumni (icon, title, text, image, alternating sides).
- "Our Featured Teachers" appears only as loading skeletons in the design. **As built:** 8 cards with neutral placeholders (a photo placeholder, "Teacher Name" and a subject), 4 per row on desktop, 2 on tablets, 1 on phones; no invented people. Replace them in `content.ts`.
- As built: the banner reads "About Us" (the design says "About US"); the statement card shows the mission text.

**P-03 Online Admission: `/online-admission`** (`Frontend/onlineadmission.png`)
- Heading "Please Fill Out The Form For Admission Guidance And Information." Two-column form and a full-width **SUBMIT** button.

| Field | Type | Required | Rule |
|---|---|---|---|
| First Name | text | ✅ | 1–50 chars |
| Last Name | text | ✅ | 1–50 chars |
| Email Address | email | ✅ | valid email |
| Date Of Birth | date | ✅ | in the past |
| Student Image | image (100×100 px suggested) | | jpg/png/webp, ≤ 2 MB |
| Academic Year Session | select (active sessions) | ✅ | |
| Class | select | ✅ | |
| Section | select (depends on Class) | ✅ | |
| Shift | select | | |
| Gender | select | ✅ | |
| Religion | select | ✅ | |
| Attend School Previously | checkbox "Yes" | | |
| Place Of Birth, Student Nationality, Student Spoken Language At Home, Residence Address | text | | |
| Document Name + Document | text + file | | file: pdf/jpg/png, ≤ 5 MB; name required if a file is given |
| Guardian Name | text | ✅ | |
| Guardian Phone | text | ✅ | valid phone |
| Guardian Image, Guardian Profession | file, text | | |
| Father Name / Phone / Nationality / Profession / Image | text, file | | |
| Mother Name / Phone / Profession / **Image** | text, file | | The design repeats "Guardian Image" here and its Mother Phone placeholder says "Guardian Phone"; both are fixed to the Mother fields |

- On submit, the system creates an **Online Admission application** with an application number in the format `ADM-{YYYY}-{NNNN}` and shows a success message with that number. The form then clears.
- **Spam protection:** a hidden honeypot field, and a limit of 5 submissions per IP per hour.
- What happens next (approve, reject, convert to student, track status, pay fee) is **not designed** (OQ-8).

**P-03 as built** (`features/admission`: `schemas.ts` for the form and the action, `actions.ts` `submitOnlineAdmission`, `save.ts`)
- The page is a card in the inner-page layout (PageBanner "Online Admission"), the intro in the primary colour, the form in the screenshot's order in two columns (one on phones), and a full-width **SUBMIT**.
- **Academic Year Session** offers the active sessions that are the current one or whose name sorts after it. With no current session the page shows "Admissions are closed right now." instead of the form.
- **Class** lists the classes of an active Class Setup with an active section; **Section** is disabled until a class is chosen and lists that class's active Class Setup sections (`ClassSectionSelect`). **Shift**: active shifts.
- **Attend School Previously** "Yes" shows **Previous School Name** (required while ticked, ≤ 150 chars; dropped when unticked).
- **Date Of Birth:** before today in school time, and not before 1900.
- **Files:** the four images use the Student form's rule (JPG, PNG or WebP, ≤ 2 MB); the **Document** is PDF, JPG or PNG, ≤ 5 MB ("Document must be a PDF, JPG or PNG file" / "Document must be 5 MB or smaller"). Document Name and the document come together or not at all. Types are read from the bytes, in the browser and again on the server. Visitors' files go to `online_admission_file` (not the shared `file` table, which needs an uploader), under random names in `UPLOAD_DIR`, and only admins can open them.
- **Success:** "Thank you! Your admission request has been submitted. We will contact you soon." with "Your application number is ADM-2026-0001." The form clears and the message gets focus. A failure shows "We couldn't send your application. Please try again." with nothing saved and no file kept.
- The honeypot answers a filled hidden field with the same success box, without saving or numbering anything.

**P-04 Staff Login: `/admin/login`**, **P-05 Student Login: `/login`** and **P-06 Student Register: `/register`**: see Section 3.2.

---

### 4.3 Admin dashboard (`/admin/...`)

#### A-01 Dashboard: `/admin/dashboard`
_Source: `Admin Dashboard/Admin Dashboard.png` (Overview 2.1)_. All numbers are for the **working session** unless stated.

| Widget | Definition |
|---|---|
| **Students** "Enrolled This Session" | Count of active student enrollments in the working session |
| **Teachers** "Teaching Staff" | Count of active staff with role Teacher |
| **Other Staff** "Non Teaching Staff" | Count of active staff with any other role |
| **Parents Guardians** "Guardians Registered" | Count of guardians |
| **Sessions** "Active Sessions" | Count of sessions with status Active |
| **Total Attendance Report** (line, Jan–Dec) | Per month: count of Present vs Absent daily-attendance records |
| **Fee Collection** (donut) | Paid total vs Due total for the session (needs fee collection, OQ-12; shows $0 / $0 until then) |
| **Income and Expense** (bar, days 01–31) | Needs the Accounts module, which is out of scope. Shows the empty state (OQ-40). |
| **Today's Attendance** (bar, by class) | Today's Present vs Absent per class |
| **Enrollment** (line, Jan–Dec) | New students per month by admission date |
| **Upcoming Events** | Next events from today: date header, title, date, time |
| **Fees By Type** "Category Wise Collection" | Collected amount grouped by fees group. Exact definition is OQ-40; shows the empty state until fee collection exists. |
| **Academic Calendar** "Events And Examination Dates" | Month / Week / Day / List views, prev/next, Today. Shows **events** and **exam routine dates**. |

#### Academic ▸

**A-02 Class: `/admin/academic/classes`** (`Admin Dashboard/Class.png`)
- Two-panel page.
- **Add Class:** Name *, Status * (Active/Inactive), Submit.
- **Table:** select checkbox, Sr No, Name, Status, Action (Edit, Delete).
- **List:** ordered by id, oldest first; 10 per page (10/25/50/100); `?page=` and `?perPage=` in the URL; Sr No runs on across pages. No keyword search.
- **Edit** (no design; decided Dec 2026, part of OQ-28): the pencil loads the row into the left form, now titled **Edit Class**, with **Cancel** and **Update**. The row is highlighted. Cancel, or a successful update, returns the form to an empty **Add Class**.
- **Delete:** confirm dialog "Delete this class?" / "This cannot be undone.", Cancel / Delete. It is a real delete; tables that point at class, section or shift later use `onDelete: Restrict` (BR-G3).
- **Checkboxes** (decided Dec 2026, part of OQ-28): ticking rows shows **Delete Selected (n)** in the table card header. It uses the same dialog and rules ("Delete 2 classes?", toast "2 classes deleted successfully"). Select-all ticks the current page only, and ticks are cleared when the page or page size changes.
- A record deleted meanwhile (another tab or admin) gives "This class no longer exists" and the list refreshes.

**A-03 Section: `/admin/academic/sections`** (`Admin Dashboard/Section.png`)
- Same as A-02, including edit and bulk delete. **Add Section:** Name *, Status *.

**A-04 Shift: `/admin/academic/shifts`** (`Admin Dashboard/Shift.png`)
- Same as A-02, without checkboxes, so no bulk delete. **Add Shift:** Name *, Status *. Example data: 1st, 2nd, 3rd.

**A-05 Class Setup list: `/admin/academic/class-setup`** (`Admin Dashboard/Class Setup.png`)
- **+ Add** button.
- **Table:** Sr No, Class, Sections (one pill per section, sorted by name; decided Dec 2026), Status, Action (Edit, Delete).
- **List:** newest first; paginated as A-02. No checkboxes, no search.
- **Delete:** "Delete this class setup?" / "This cannot be undone." It deletes the setup and its section links; the class and the sections stay.

**A-06 Class Setup add: `/admin/academic/class-setup/new`** (`Admin Dashboard/Class Setup Add.png`)
- Fields: Class * (select, "Select Class") | Status * (default Active), then **Section *** as one checkbox per section. Cancel / Submit.
- The Section field was hidden behind an open dropdown in the design. `Class Setup Add 2.png` shows it as **checkboxes** (decided Dec 2026; answers the first half of OQ-17).
- **Class** lists the active classes that have no setup yet, in the Class page order. **Section** lists the active sections by name. At least one section is required.
- **Edit:** `/admin/academic/class-setup/[id]/edit` (no design; decided Dec 2026). The same form, filled in, titled **Edit Class Setup**, with **Update**. Class also offers the setup's own class. A linked section that was made inactive stays ticked and is labelled "(Inactive)" (BR-G2). An unknown or invalid id shows 404.
- After a save the list opens, with the toast "Class setup created successfully" or "Class setup updated successfully". Two admins setting up the same class: the second gets "This class is already set up".
- This link between class and sections drives **every Section dropdown in the system**.

**A-07 Subject list: `/admin/academic/subjects`** (`Admin Dashboard/Subject.png`)
- **+ Add** button.
- **Table:** Sr No, Name, Code, Type, Status, Action (Edit, Delete). Paginated, newest first. Category is on the form only.
- `subjects.html` (Category column, search and filters) is not used; the page is built as `Subject.png` (decided Dec 2026).

**A-08 Create Subject: `/admin/academic/subjects/new`** (`Admin Dashboard/Subject Add.png`)
- Fields: Name * (wide), Code *, Category * (**Mandatory / Optional**, default Mandatory), then Type * (**Theory / Practical**, default Theory), Status *. All are selects except Name and Code. Cancel / Submit.
- `create-subject.html` (radio buttons, "Save subject") is not used; the form is built as `Subject Add.png` (decided Dec 2026).
- **Code** is trimmed and saved in upper case: letters, numbers and hyphens, at most 20 characters, unique ignoring case (BR-A2). Names may repeat.
- **Edit:** `/admin/academic/subjects/[id]/edit` (no design; decided Dec 2026). The same form, filled in, titled **Edit Subject**, with **Update**. An unknown or invalid id shows 404.

**A-09 Subject Assign list: `/admin/academic/subject-assign`** (`Admin Dashboard/Subject Assign.png`, `Admin Dashboard/Subject Assign 2.png`)
- **+ Add** button.
- **Table:** Sr No, Class (Section), Subject / Teacher (list of pairs), Status, Action.
- **Built (Dec 2026), as `Subject Assign 2.png`:**
  - Only the **working session's** assigns (BR-G4), newest first, paginated as A-02. No checkboxes or search.
  - Class (Section) shows the class with the section under it.
  - The Subject/teacher column has an **eye** icon. It opens the **"Subject And Teacher"** popup (`Admin Dashboard/Subject Assign View.png`): a table of Subject (name and code, with its category), Type and Teacher. X, Close, Esc or a click outside closes it.
  - Action: pencil (→ `/[id]/edit`) and trash. Delete removes the assign and its rows only: "Delete this subject assign?" / "This cannot be undone."

**A-10 Subject Assign add: `/admin/academic/subject-assign/new`** (`Admin Dashboard/Subject Assign Add.png`)
- Fields: Class *, Section *, Status *.
- "Add Subject And Teacher" block with a **+** button. Each row: Subject * and Teacher * (active staff with role Teacher), plus a trash button. At least one row is required.
- **Built (Dec 2026):**
  - The form starts with **one empty row**.
  - Class lists classes with an active Class Setup. **Section is disabled until a class is chosen**, lists only that class's linked active sections, and is cleared when the class changes (`ClassSectionSelect`).
  - Subject lists active subjects as "Name (Code)". A subject chosen in one row is disabled in the others; **+** is disabled once every subject has a row.
  - Teacher lists the users with role Teacher until staff records exist (Phase 3).
  - **Edit:** `/admin/academic/subject-assign/[id]/edit` (no design): the same form, filled in, with **Update**. Rows that stay keep their ids. An unknown or invalid id, or an assign of another session, shows 404.
  - A class-section that already has an assign in the session: "Subjects are already assigned to this class and section. Please edit the existing record."
- This is the **source of truth for which teacher teaches which subject to which class-section**. Student Subject (S-02), routines and the teacher scope (OQ-2) all use it.

**A-11 Optional Subject Assign: `/admin/academic/optional-subjects`** (`Admin Dashboard/Optional Subject Assign.png`)
- Filters: Class, Section, keyword.
- **Table:** Sr No, Admission No, Name, Gender, **Optional Subject** (dropdown per student).
- The dropdown lists subjects with Category = Optional that are assigned to that class-section.
- Each student can have **one** optional subject per session.
- How changes are saved (a Save button or saving on each change) is not shown (OQ-28).

**A-12 Time Schedule: `/admin/academic/time-schedules`** (`Admin Dashboard/Time Schedule.png`)
- Two-panel page.
- **Add Time Schedule:** Type * (**Class / Exam**), Status *, Start Time *, End Time *.
- **Table:** Sr No, Type (pill), Start Time, End Time, Status, Action.
- Slots of type Class are used by Class Routine; slots of type Exam are used by Exam Routine.
- **Built (Dec 2026):**
  - Type defaults to Class, Status to Active. Start and End Time are the browser's time inputs.
  - Type pill: "Class" with a green dot, "Exam" with a dark dot. Times show as "02:00 PM" (12-hour, leading zero).
  - Order: Class slots first, then Exam slots, each by start time. Paginated as A-02. No checkboxes.
  - **Edit and delete** work as on A-13 (**Edit Time Schedule**, Cancel / Update; "Delete this time schedule?"). Delete is a real delete for now; see BR-A5.

**A-13 Class Room: `/admin/academic/class-rooms`** (`Admin Dashboard/Class Room.png`)
- Two-panel page.
- **Add Class Room:** Room No *, Capacity * (number), Status *.
- **Table:** Sr No, Room No, Capacity, Status, Action. Ordered by id, oldest first; paginated as A-02. No checkboxes.
- **Edit and delete** work as on A-02 (**Edit Class Room**, Cancel / Update; "Delete this class room?").
- Room No is trimmed, at most 20 characters, and unique ignoring case. Capacity is a whole number from 1 to 1000 (BR-A6). The field is plain text with a number keypad, so "abc" and "1.5" get "Capacity must be a whole number".

#### Routines ▸

**A-14 Class Routine (timetable): `/admin/routines/class-routine`** (no admin design)
- Uses the teacher timetable view T-04 with full admin rights (OQ-19). Built Dec 2026 as one page for both roles; see T-04.

**A-15 Class Routine add: `/admin/routines/class-routine/new`** (`Admin Dashboard/Class Routine.png`)
- Fields: Class *, Section *, Shift (optional), Day * (Saturday … Friday).
- "Add Subject Teacher Time Room" block with **+**. Each row: Subject *, Teacher *, Time * (slot of type Class), Room * (Class Room).
- The row inputs are not visible in the design (OQ-18). Cancel / Submit.
- **As built (Dec 2026):**
  - Breadcrumb Home › Class Routine › Add New. Class, Section and Shift come prefilled from the calendar's filters; Day starts empty.
  - The rows start empty (as in the screenshot); **+** adds one, up to one per Class slot. Each row: Subject * (the class-section's Subject Assign), Teacher (read-only: the Subject Assign teacher, OQ-18), Time *, Room (empty = auto-assign, see BR-R2), and a remove button.
  - Each time can be used once per day ("Each time can be used once"). All rows are checked first (BR-R1–BR-R3) and saved in one transaction, or none is; a clash is shown under the row's Time, Teacher or Room.
  - On success: "Class routine saved: 2 periods added", then the calendar of that class-section and shift.

**A-16 Exam Routine list: `/admin/routines/exam-routine`** (no admin design)
- Uses the teacher list T-06 (OQ-19). Built Dec 2026 as one page for both roles; see T-06.

**A-17 Exam Routine add: `/admin/routines/exam-routine/new`** (`Admin Dashboard/Exam Routine.png`)
- Fields: Class *, Section *, Type * (Exam Type), Date *.
- "Add Subject Time Room" block with **+**. Each row: Subject *, Time * (slot of type Exam), Room *. Cancel / Submit.
- **As built (Dec 2026; T-07 is the same page):**
  - Also an Edit page, `/admin/routines/exam-routine/[id]/edit`: the same form with **Update**. An unknown id shows the "not found" page. Breadcrumb Home › Exam Routine › Add New (or Edit).
  - One saved routine is one class-section, exam type and **date**. An **exam** is every routine of the same session, class-section and exam type (BR-R4).
  - Class *, Section * (only the class's linked sections; disabled until a class is chosen), Type * ("Select Type": the active exam types; one the routine already has stays, marked "(Inactive)"), Date * (typed as YYYY-MM-DD, "Enter Date", with a calendar button).
  - The rows start empty; **+** adds one, up to one per active Exam slot. Each row: Subject * (the class-section's Subject Assign subjects, cleared when the class-section changes), Time * (an active Exam slot, "10:00 - 10:59"), Room * (an active room; one the routine already has stays), and a remove button. No rows: "Add at least one subject".
  - Each time once a date ("Each time can be used once on this date") and each subject once ("Each subject can be used once"). All rows are checked first (BR-R4) and saved in one transaction, or none is. A clash shows under the row's Subject, Time or Room; rule 1 shows under Date.
  - Toasts "Exam routine created successfully" / "Exam routine updated successfully", then the list.

#### Examination ▸

**A-18 Exam Type: `/admin/examination/exam-types`** (`Admin Dashboard/Exam Type 2.png`, given with the task; built Dec 2026)
- Two-panel page. **Add Exam Type:** Name *, Status *. The sidebar label is "Type".
- Seed data: First Term Exam, Mid Term Exam, Final Exam.
- **Built (Dec 2026), as `Exam Type 2.png`:** the shared name + status page (as A-33 and A-50: BR-G1 names, list, edit, delete), without checkboxes, so no bulk delete. Admin only; sidebar Examination ▸ Type.
  - Title "Exam Type", breadcrumb "Home > Exam Type"; the form card says **Add Exam Type** (**Edit Exam Type** while editing, with **Cancel** and **Update**), the table card **Exam Type**.
  - **Table:** SL, Name, Status, Action (Edit, Delete). Rows are ordered by id, oldest first; 10 per page (10/25/50/100); empty: "No Data Available".
  - **Messages:** "Name is required", "Name must be 100 characters or less", "An exam type with this name already exists" (any case or spacing; the shared duplicate message says "An" before a vowel), "Status is required". Toasts "Exam type created successfully" / "updated successfully" / "deleted successfully". Delete asks "Delete this exam type?" / "This cannot be undone."; one deleted meanwhile gives "This exam type no longer exists".
  - **Delete:** an exam type with exam routines or exam assigns can't be deleted (BR-G3): "This exam type is used by exam routines or exam assigns and can't be deleted."
  - **Seed:** the three types are base data, seeded on every `npm run db:seed` (`prisma/seed-exam.ts`), insert-only by name: an existing type is never changed, but a renamed one is added again under its seed name.

**A-19 Marks Grade list: `/admin/examination/marks-grades`** (`Admin Dashboard/Marks Grade 2.png`, given with the task; built Dec 2026)
- **+ Add Marks Grade** button, keyword search.
- **Table:** Sr No, Name, Point, Percent From, Percent Upto, Remarks, Status, Action.
- Seed data (the design's scale):

  | Grade | Point | % from–upto |
  |---|---|---|
  | A+ | 5.00 | 80–100 |
  | A | 4.50 | 70–79 |
  | A- | 4.00 | 60–69 |
  | B | 3.00 | 50–59 |
  | C | 2.00 | 40–49 |
  | D | 1.00 | 33–39 |
  | F | 0.00 | 0–32 |

- **Built (Dec 2026), as `Marks Grade 2.png`:** admin only; sidebar Examination ▸ Marks Grade (also current on the add and edit pages).
  - Title "Marks Grade", breadcrumb "Home > Marks Grade", **+ Add Marks Grade** → `/admin/examination/marks-grades/new`. The table card "Marks Grade" has the "Enter Keyword" search (`?q=`: the name contains it, any case; a new search goes back to page 1).
  - **Table:** SL, Name, Point (two decimals, "5.00"), Percent From, Percent Upto, Remarks ("N/A" when empty), Status, Action (Edit, Delete). Highest band first (Percent From high to low, then id); 10 per page (10/25/50/100); empty: "No Data Available".
  - **Coverage note (BR-E1):** when the Active grades leave percentages uncovered, a yellow note above the table names them: "Active grades don't cover: 33–34, 90."
  - **Delete** asks "Delete grade A+?" / "“A+” will be deleted." / "This cannot be undone."; toast "Marks grade deleted successfully". Nothing stores a grade (results work them out on screen, BR-E4), so there is no in-use check.
  - **Seed:** the scale above is base data, seeded on every `npm run db:seed` only while the table is empty (Remarks = the grade name), so an edited scale is never touched.

**A-20 Marks Grade add / edit: `/admin/examination/marks-grades/new`, `/admin/examination/marks-grades/[id]/edit`** (`Admin Dashboard/Marks Grade Add 2.png`, given with the task; built Dec 2026)
- Fields: Name *, Point *, Percent From *, Percent Upto *, Remarks, Status *. Cancel / Submit.
- **Built (Dec 2026), as `Marks Grade Add 2.png`:** title "Marks Grade", breadcrumb "Home > Marks Grade > Add New" (edit: "… > Edit"), one card "Marks Grade" in two columns: Name * | Point *, Percent From * | Percent Upto *, Remarks | Status * (default Active). Cancel / Submit; the edit page (no design) is the same form, filled in, with **Update**. An unknown or malformed id gives the 404 page.
  - **Messages:** "Name is required", "Name must be 20 characters or less", "A grade with this name already exists" (any case or spacing); "Point is required", "Point must be between 0.00 and 5.00" (up to two decimals, saved exactly as a decimal); "Percent From is required", "Percent From must be a whole number from 0 to 100" (and the same for Percent Upto); "Percent Upto must be greater than or equal to Percent From" (under Percent Upto); "Remarks must be 255 characters or less"; "Status is required".
  - **Overlap (BR-E1):** an Active grade may not overlap another Active grade, checked on the server inside the save transaction (serializable); the message goes under Percent From and names every clash: "75–85 overlaps A (70–79) and A+ (80–100)." An Inactive grade is not checked, so a scale can be reworked by switching grades off first.
  - Toasts "Marks grade created successfully" / "updated successfully", then back to the list. A grade deleted meanwhile gives "This marks grade no longer exists"; a save that collides with another admin's gives "We couldn't save the marks grade. Please try again."

**A-21 Exam Assign list: `/admin/examination/exam-assign`** (`Admin Dashboard/Exam Assign.png`)
- **+ Add Exam Assign** button.
- Filters: Class, Section, Exam Type, Subject, keyword.
- **Table:** Sr No, Exam Title, Class (Section), Subjects, Total Mark, Mark Distribution (for example "Written 100"), Action.
- **Built (Dec 2026), as `Exam Assign 2.png` (given with the task; the repo has `Exam Assign.png`):** admin only; sidebar Examination ▸ Exam Assign (also current, with its group open, on the add and edit pages).
  - Title "Exam Assign", breadcrumb "Home > Exam Assign", **+ Add Exam Assign** → `/admin/examination/exam-assign/new`.
  - The table card "Exam Assign" has **Select Class**, **Select Section** (the class's sections; disabled until a class is chosen), **Select Exam Type**, **Select Subject** and "Enter Keyword". Their choices are what the working session's exam assigns use (an inactive one is marked "(Inactive)"). The filters live in the URL (`?class=&section=&type=&subject=&q=`), work together, start again at page 1, and are kept by the pagination and a refresh; a value that isn't one of the choices is ignored. The keyword is split into words (at most 5); each word must match the exam type, class, section or subject name or a part title, any case.
  - **Table:** SL, Exam Title, Class (Section) ("One (A)"), Subjects, Total Mark ("100" or "33.50"), Mark Distribution (one line per part: title on the left, mark on the right), Action (Edit, Delete). The working session's assigns, newest first; 10 per page (10/25/50/100); empty: "No Data Available".
  - **Delete** asks "Delete Final Exam · One (A) · English?" / "Its mark distribution is deleted too."; its parts and the assign go in one transaction; toast "Exam assign deleted successfully". One deleted meanwhile gives "This exam assign no longer exists".

**A-22 Exam Assign add / edit: `/admin/examination/exam-assign/new`, `/admin/examination/exam-assign/[id]/edit`** (`Admin Dashboard/Exam Assign Add.png`)
- Fields: Exam Type * (multi-select chips), Class *, Section *, Subjects * (multi-select).
- **Mark distribution:** for each subject, one or more parts (name + mark). Total Mark = sum of the parts.
- The design does not show the section control or the distribution inputs (OQ-15). Cancel / Submit.
- Saving creates one exam-assign record per **exam type × section × subject**.
- **Built (Dec 2026), as `Exam Assign Add 2.png` (given with the task; the repo has `Exam Assign Add.png`):** admin only. Title "Exam Assign", breadcrumb "Home > Exam Assign > Add New", one card "Exam Assign" in two columns:
  - **Exam Type *** (multi-select chips of the active exam types; the design has no star, added because a type is required) | **Class *** (the classes with an active Class Setup);
  - **Section *** (checkboxes of the class's active linked sections, shown once a class is chosen; another class clears them) | **Subjects *** (multi-select, star added too; enabled once a section is ticked; only the subjects in this session's active Subject Assign of **every** ticked section, by name). Unticking or ticking a section drops the chosen subjects that are no longer common, with their cards; with none in common: "The selected sections have no subjects in common in Subject Assign."
  - The multi-select (`components/shared/multi-select.tsx`): chips with ×, typing filters, Enter toggles, Backspace on an empty search removes the last chip, Escape closes.
  - **One card per chosen subject**, in the order chosen: the subject's name, a **+** that adds a mark row (10 at most), rows of **Title *** (the first row "Written") + **Marks *** + trash, and the live "Total Mark: 100". Above the buttons, live: "Creates 8 exam assigns". Cancel / Submit → the list with "8 exam assigns created successfully".
  - **Messages:** "Select at least one exam type", "Select a class", "Select at least one section", "Select at least one subject"; per card "Add at least one mark row", "Title is required", "Title must be 50 characters or less", "Each title can be used once in English", "Marks must be a number greater than 0", "Marks can have at most 2 decimals", "Total Mark can't be more than 1000". A subject a section's Subject Assign no longer has: "English is not in the Subject Assign of One (B)."
  - **Already assigned (BR-E2):** a banner names every combination that exists, and nothing is saved: "Already assigned, so nothing was saved: Final Exam · One (A) · English; Mid Term Exam · One (A) · English."
- **Edit `/admin/examination/exam-assign/[id]/edit` (no design):** the same card, breadcrumb "Home > Exam Assign > Edit"; Exam Type, Class, Section and Subjects are shown read-only; the one card is editable with its live total. **Update** replaces the rows and recomputes the total in one transaction ("Exam assign updated successfully"). An unknown, malformed or other-session id gives the 404 page.
- **Locked by marks (built Dec 2026):** once an assign has a marks register (A-24), its Edit page shows the fields and the mark distribution read-only (title and mark per row, Total Mark) under the note "Marks are entered for this exam assign, so its mark distribution can't be changed.", with only Cancel; Update is refused the same way. Its delete is refused: "This exam assign has marks in Marks Register and can't be deleted. Delete its marks register first." Both are checked first and again after a foreign-key refusal (P2003).

**A-23 Marks Register list: `/admin/examination/marks-register`** (`Admin Dashboard/Marks Register.png`; `Marks Register 2.png` and `Marks Register View.png` given with the task; built Dec 2026)
- **+ Add Marks Register** button.
- Filters: Class, Section, Exam Type, Subject, keyword.
- **Table:** Sr No, Exam Type, Class (Section), Subject, Action (Edit, Delete).
- **Built (Dec 2026):** admin and teacher (OQ-3: same rights; OQ-2: every class, through `teacherMarksScope()`). Title and card "Marks Register", breadcrumb "Home > Marks Register". The working session's registers (BR-G4), newest first.
  - **Filters** in the card header, as on the Exam Assign list: Select Class → Select Section (disabled until a class), Select Exam Type, Select Subject and "Enter Keyword" (each word in the exam type, class, section or subject); all in the URL (`?class=`, `?section=`, `?type=`, `?subject=`, `?q=`), kept by paging and a refresh. Only choices with registers are offered.
  - **Table:** SL, Exam Type, Class (Section), Subject, Action: eye (View), pencil (→ `/[id]/edit`), trash. "Show 10 Per Page"; empty: "No Data Available".
  - **Delete** asks "Delete the marks of Final Exam · Three (B) · English?" / "Every student's marks for this subject are deleted."; the entry marks, entries and register go in one transaction; toast "Marks register deleted successfully".
  - **View** (`Marks Register View.png`): a modal "Student & Mark" (the register's name under it, X and Close). Columns Student Name, Total Mark ("77 / 100"), Mark Distribution (title left, mark bold right). An absent student shows "0 / 100" and an "Absent" badge; an active student of the class-section without an entry shows "-" and "Not entered"; by name.

**A-24 Marks Register add: `/admin/examination/marks-register/new`** (`Admin Dashboard/Marks Register Add.png`)
- Fields: Class *, Section *, Exam Type *, Subject *.
- After all four are chosen, a grid loads with one row per student enrolled in that class-section in the session.
- **Grid columns:** **Student - (Admission No)**, **Total Mark** (from Exam Assign), **Mark Distribution** (one number input per part, limited to that part's maximum), **Absent** (checkbox; when ticked, the mark inputs are cleared and disabled). Cancel / Submit.
- If there is no Exam Assign for that combination, the grid shows: "No exam assigned for this class, section, exam type and subject."
- Only one marks register can exist per class-section + exam type + subject. Editing reopens the same grid.
- **Built (Dec 2026), as `Marks Register Add 2.png`:** breadcrumb "Home > Marks Register > Add New", card "Marks Register". Class * → Section * (Class Setup's sections) → Exam Type * → Subject *, in four columns; changing one clears the ones after it. Exam Type lists the exam types with an Exam Assign for the class-section in the working session (none: "No exam assigned for this class and section yet."); Subject lists the subjects with an Exam Assign for class + section + exam type.
  - **Grid:** the students with an **active** enrollment in the class-section and an active record, by first then last name (none: "No active students in this class and section."). Student - (Admission No); Total Mark; Mark Distribution (the part's title over a number input, placeholder "0", max = the part's mark); Absent (clears and disables the row's inputs; unticking gives empty inputs). Cancel; Submit (check icon) → the list with "Marks register created successfully".
  - **Rows (BR-E3):** complete (every part has a mark), Absent, or blank (not entered: nothing is saved for it; a blank input is never 0). A partly filled row is an error.
  - **Messages:** "Select a class", "Select a section", "Select an exam type", "Select a subject"; under an input "Enter a mark", "Written can't be more than 70", "Marks can't be negative", "Marks can have at most 2 decimals"; above the grid "Enter marks for at least one student" or "Fix the marks of 3 students" (the page scrolls to it).
  - **Already entered:** choosing a subject whose assign has a register opens its Edit page with the note "Marks for English are already entered. You are editing them now." A save that finds one made meanwhile (the unique index) does the same.
- **Edit `/admin/examination/marks-register/[id]/edit` (built Dec 2026):** breadcrumb "Home > Marks Register > Edit"; Class, Section, Exam Type and Subject read-only; the grid filled in, plus any student with marks who has left the class ("(Not in class)"). Submit saves every row again ("Marks register updated successfully"). The form carries the register's `updated_at`: a save from an outdated copy (another editor saved meanwhile) is refused with "Someone else saved these marks just now. Reload to see them." and nothing is written. An unknown, malformed or other-session id gives the 404 page.

**A-25 Examination Settings: `/admin/examination/settings`** (`Admin Dashboard/Examination Settings 2.png`, given with the task; built Dec 2026)
- Field: **Average Pass Marks Percentage *** (default 33). **Update** button.
- **Built (Dec 2026), as `Examination Settings 2.png`:** admin only; sidebar Examination ▸ Settings. Title "Examination Settings", breadcrumb "Home > Examination > Examination Settings" ("Examination" has no page, so it is plain muted text), one card "Examination Settings" with the field in its left half and **Update** (check icon) at the bottom right. No list and no delete.
  - The field shows the saved `exam_pass_mark` (33 when the row is missing). Update saves it (creating the row if needed) and stays on the page: toast "Examination settings updated successfully"; the field then shows the value as saved ("40.00" → "40").
  - **Messages:** "Pass mark is required", "Pass mark must be a number from 0 to 100" (BR-E7: at most two decimals; 100.01, -1, "abc" and 33.333 are refused).
  - Results read it with `getExamPassMark()` (`features/examination/settings/queries.ts`).

#### Homeworks ▸

Built Dec 2026 (OQ-10, OQ-11). Admins and teachers share every page here (teachers: T-10, T-11, on every class, OQ-2), each route checking its own role. Homework is session-scoped: the working session's only.

**A-26 Homework list: `/admin/homework`** (`Admin Dashboard/Homework.png`; built from `Homework 2.png`)
- Title "Homework", breadcrumb Home > Homework, **+ Add Homework**.
- Card "Homework" with Select Class → Select Section, Select Subject and Enter Keyword, in the URL (`?class=`, `?section=`, `?subject=`, `?q=`), combined and kept by the pagination. Every keyword word must match the subject, class, section or description.
- The working session's homework, newest date first, 10 per page.
- **Table:** SL, Type (badge: Documents neutral, Quiz primary), Class (Section), Subject, Date, Submission Date, Marks, Document (a download link, or "—"), Action:
  - "?" (Quiz only): the **Questions** modal, each question with its type and mark, the choice options with the correct ones ticked, and "Total: 9";
  - eye: the Submissions page (below);
  - pencil: edit;
  - trash: ConfirmDialog. A homework with submissions can't be deleted: "This homework has submissions and can't be deleted." Otherwise its questions, the homework and its document go in one transaction (the file after the commit). Toast "Homework deleted successfully".

**A-27 Homework add: `/admin/homework/new`** (`Admin Dashboard/Homework add.png`; built from `Homework Add Document.png` and `Homework Add Quiz.png`), and the Edit page `/admin/homework/[id]/edit`
- Title "Homework", breadcrumb Home > Homework > Add New. Card "Homework", subtitle "Select Class, Subject, And Homework Details", three columns.
- Fields:
  - Class * → Section * (ClassSectionSelect) → Subject * (the active subjects of the class-section's active Subject Assign in the working session; changing the class or section clears it)
  - Homework Type * (**Documents** / **Quiz**, OQ-10)
  - Marks * (Documents: a number > 0; Quiz: read-only, the sum of the chosen questions' marks)
  - Status * (default Active)
  - Date * and Submission Date * (on or after Date)
  - Description (optional, up to 5000 characters)
  - Document (optional drop zone: pdf/doc/docx/jpg/png, at most 5 MB; on edit: keep, replace or remove)
- **Quiz only:** a second card "Question List", subtitle "Select The Questions For This Homework.": Question Group (active groups with active questions) → a table Select, Question, Mark, Type of that group's active questions. The choices stay when switching groups; "Selected: 3 questions · 9 marks" sits above the buttons; 1–50 questions. Switching the type to Documents clears them.
- **Edit:** prefilled. Once a student has submitted, Class, Section, Subject, Type, Marks and the questions are read-only, under the banner "Students have submitted this homework, so its class, subject, type, marks and questions can't change." (BR-H6). The server refuses them too. An unknown, invalid or another session's id shows 404.
- Cancel / Submit. Messages: "Select a class", "Select a section", "Select a subject", "Select a homework type", "Marks must be a number greater than 0", "Date is required", "Submission Date is required", "Submission Date can't be before Date", "Select at least one question", and the document messages (5 MB). Toasts "Homework created successfully" / "Homework updated successfully".

**Homework Submissions: `/admin/homework/[id]/submissions`** (no design; built in our design system; the eye on A-26 / T-10)
- Title "Submissions", breadcrumb Home > Homework > Submissions. An unknown, invalid or another session's id shows 404.
- Card "Homework": Class (Section), Subject, Type, Marks, Date, Submission Date, Submitted "12 / 30".
- Card "Students": every student who gets the homework (BR-H3) and anyone else who submitted it, by name, without pagination. Columns:
  - Student - (Admission No);
  - Status: green "Submitted" or red "Not Submitted Yet";
  - Submitted At ("05 Dec 2026, 5:12 AM");
  - Answer: Documents a Download link, Quiz **View answers**, "—" if not submitted;
  - Evaluated Marks.
- **Documents:** Evaluated Marks is an input on each submitted row (0 to the homework's marks, at most 2 decimals; blank = not marked). One **Save**, enabled once a mark changes, saves the changed rows with who marked them and when. Toast "Marks saved successfully".
- **Quiz:** **View answers** opens the "Answers" modal, one question after another:
  - the student's answer: the options with ✓ on the correct ones and ✗ on a wrong choice, the text, or the file;
  - choice questions: their mark, read-only ("Mark: 2 / 2 (auto)");
  - Descriptive and File Submission: a mark input from 0 to the question's mark.
  - **Save** stores the marks. The submission's evaluated marks become the total once every answer is marked; until then the table shows "Pending (2 to mark)".
- Messages: "Marks can't be more than 100", "Marks can't be negative", "Marks can have at most 2 decimals".
- Re-evaluating later is allowed. A save from a page that is out of date is refused: "Someone else saved these marks just now. Reload to see them."

**A-28 Question Group: `/admin/homework/question-groups`** (`Admin Dashboard/Question Group.png`; built from `Question Group 2.png`)
- The name + status page (BR-G1), like Designation: title "Question Group", breadcrumb Home > Homework > Question Group. **Add Question Group:** Name *, Status *, Submit; table SL, Name, Status, Action.
- A group with questions can't be deleted: "This question group has questions and can't be deleted."
- Example data: Class test, Quiz test, General test, Online test, MCQ test.

**A-29 Question List: `/admin/homework/questions`** (`Admin Dashboard/Question List.png`; built from `Question List 2.png`)
- Title "Question List", breadcrumb Home > Homework > Question List, **+ Add Question**.
- Card "Question List" with Enter Keyword (`?q=`: the question text and group).
- Newest first, 10 per page. **Table:** SL, Question Group, Question Type ("Single Choice", "Multiple Choice", "True / False", "Descriptive", "File Submission"), Question, Mark, Status, Action (edit, delete).
- A question used in homework can't be deleted: "This question is used in homework and can't be deleted."

**A-30 Question Create: `/admin/homework/questions/new`** (`Admin Dashboard/Question Create.png`; built from `Question Create 2.png`, `Question Create Type.png` and `Question Create Answer.png`), and the Edit page `/admin/homework/questions/[id]/edit` ("Question Edit")
- Title "Question Create", breadcrumb Home > Homeworks > Question List > Add New.
- **Question card:** Question Type * (Single Choice, Multiple Choice, True / False, Descriptive, File Submission; OQ-11), Question Group * (active groups), Status * (default Active), Mark * (> 0, at most 1000, at most 2 decimals), Question * (1–1000 characters).
- **Answer card**, by type:
  - Single Choice: Total Option * (2–6), Option 1 … Option n * (1–255 characters, all different ignoring case and spaces), Answer * (one option);
  - Multiple Choice: the same, with Answer * as checkboxes (at least one);
  - True / False: Answer * True or False;
  - Descriptive and File Submission: "No answer needed. A teacher marks this question by hand."
  - Changing the type clears the card; lowering Total Option drops the extra options and their answers.
- **Edit:** a question used in homework shows everything read-only but Status, with the banner "This question is used in homework, so only its status can change." (BR-H6). An inactive question stays in the homework that has it. An unused question's options are replaced in one transaction.
- Messages: "Select a question type", "Select a question group", "Question is required", "Mark must be a number greater than 0", "Option 2 is required", "Each option must be different", "Choose the correct answer", "Choose at least one correct answer". Toasts "Question created successfully" / "updated" / "deleted".

#### Students ▸ Student Info

**A-31 Student List: `/admin/students`** (`Admin Dashboard/Student List 2.png`; built Dec 2026)
- Title "Student List", breadcrumb Home > Student List. **Export** and **Bulk Update** (OQ-28) are shown but not built (disabled, "Not available yet"); **+ Add Student** opens A-32.
- **Card header:** the title, **Select Class** (classes with a Class Setup, inactive ones marked "(Inactive)"), **Select Section** (that class's linked sections; disabled until a class is chosen), **Select Department** (every A-49 department by name, inactive ones marked "(Inactive)") and **Enter Keyword**. The filters live in the URL (`?class=`, `?section=`, `?department=`, `?q=`), combine, start again at page 1 and are kept by the pagination and a refresh. A `?department=` that is not a department (not a number, or no such row) is ignored: the list shows every student and the filter "Select Department".
- **Keyword:** up to 5 words; each must match the first name, last name, Admission No, mobile or (1–4 digits) the roll number, ignoring case. "First Last" finds the student.
- Students enrolled in the **working session** only, newest first; 10 per page (10/25/50/100); SL runs on across pages; the pagination shows "…" for long lists.
- **Table:** select-all and row checkboxes (no bulk action yet), SL, Name (32 px photo or the grey default, the name linking to A-55, the Admission No below), Roll No, Department (the name, or "N/A" for a student saved before departments existed), Class (Section) on two lines, Guardian, Gender, Mobile, Status, Action (pencil → A-32 edit, trash). Empty values show "N/A".
- **Delete** asks "Delete Erica Foster?" / "This also deletes the student's login account and documents." / "This cannot be undone." One transaction deletes the student's documents, enrollments, the student, their file rows and the user (sessions and accounts go with it); the files are removed after the commit. Toast "Student deleted successfully". Once attendance, marks or fees point at students (`onDelete: Restrict`), a student with records can't be deleted: "This student has records and can't be deleted. Set the student Inactive instead." Attendance, marks, homework submissions, leave requests and student fees do (Dec 2026).
- Export will download the **current filtered list**. The file format is OQ-28.

**A-32 Student Create: `/admin/students/new`** (`Admin Dashboard/Student Create 2.png`); Student Edit at `/admin/students/[id]/edit` (`Admin Dashboard/Student Edit.png`). The design notes below; what was built follows them.
- **+ Import** button: bulk import, no design (OQ-28).
- **Basic Information:** Admission No *, Roll No *, First Name *, Last Name *, Arabic Name (OQ-32), Date Of Birth *, Gender, Religion, Blood (group), Category (Student Category), Status *, Image (100×100 px).
- **Academic Information:**
  - Department *, Class *, Section *, Shift, Admission Date *
  - **Attend School Previously** (checkbox) → shows Previous School Information (textarea) and Previous School Documents (file).
- **Guardian:** Select Guardian * (existing guardian; guardians are managed under Student Info ▸ Guardian, OQ-7).
- **Contact Information:** Mobile, Email, Residence Address, Emergency Contact.
- **Other Information:**
  - Place Of Birth, Student Nationality, CPR Number (OQ-32), Student Spoken Language At Home
  - ID Certificate, Health Status
  - Rank In Family (default 1), Number Of Brothers/Sisters (default 0)
- **Account Information:** Username *; Password: **Default Password** or **Custom Password** (password field shown when Custom is selected; see 3.5 and OQ-24).
- **Upload Documents:** **+ Add** rows of Name * + Document (file) + delete.
- Cancel / Submit.
- **Saving** creates in one transaction: the student, the auth user (role = student), and the enrollment for the working session (class, section, shift, roll no).
- **Built (Dec 2026):**
  - Titles "Student Create" (Home > Student List > Add New) and "Student Edit" (Home > Student List > Edit, button **Update**). An unknown or invalid id shows 404. **+ Import** is shown but disabled. Cards in 4 / 2 / 1 columns; Cancel and Submit at the bottom right. The design's typos "Residance" and "Sponken" are fixed (10.3).
  - **Fields and messages** (one Zod schema for form and server; every field trimmed, empty optional fields saved as NULL):
    - Admission No * (1–20 letters, digits or hyphens; unique ignoring case: "A student with this Admission No already exists"). Roll No * (1–9999; unique in the class-section of the working session: "Roll No 14 is already used in Three (B)").
    - First Name *, Last Name * (1–50), Arabic Name (≤ 100, typed right to left when Arabic), Date Of Birth * (a real date in the past, after 1900: BR-P2), Gender (Male, Female), Religion (Islam, Hindu, Christian, Buddhist, Other), Blood (A+ … O−), Category (active student categories), Status * (default Active), Image (100 X 100 Px; BR-G5).
    - **Department *** is the first field of Academic Information: the active A-49 departments by name (BR-G2), placeholder "Select Department" ("Department is required"; a department deleted or made inactive meanwhile: "The selected department is no longer available"). On Edit the student's own department stays offered and chosen when it has become inactive, as "Name (Inactive)", and saves unchanged. A student saved before departments existed starts on "Select Department" and gets one at the next save. With no active department the field says "No active departments yet. Add one in Staff ▸ Departments." The same list as staff (OQ-27).
    - Class * and Section * (`ClassSectionSelect`), Shift (active shifts), Admission Date * (not in the future, not before the Date Of Birth).
    - **Attend School Previously** shows Previous School Information (≤ 1000) and Previous School Documents (one document, BR-G5). Unticking and saving clears both and deletes the file.
    - **Select Guardian *** is a searchable list of the active guardians, "Name (Mobile)" ("Guardian is required"). Choosing one shows a **Siblings** card: "Siblings N", "Students already linked to this guardian", and one card per student (Roll No, Class, Date Of Birth, Admission Date, Email, Mobile). The design's Siblings Discount card is left out (fees).
    - Mobile and Emergency Contact use the guardian mobile rule; Email is valid and unique among **all** users ("This email is already used by another account"). Residence Address ≤ 255, the other text fields at their column sizes (6.2). Rank In Family default 1 (1–20); Number Of Brothers/sisters default 0 (0–20).
    - **Account Information** (Create only): Username (empty → the Admission No; "This username is already taken"), **Default Password (123456)** or **Custom Password** (Password and Confirm Password, 3.5 policy, "Passwords do not match"). Student Edit shows the username read-only and no password fields (3.5).
    - **Upload Documents:** **+ Add** rows of Name * + Document + trash. A file without a name: "Name is required"; a name without a file: "Choose a file". At most 5 new documents and 20 MB of new files per save (BR-G5). On Edit the saved documents are listed with a download link and a trash button; a removed document's file is deleted.
  - **Saving (BR-P5):** the file rows, the user and its credential account (hashed by Better Auth's own hasher, as the seed does), the student, the enrollment and the documents are written in **one transaction**; new files are written first and deleted again if it fails. The login email is the student's email, or `<username>@students.invalid`. Edit keeps the user's name and login email in step, upserts the working session's enrollment, and replaces or removes files after the commit. Setting **Inactive** ends the student's sessions in the same transaction (BR-P6).
  - After saving: back to the list with "Student created successfully" / "Student updated successfully".

**A-55 Student Details: `/admin/students/[id]`** (`Admin Dashboard/Student Details Profile.png`, … Guardian, Fees, Result, Exam, Attendance, Leave; built Dec 2026)
- Title "{Full Name} Details View", breadcrumb Home > Student List > {Full Name}. An unknown or invalid id shows 404. The same page component serves T-18.
- **Cards:** Class Section ("Three - (B)" in the working session, or "Not enrolled"), Attendance, Admission Date ("03 Oct 2026"), Due Fees ("Outstanding balance").
  - **Due Fees (built Dec 2026, Fees part 3):** the Total Due of the Fees tab: what the student owes in the working session today, fines included ("$146.13", or "$0.00" with no fees).
  - **Attendance (built Dec 2026):** the working session's daily attendance percentage (BR-T6: "95.38%", or "—" with no counted day; 2 decimals, not the design's 12 digits) and "<n> Leaves" below: the days of the student's APPROVED leave requests in the working session ("3 Leaves"; built with the Leave module, Dec 2026).
- **Header:** the photo (or the grey default), the name, "Admission No: …", "Roll: …"; **Edit** (→ A-32) and **Delete** (the A-31 confirmation, then back to the list).
- **Tabs:** Profile, Guardian, Fees, Result, Exam, Attendance, Leave (the design's Siblings tab is left out: Student Edit shows the siblings). `?tab=` in the URL; only the open tab is loaded; an unknown tab opens Profile.
  - **Profile:** Personal Details (under it the name): Name, Admission Number, Date Of Birth, Gender, Department. Contact Details (under it the mobile): Mobile, Email, Nationality, Place Of Birth, Address. Empty values show "N/A".
    - **Promotion History (built Dec 2026, with A-34; no design):** a card under the details, for admins and teachers (T-18): every promotion of the student, in every session, newest first: Date ("22 Dec 2026"), From and To ("One (A), Roll 5"), Session ("2026", or "2026 → 2027" for a promotion into the next session) and Result (the Final Exam's result when promoted: Pass / Fail / Pending badge). None: "No Data Available".
  - **Guardian:** Father Details (Name, Phone, Profession, Nationality), Mother Details (Name, Phone, Profession), Guardian Details (Name, Phone, Email, Relation, Profession). The guardian record has no father or mother email, so those rows are left out.
  - **Fees:** Fees Overview (Total Fees, Total Paid, Total Due, Total Discount, Total Fine) and the table SL, Group, Type, Due Date, Amount ($), Discount ($), Tax ($), Payable ($), Status, Fine Type, Percentage, Fine ($).
    - **Built (Dec 2026), as `Student Details Fees 2.png`:** the student's fees in the working session (the fees assigns of that session), read-only for admins and teachers (T-18). The tiles as dollars ("$1,575.00"): Total Fees, Total Paid, Total Due, Total Discount and Total Fine of BR-F3 (with payments since Fees part 4: Total Paid = the active payments' totals, Total Fine = their saved fines + today's fines of the unpaid fees, Total Due = the unpaid fees' Payable + today's fine); the top **Due Fees** card shows the same Total Due. The table by due date (then type): Due Date "10 Jan 2026", the money cells as "1,200.00" (the headers say $), Status as a pill (Unpaid red, Partial yellow, Paid green), Fine Type (None / Percentage / Fixed) and Percentage ("2.5", "0") from the fees master, Fine ($) today's fine for an unpaid fee and the fine saved on its payment for a paid one (a paid row shows its payment's amount, discount and tax, BR-F2); 10 per page (`?page=` beside `?tab=`); "No Data Available" with none.
  - **Result:** Subject Code, Subject Name, Type, Mark, Grade (the per-exam total cards come with the Examination module).
    - **Built (Dec 2026):** one table per exam type of the working session with at least one of the student's marks in their class-section, titled by the exam type; Type is Theory / Practical; Mark is "77 / 100", "Absent" (red) or "-" (not entered). Under each table: Total and Percentage (of the subjects with marks), GPA and Result (Pass / Fail badge); while a subject has no marks the result is "Incomplete" and the GPA "-" (BR-E4, BR-E5).
    - **Class-sections left (Dec 2026, A-34):** a student promoted with SAME during the session keeps the results of the class-section they left: those tables follow the current class-section's, titled with it, "Final Exam: One (A)" (newest move first; a class-section left twice is shown once). `studentClassSections()` in `features/students/enrollment.ts` lists the current class-section and those left, each with its roll; S-09 uses it too.
  - **Exam:** Exam Title, Class (Section), Subjects, Total Mark, Mark Distribution.
    - **Built (Dec 2026):** the Exam Assigns of the student's class-section in the working session, as the Exam Assign list shows them.
  - **Attendance:** Attendance Overview (Total, Attended, Absent, Late, Half, Leave) and Date, Attendance, Note.
    - **Built (Dec 2026), as `Student Details Attendance 2.png`:** the student's daily attendance in the working session (OQ-39: subject attendance is left out). Total = the days with a record but Holiday and Leave (as BR-T6; OQ-22); Attended = Present + Late + Half Day; Absent, Late, Half; Leave = the Leave records (approved leave, BR-T5). The table lists every record, newest first ("Tuesday 1 December 2026", "Present"/"Holiday"…, the note), 10 per page (`?page=` beside `?tab=`); the design's oldest-first order is not used.
  - **Leave:** Leave Overview (Total Request, Approved, Pending, Rejected) and Date, Type, Days, Status, Request By, Approved By.
    - **Built (Dec 2026), as `Student Details Leave 2.png`:** the student's leave requests in the working session (the session each request stores): the tiles count them by status; the table lists them newest first: Date "20 Dec 2026 – 22 Dec 2026", Type, Days, Status (badge: PENDING yellow, APPROVED green, REJECTED red), Request By, Approved By ("—" while Pending); 10 per page (`?page=` beside `?tab=`); "No Data Available" with none. Read-only for admins and teachers (T-18); no attachment is shown (admins and the student only, BR-G5).
  - Result and Exam show "No Data Available / Please Add New Entity Regarding This Table" when the student has no enrollment in the working session or nothing to show yet.

**A-33 Student Category ("Category List"): `/admin/students/categories`** (`Admin Dashboard/Student Category 2.png`; the older `Student Category.png` says "Sr No" and has the "Eregular" typo)
- Two-panel page. **Add Student Category:** Name *, Status *.
- **Built (Dec 2026), as `Student Category 2.png`:** the same page as A-02 (BR-G1 names, list, edit, delete), without checkboxes, so no bulk delete.
  - The page title, the breadcrumb ("Home > Category List") and the table card say **Category List**; the form card says **Add Student Category**.
  - **Table:** SL, Name, Status, Action (Edit, Delete). "SL" is this design's label for the serial number (Sr No on the other pages); it runs on across pages. Name gets the wide column, as designed. Rows are ordered by id, oldest first; 10 per page (10/25/50/100), `?page=` and `?perPage=` in the URL.
  - **Edit** (no design): the pencil loads the row into the left form, titled **Edit Student Category**, with **Cancel** and **Update**. The row is highlighted. Cancel, or a successful update, returns the form to an empty **Add Student Category**. An update changes the same record; it never adds one.
  - **Messages:** "Name is required", "Name must be 100 characters or less", "A student category with this name already exists" (any case or spacing; also when the unique index refuses), "Status is required". Toasts "Student category created successfully" / "updated successfully" / "deleted successfully". Delete asks "Delete this student category?" / "This cannot be undone." (Cancel / Delete). A record deleted meanwhile gives "This student category no longer exists" and the list refreshes.
  - **Delete:** `student.student_category_id` is nullable (Category is optional on Student Create) with `onDelete: Restrict`. A category that students use can't be deleted: "This student category is used by students and can't be deleted." (BR-G3).
  - Student Create's Category dropdown lists the active categories only (BR-G2), in the list's order (`listActiveStudentCategories()`).
  - Sidebar: Students ▸ Student Info ▸ Student Category (4.1).

**A-34 Promote Students ("Promote List"): `/admin/students/promote`** (`Admin Dashboard/Promote Students.png`)
- Current: Class *, Section *.
- **Promote Students In Next Session:** Promote Session *, Promote Class *, Promote Section *. **Search** button.
- Search loads the students of the current class-section, each with a checkbox (all ticked by default). **Promote** creates their enrollment in the target session, class and section.
- The result list is not designed. Roll numbers and pass/fail rules for promotion are OQ-37.
- **Built (Dec 2026), as `Promote Students 2.png` (given with the task; the repo has only the empty form, `Promote Students.png`):** admin only. Sidebar Students ▸ Student Info ▸ Promote Students, current on its page. Title "Promote List", breadcrumb "Home > Promote List".
  - **Card "Promote Student":** Class *, Section * (the working session's class-section, from Class Setup); the heading "Promote Students In Next Session"; Promote Session * ("Select Session", then **SAME** = the working session, "2026 (Current)" when it is the current one, and **NEXT** = the name + 1, "2027"), Promote Class *, Promote Section *. The hint under Promote Session: SAME "Students move to the new class now."; NEXT "Adds their 2027 class. Students see it when 2027 becomes the current session." (if that session is already the current one: "… 2027 is the current session, so students see it now."). An inactive next session is refused at Search: "Session 2027 is inactive." **Search** checks every field ("Select a class", "Select a section", "Select a session") and puts the choices in the URL (`?class=&section=&session=SAME|NEXT&toClass=&toSection=`). The same class and section is refused for SAME ("Choose a different class or section") and allowed for NEXT (a student repeating the year).
  - **Card "Promote List":** the Active students with an Active enrollment in the chosen class-section, by roll. For NEXT, students who already have a class in the next session are left out, with the note "3 students already have a class in 2027 and aren't listed." Above the table: "Promote List", **Select All** (every row on every page) and "12 of 14 selected". Columns: ☐, Admission No, Student Name (photo + name), Guardian Name, Mobile Number (the guardian's), Result, Roll. Nothing is ticked at first (the design; not the "all ticked" above). **Result** is information only (OQ-37): the Final Exam of the from class-section in the working session, as the Marksheet computes it (`buildMarksheet()`): Pass (green) / Fail (red) when every subject has the student's entry, else Pending (grey). **Roll** is a text box prefilled with the current roll. Rows are paged in the browser, 10 per page; ticks and typed rolls survive a page change. None: "No Data Available".
  - **Promote** (disabled until a tick and while sending) asks "Promote 12 students from One (A) to Two (B)?" (NEXT: "… to Two (B) in 2027?") with the hint (Cancel / Promote, "Promoting…"). Success: the toast "12 students promoted to Two (B)", the list reloads and the ticks clear.
  - **Rolls (BR-P1, BR-P9):** "Roll No is required"; the Student form's range message; "Roll No 5 is entered twice"; "Roll No 5 is already used in Two (B)" (a student moving out of Two (B) in the same request frees their roll). Every row's message shows at once, under its roll, and the first page with one opens. Nothing is saved while one is wrong.
  - **The save (`promoteStudents`):** one transaction for the whole request: every ticked student or none. The working session must still be the one the page showed, both class-sections Active in an Active Class Setup, each student Active with an Active enrollment in the from class-section (the students' rows, then their enrollments, are locked `FOR UPDATE` in id order first); NEXT: none may have a class in the next session yet. Otherwise "The student list has changed. Search again and retry." **SAME** updates the enrollment's class, section and roll now; **NEXT** adds the enrollment in the next session (the shift copied) and leaves the working session's unchanged; the next session is created in the same transaction when it has no row (Active, never current). Each student gets one `student_promotion` row with the result computed again on the server. A unique index refusal or a deadlock between two admins runs the request once more, so its checks say what changed (two clicks promote once). Attendance, marks, homework, leave and fees keep the class-section they were saved with; `is_current` is never changed. There is no undo screen.

**A-53 Parent List: `/admin/guardians`** (`Admin Dashboard/Guardian List.png`; built Dec 2026)
- Needed because A-32 requires an existing guardian (BR-P3). A guardian is a data record with no login (OQ-7).
- **Header:** title "Parent List", breadcrumb Home > Parent List. **Export** (not built yet: disabled, "Not available yet") and **+ Add Guardian** (→ A-54).
- **Card "Parent List"** with an **Enter Keyword** search box in its header: `?q=` matches the name or the email ignoring case, and the phone's digits when the keyword is written like a phone number. Debounced (300 ms), starts again at page 1, kept by the pagination and a refresh. No match → "No Data Available".
- **Table:** select-all and row checkboxes (no bulk action yet), SL, Name (32 px round photo, or a grey default avatar, then the name), Childs ("Student Name - Admission No" per line, as on T-17; "N/A" when none), Phone (as typed), Email, Place Of Work, Position, Address, Status, Action (pencil, trash). Empty values show "N/A". Newest first; server pagination; SL runs on across pages; the table scrolls sideways on narrow screens.
- **Delete** asks "Delete this guardian? This cannot be undone." and also deletes the guardian's photo files. `student.guardian_id` is required (BR-P3) with `onDelete: Restrict`: a guardian with students is refused: "This guardian has students and can't be deleted."

**A-54 Parent Create / Parent Edit: `/admin/guardians/new`, `/admin/guardians/[id]/edit`** (`Admin Dashboard/Guardian Create.png`; built Dec 2026)
- Titles "Parent Create" (breadcrumb Home > Parent Create > Add New, the middle crumb linking to the list) and "Parent Edit" (Home > Parent List > Edit, button **Update**). An unknown or invalid id shows 404.
- Left out of the design: the "Import From Staff" dropdown and the whole **Account Information** card (a guardian has no login, OQ-7). **+ Import** is shown but not built (disabled, "Not available yet").
- **Card "Basic Information"** (4 columns on desktop, 2 on tablet, 1 on a phone): Father Name | Father Mobile | Father Profession | Father Image; Mother Name | Mother Mobile | Mother Profession | Mother Image; Father Nationality | Father ID | Mother ID | Status * (default Active; the design shows Inactive).
- **Card "Contact Information":** Guardian Name * | Guardian Mobile * | Guardian Profession | Guardian Image; Guardian Email | Guardian Address | Guardian Relation | Position; Place Of Work (full width). Placeholders as designed ("Enter Father Name", "Father Nationality", "Job Title Or Designation", "Company/Organization Name"…).
- **Images:** "Choose image…" with a Browse button, then a 100×100 preview. On the edit page the saved photo shows and stays unless a new one is chosen; a replaced photo's file is deleted (BR-G5).
- **Validation** (one schema for form and server):
  - "Guardian Name is required", "Guardian Mobile is required", "Status is required".
  - Mobile numbers (guardian, father, mother): 7–20 characters of digits, spaces, `+`, `-` and round brackets, with at least 7 digits; otherwise "Enter a valid mobile number".
  - "A guardian with this mobile number already exists", compared by digits ("000-111-0001" is "0001110001").
  - "Enter a valid email address"; the email is saved in lower case.
  - "{Field label} must be N characters or less" (the column sizes in 6.2).
  - Images: "Image must be a JPG, PNG or WEBP file", "Image must be 2 MB or smaller".
  - Every field is trimmed; an empty optional field is saved as NULL.
- Cancel and Submit sit below the cards. After saving: back to the list with "Guardian created successfully" / "Guardian updated successfully".

**T-17 Parent List (teacher, read-only): `/teacher/guardians`** (`Teacher Dashboard/Guardian List.png`; built Dec 2026)
- The A-53 list without + Add Guardian, checkboxes or Action: search, pagination and Export (not built) only. Sidebar: Students ▸ Student Info ▸ Guardian (4.1).
- Teachers see every guardian until OQ-2 decides the teacher scope (`teacherGuardianScope()` in `permissions.ts`), and the guardians' photos through `/api/files` (`canViewFile`).

**T-18 Student Details (teacher, read-only): `/teacher/students/[id]`** (built Dec 2026)
- A-55 without Edit and Delete; the breadcrumb's Student List goes to T-02. A student outside the teacher scope (OQ-2, `teacherStudentScope()`) shows 404, as an unknown id does.

#### Online Admission ▸

**A-35 Online Admission list: `/admin/online-admission`** (`Admin Dashboard/Online Admission.png`)
- Filters: Class, Section, keyword.
- **Table:** Sr No, Student Name (photo + name + application no), Class (Section), Date Of Birth, Mobile, Guardian Name, Guardian Mobile, Action (Edit, Delete).
- Edit opens the application fields from P-03 (no design).
- Approve, reject and convert to student: OQ-8.

**A-35 as built** (styled like `online-admission-applications.html`; `features/admission/applications`). Admin only (layout, pages, actions and the file route).
- Sidebar: Students ▸ **Online admission ▸ Applications** (current on the View page too). "Admission fees" stays unavailable.
- Title "Online Admission", breadcrumb "Home > Online Admission". **Every session's** applications (they are usually for next year), newest first, 10 per page, "No Data Available" when empty.
- **Filters (in the URL):** Class (classes with a Class Setup), Status (All, Pending, Approved, Rejected), and the keyword (student name, application no, guardian name or phone, email; every word must match).
- **Columns:** SL, Student Name (photo or initials, the name, the application no below), Class (Section) ("One (A)", the session below), Guardian Name, Guardian Phone, Submitted Date ("09 Dec 2026"), Status (Pending yellow, Approved green, Rejected red), Action: eye (View), Change status, trash (Delete).
- **View `/admin/online-admission/[id]`** (unknown id → 404): cards Application (number, submitted date and time, status, Reviewed By with the date), Student (photo and every field), Academic (session, class, section, shift), Previous School, Document (name + Download), Guardian, Father, Mother (with photos); buttons **Change status**, **Delete** (then back to the list) and **Back**. No Edit (no design).
- **Change status:** a dialog with Pending / Approved / Rejected and Save, and the note "Approving doesn't create a student yet." Approved or Rejected records who and when (Reviewed By); Pending clears them. Toast "Status updated successfully".
- **Delete:** asks "Delete the application of Ayaan Hossain (ADM-2026-0001)?" with "The application and any photos or document sent with it will be deleted." and "This cannot be undone." (the shared delete dialog's wording); deletes the file rows and the application in one transaction, then the stored files. Toast "Application deleted successfully".
- **Files:** `GET /api/admission-files/[id]`: 401 signed out, 403 for teachers and students, 404 unknown; photos inline, the document downloaded with its original name; the same safety headers as `/api/files/[id]` (`lib/file-response.ts`: the stored type, nosniff, private cache).
- **Guards (BR-G3):** a class, section or shift that any application uses can't be deleted ("This class has online applications and can't be deleted."), asked after the earlier checks. Deleting the applications frees it.

**A-36 Admission Fees: `/admin/online-admission/fees`** (`Admin Dashboard/Admission Fees.png`)
- Two-panel page. Card titles are fixed to "Add Admission Fee" and "Admission Fees".
- Form: Fees Group * (only groups flagged Online Admission Fees), Class *, Section *, Description.
- **Table:** Sr No, Name, Class, Section, Amount ($), Action.
- Where Amount comes from is OQ-9.

#### Attendance ▸

**A-37 Daily Attendance: `/admin/attendance/daily`** (`Admin Dashboard/Daily Attendance.png`)
- **Attendance Statistics** cards for the selected class-section and date: Total Students, Present Today, Absent Today, Late Today, Half Day Today.
- **Filtering:** Class *, Section *, Department (optional), Date * (default today) → **Search**.
- After Search, an **entry grid** shows one row per enrolled student: Roll, Name, Admission No, and status choices **Present / Absent / Late / Half Day / Leave**. Rows default to the saved status, or to Present if none is saved yet. Submit.
- The grid itself is not designed (OQ-21).
- **Built (Dec 2026), as `Daily Attendance 2.png`:** admin and teacher (OQ-21: one page, the same rights, any past date; `/teacher/attendance/daily` is T-03). Title "Attendance", breadcrumb "Home > Attendance".
  - **Attendance Statistics:** Total Students ("In Selected Class Section"), Present, Absent, Late, Half Day ("Present Today"…): the saved records of the listed students on that date (BR-T4); all 0 before a search, refreshed after a save.
  - **Filtering:** Class * → Section * (Class Setup's sections), Select Department (optional; the active departments), Date * (default today; "Date can't be in the future") → Search, kept in the URL (`?class=&section=&department=&date=`).
  - **Card "Attendance"** after a search: a **Holiday** checkbox, then the table Student Name, Roll No, Admission No, Class (Section), Attendance (radios Present · Late · Absent · Half Day), Note (optional, at most 255 characters). Rows start with the saved status and note, or Present. With saved records the banner "Attendance was already taken for this date. Submitting updates it."; with no students "No active students in this class and section.".
  - **Holiday** saves every listed student as HOLIDAY (notes cleared) and disables the rows. It is disabled while a Department is chosen ("Clear Department to mark a holiday"), and loads ticked when every saved record of the class-section on that date is HOLIDAY.
  - **Submit:** the server lists the students again (BR-T2) and refuses any other id; one transaction of upserts on (student, date) that also store the session, class and section; toast "Attendance saved successfully".
  - **Approved leave (built Dec 2026, BR-T5, OQ-22):** a student whom an APPROVED leave request covers on the date shows an **"On Leave"** badge by the name and a fifth radio, **Leave**; the row starts as Leave when no record is saved for that date (a saved status is never replaced, and the badge still shows). Other rows have no Leave radio. Holiday still covers every row. Submit accepts Leave only for a student on approved leave that day; otherwise, under that row: "Leave can be chosen only for students on approved leave." Approved leave never writes attendance itself.

**A-38 Subject Attendance: `/admin/attendance/subject`** (`Admin Dashboard/Subject Attendance.png`)
- Same as A-37, with an extra **Leave Today** card.
- Filtering: Date *, Class *, Section *, Subject * → Search → entry grid per student for that subject on that date.
- How subject attendance relates to daily attendance is OQ-39.
- **Built (Dec 2026), as `Subject Attendance 2.png`:** admin and teacher (`/teacher/attendance/subject`; OQ-21). Title "Subject Attendance", breadcrumb "Home > Subject Attendance". The five A-37 cards plus Leave ("Leave Today": the saved Leave records, BR-T5). Filtering: Date * (starts empty, "Select a date"), Class *, Section *, Subject * (the Active subjects of the class-section's Active Subject Assign in the working session) → Search. The A-37 table without Holiday, with A-37's "On Leave" rows and Leave radio (BR-T5); one record per student, subject and date; toast "Subject attendance saved successfully". OQ-39: it never changes daily attendance, the reports or the percentage.

**A-39 Daily Attendance Report: `/admin/attendance/report`** (`Admin Dashboard/Daily Attendance Report.png`)
- Filtering: View * (**Details View / Short View**), Class *, Section *, Month (YYYY-MM), Date, Roll Number → Search.
- The result layout is not designed (OQ-20). Proposed meaning:
  - **Short View:** per-student totals (P / A / L / HD / Leave) for the month.
  - **Details View:** a day-by-day grid.
- **Built (Dec 2026), as `Daily Attendance Report 2.png` (OQ-20 answered for attendance):** admin and teacher (`/teacher/attendance/report` is T-15). Title "Attendance", breadcrumb "Home > Attendance". Daily attendance only (OQ-39).
  - **Filtering:** View * (Details View / Short View; default Details View), Class *, Section *, Month (default this month; Short View only), Date (default today; Details View only), Roll Number (optional, 1–9999); **Reset** (back to the defaults) and **Search**, all in the URL. A future date or month is refused ("Date can't be in the future", "Month can't be in the future").
  - **Students:** those with a record stored for this class-section in the working session on that date or in that month, plus the students listed today without one; by roll. A student who has since left the class-section keeps their rows, with Roll "—", listed last.
  - **Card "Attendance":** Print Now and PDF Download, then the sheet (paper-white): the school header, "ATTENDANCE REPORT", and Class, Section, Date/Period ("19 Dec 2026" or "December 2026"), Total Students, Printed At.
  - **Details View:** boxes Total Students, Present (P), Late (L), Absent (A), Half Day (F); the table Student Name, Roll No, Admission No, Class (Section), Attendance (a coloured label, "Not taken" without a record), Date, Note; 10 per page on screen.
  - **Short View:** the legend "Status: P Present · L Late · A Absent · F Half Day · H Holiday · LV Leave" (LV added with the Leave module, Dec 2026; S-10 shows the same legend) and the month; a grid of students (name + roll, sticky) × days 1…N (a coloured letter, or "–") and a last column "%" (BR-T6). It scrolls sideways on screen. No boxes and no pagination.
  - **Roll Number** shows that student only; unknown: "No student with roll 99 in One (A)."; nothing at all: "No Data Available".
  - **Print and PDF** have every row, not just the page on screen: Print is A4 landscape with only the sheet; the PDF fits the page width and goes on to more A4 landscape pages, cut between rows (`downloadSheetPdf` with `fit: "width"`; the other PDFs are unchanged). File `attendance-report-<class>-<section>-<date or month>.pdf`.

#### Leave ▸

**A-40 Leave Type: `/admin/leave/types`** (`Admin Dashboard/Leave Type.png`)
- Two-panel page.
- **Add Leave Type:** Name *, Status *, Description. **No Role field** (OQ-22, answered Dec 2026): every type is saved with role Student; the `role` column stays for teacher leave (OQ-6).
- **Table:** Sr No, Name, Short Desc, Role, Status, Action.
- **Built (Dec 2026), as `Leave Type 2.png`:** admin only. Title "Leave Type", breadcrumb "Home > Leave Type"; two-panel page like Designation. "Add Leave Type": Name * (BR-G1), Status * (default Active), Description ("Enter Description", at most 500 characters), Submit; Edit loads the row into the form, with Cancel. Table "Leave Type": SL, Name, Short Desc (cut to about 60 characters with "…", the full text on hover; "N/A" without one), Role ("Student"), Status (pill), Action (edit, delete); 10 per page. Delete asks first; a type used by a request can't be deleted: "This leave type is used by leave requests and can't be deleted.". Toasts "Leave type created/updated/deleted successfully". The base seed adds "Student Sick Leave" ("Student Sick Leave Type") and "Emergency Leave" (insert-only).

**A-41 Leave Request list ("Request Log"): `/admin/leave/requests`** (`Admin Dashboard/Leave Request.png`)
- **+ Add Leave Request** button.
- **Table:**
  - Sl No, Student / requester name
  - Date (range + "(n Days)"), Leave Type
  - Status pill (**PENDING / APPROVED / REJECTED**)
  - Requested By, Approved By
  - Attachment (link or "No Attachment")
  - Action: Edit, Delete, and **Approve / Reject** (pending requests only)
- **Built (Dec 2026), as `Leave Request 2.png`:** admin only; teachers are redirected (student leave only, OQ-22). Title "Leave Request", breadcrumb "Home > Leave Request", "+ Add Leave Request". The working session's requests, newest first, 10 per page: Sl No, Student, Date ("20 Dec 2026 – 22 Dec 2026 / (3 Days)"), Leave Type, Status (badge PENDING yellow, APPROVED green, REJECTED red), Requested By, Approved By ("—" while Pending), Attachment ("View" or "No Attachment"), Action (edit, delete). There are no separate Approve / Reject buttons: the admin sets the status in Edit (OQ-22). Delete asks "Delete Emily Parker's leave request for 20 Dec 2026 – 22 Dec 2026?" ("The request (and its attachment) will be deleted."); the file leaves the disk after the commit. Toast "Leave request deleted successfully". The attendance guard (BR-T5) can refuse the delete.

**A-42 Leave Request add: `/admin/leave/requests/new`** (`Admin Dashboard/Leave Request add.png`)
- Fields:
  - Select Role *
  - Select Class *, Select Section, Select Student (shown when Role = Student)
  - Leave Type * (filtered by role)
  - Start Date *, End Date *
  - Select Status * (Pending / Approved / Rejected)
  - Description, Attachment
- Cancel / Submit.
- When Role = Teacher, a staff selector replaces class/section/student (OQ-6, OQ-22).
- **Built (Dec 2026), as `Leave Request Add 2.png`:** admin only, at `/admin/leave/requests/new` and `/admin/leave/requests/[id]/edit` (an unknown id, or a request of another session, shows 404). Card "Add Leave Request" / "Edit Leave Request", breadcrumb "Home > Leave Request > Add New". Fields in the design's 4 columns: Select Role * (Student, disabled: student leave only), Select Class * → Select Section * (Class Setup's sections) → Select Student * (type to filter; the actively enrolled students of that class-section in the working session, "Emily Parker (2023316)"), Leave Type * (Active types; a saved inactive one shows "(Inactive)"), Start Date *, End Date *, Select Status * (Pending / Approved / Rejected; default Pending), Description (at most 1000 characters), Attachment (PDF, JPG or PNG, at most 5 MB; on edit keep, replace or remove). Edit prefills the class, section and student from the request; the student stays chosen even when no longer enrolled. Cancel / Submit ("Update" on edit). Messages: "Select a class", "Select a section", "Select a student", "Select a leave type", "Start Date is required", "End Date is required", "End Date can't be before Start Date", "A leave request can be at most 60 days", "Select a status"; overlap: "Emily Parker already has a pending or approved leave for 21 Dec 2026 – 23 Dec 2026." (the existing request's dates). Toasts "Leave request created/updated successfully". The request stores the working session; Days are counted on the server; Requested By = the admin on create; Approved By as BR-L4.

#### Finance ▸ Fees

**A-43 Fees Group: `/admin/fees/groups`** (`Admin Dashboard/Fees Group.png`)
- Two-panel page.
- **Add Fees Group:** Name *, Status *, Description, **Online Admission Fees** checkbox (marks the group as an admission fee).
- **Table:** Sr No, Name, Description, Status, Action.
- **Built (Dec 2026), as `Fees Group 2.png`:** admin only. Title "Fees Group", breadcrumb "Home > Fees Group"; two-panel page like Leave Type. "Add Fees Group": Name * ("Enter Name", BR-G1), Status * (default Active), Description ("Enter Description", optional, at most 500 characters, blank saved as NULL), Online Admission Fees ☐ Yes, Submit; Edit loads the row into the form ("Edit Fees Group", Cancel and Update). Table "Fees Group": SL, Name (with a small **"Admission"** tag when Online Admission Fees is ticked, BR-F6), Description (the whole text, wrapping; "—" when empty), Status (pill), Action (edit, delete); sorted by id, Show [10] Per Page and the page buttons, "No Data Available" when empty. Messages: "A fees group with this name already exists", "Description must be 500 characters or less"; toasts "Fees group created/updated/deleted successfully". Delete asks first ("Delete this fees group?"). A group that a fees master of any session uses can't be deleted: "This fees group is used by fees masters and can't be deleted." (BR-G3; the foreign key refuses it too). The base seed adds the design's seven groups (the first five flagged Online Admission Fees; "Monthly fees", "Exam fees"), insert-only.

**A-44 Fees Type: `/admin/fees/types`** (`Admin Dashboard/Fees Type.png`)
- Two-panel page. **Add Fees Type:** Name *, Code, Description, Status *.
- **Table:** Sr No, Name, Code, Description, Status, Action.
- **Built (Dec 2026), as `Fees Type 2.png`:** admin only. Title "Fees Type", breadcrumb "Home > Fees Type"; the same two-panel page as Fees Group. "Add Fees Type": Name * (BR-G1), Code ("Enter Code"), Description, Status *, in that order. **Code rule:** optional; trimmed and saved in UPPER CASE (" zz-1 " is saved as "ZZ-1"); 1–20 characters, only letters, numbers and "-"; unique ignoring case; blank is saved as NULL, so any number of types can have no code. Table "Fees Type": SL, Name, Code ("—" when empty), Description ("—" when empty), Status, Action; paging as Fees Group. Messages: "A fees type with this name already exists", "A fees type with this code already exists" (both shown together when both clash), "Code can only use letters, numbers and hyphens", "Code must be 20 characters or less"; toasts "Fees type created/updated/deleted successfully". A type that a fees master of any session uses can't be deleted: "This fees type is used by fees masters and can't be deleted." (BR-G3; the foreign key refuses it too). The base seed adds 16 types: Admission fee (ADM), January–December tuition (TUI-JAN … TUI-DEC), First term, Mid term and Final exam fee (EXM-1, EXM-2, EXM-3), insert-only; a seed type whose code another type already has is skipped.

**A-45 Fees Master list: `/admin/fees/masters`** (`Admin Dashboard/Fees Master.png`)
- **+ Add** button, search.
- **Table:** Sr No, Group, Type, Due Date, Amount ($), Fine Type, Percentage, Fine Amount ($), Status, Action.
- **Built (Dec 2026), as `Fees Master 2.png`:** admin only; teachers and students are sent to their own dashboards. Session-scoped: the working (top-bar) session's fees masters, newest first, Show [10] Per Page and the page buttons. Title "Fees Master", breadcrumb "Home > Fees Master", **+ Add** → /new. Card "Fees Master" with **Search** (`?q=`): the keyword, any case, its spaces collapsed, inside the group's or the type's name ("Exam fees" finds that group's rows, not every exam-fee type of a group with "fees" in its name); kept by paging and a refresh. Columns: SL, Group, Type, Due Date ("14 Jan 2027"), Amount ($) ("1,200.00"), Fine Type (None / Percentage / Fixed), Percentage ("0", "10", "2.5"), Fine Amount ($) ("12.00"), Status (pill), Action (edit, delete); the cells have no currency symbol (the headers say $). "No Data Available" when empty, on no match, or with no academic session. Delete asks "Delete the fees master “Monthly fees – December tuition”?" ("The fees master will be deleted."); toast "Fees master deleted successfully". A fees master that students have fees of (A-57) can't be deleted: "This fees master is assigned to students and can't be deleted." (BR-G3; the foreign key refuses it too).

**A-46 Fees Master add: `/admin/fees/masters/new`** (`Admin Dashboard/Fees Master add.png`)
- Fields: Fees Group *, Fees Type * (the placeholder is fixed to "Select Fees Type"), Due Date *, Amount ($) *, Fine Type * (None; other options OQ-14), Percentage / Fine Amount (shown when Fine Type ≠ None), Status *.
- Cancel / Submit.
- **Built (Dec 2026), as `Fees Master Add 2.png`:** admin only, at `/admin/fees/masters/new` and `/admin/fees/masters/[id]/edit` (an unknown id, or a fees master of another session, shows 404). Card "Fees Master", breadcrumb "Home > Fees Master > Add New" ("Edit" on the edit page), the design's three columns: Fees Group * ("Select Fees Group"), Fees Type * ("Select Fees Type", 10.3), Due Date * ("Enter Due Date", calendar), Amount ($) * ("Enter Amount"), Fine Type * (None, Percentage, Fixed; default None), Status * (default Active). Fine Type decides a third row (OQ-14): **Percentage** → Percentage (%) * and a read-only Fine Amount ($) worked out as the admin types ("Amount × Percentage ÷ 100, to the cent."); **Fixed** → Fine Amount ($) *; **None** → nothing. Changing Fine Type clears the fields it hides. Groups and types: the active ones, by name; on edit a saved inactive one shows "(Inactive)" and stays valid, but a new or changed choice must be active. Groups flagged Online Admission Fees are offered too, as the design lists them (OQ-9; BR-F6 is enforced when fees are assigned). Cancel / Submit ("Update" on edit). Messages: "Select a fees group", "Select a fees type", "Due Date is required", "Enter a valid date", "Amount is required", "Amount must be greater than 0", "Amount can have at most 2 decimals", "Amount is too large", "Amount must be a number", "Select a fine type", "Percentage is required", "Percentage must be between 1 and 100", "Percentage can have at most 2 decimals", "Percentage must be a number", "Fine Amount is required", "Fine Amount must be greater than 0", "Fine Amount can have at most 2 decimals", "Fine Amount is too large", "Fine Amount must be a number", "This fees group is inactive", "This fees type is inactive"; a duplicate (under Fees Type, also when the unique index refuses): "Monthly fees + December tuition already has a fees master in session 2026." Toasts "Fees master created/updated successfully". With no academic session a save says "No academic session is set up yet." The saved values follow BR-F1.
- **Assignment lock (Dec 2026, Fees part 3):** once students have fees of a fees master (A-57), its Fees Group, Fees Type and Amount can't change: the edit form shows them disabled with "This fees master is assigned to students, so its group, type and amount can't change.", and the server refuses such a change (it locks the row `FOR UPDATE` and counts its student fees inside the save's transaction). Due Date, Fine Type, the fine and Status still save. Each student fee keeps the amount copied when it was assigned, which the lock keeps equal to the fees master's; the fine is read from the fees master whenever it is shown (BR-F2), so a changed due date or fine applies to the students who have the fee.

**A-56 Fees Assign list: `/admin/fees/assign`** (`Fees Assign 2.png` and `Fees Assign Students 2.png`, given with the Fees part 3 brief; no older screenshot)
- **Built (Dec 2026, OQ-12 assignment):** admin only; teachers and students are sent to their own dashboards. Session-scoped: the working (top-bar) session's fees assigns, newest first, Show [10] Per Page and the page buttons. Title "Fees Assign", breadcrumb "Home > Fees Assign"; **Import Fees** (unavailable, "Not available yet") and **+ Add** → /new. Card "Fees Assign" with **Search** (`?q=`): the keyword inside the group's or the class's name, as Fees Master's search. Columns: SL, Group, Class (Section) ("One (A)"), Category and Gender (the saved filters; "N/A" when none), Students List (an eye button), Action (edit, delete). "No Data Available" when empty, on no match, or with no academic session.
- **Students List** (the eye): a modal titled "Students List", one line per student per fee, by student name, then the fee's due date: Admission No, Student Name, Class (Section), Fees Type, Guardian Name, Mobile Number, Special Discount ("—": discounts are out of scope, 10.1); Close and ✕.
- **Delete** asks "Delete the Monthly fees assignment for One (A)?" ("The unpaid fees of its 2 students will be removed."); one transaction removes the assign and its student fees; toast "Fees assign deleted successfully". Once any of its fees has payment history (a payment row, active or reverted; A-59) it is refused: "This assignment has fees with payment history, so it can't be deleted."

**A-57 Fees Assign add: `/admin/fees/assign/new`** (edit: `/admin/fees/assign/[id]/edit`; `Fees Assign Add 2.png`, given with the brief)
- **Built (Dec 2026):** admin only; an unknown id, or an assign of another session, shows 404. Card "Fees Assign", breadcrumb "Home > Fees Assign > Add New" ("Edit" on the edit page); **Import** (unavailable). Fields: Fees Group * ("Select Fees Group": the active groups that aren't for online admission, BR-F6), Class * and Section * (Class Setup's sections), Gender and Student Category (optional filters of the Students List, saved with the assign; the active categories, plus the saved one on edit). On edit the group, class and section are fixed.
  - **Fees Types** (once a group is chosen): the group's fees masters in the working session (the active ones; on edit also those the assign has, "(Inactive)" when inactive), by due date: a checkbox ("All" ticks every one), Name, Amount ($); the **Total** row adds the ticked amounts. Empty: "Select a fees group to see its fees." / "No fees masters for this group in 2026."
  - **Students List** (once a class and section are chosen): every ACTIVE student with an ACTIVE enrollment in the class-section in the working session who passes the Gender and Student Category filters, by name: a checkbox ("All"), Admission No, Student Name (on edit with an **Assigned** badge when the student has fees of the assign), Class (Section), Guardian Name, Mobile Number, Special Discount ("—"). On edit a student the assign has stays listed whatever the filters or their enrollment say: hiding never removes anyone. Empty: "Select a class and section to see students." / "No Data Available".
  - **An assign that exists already** (the same group, class and section in the session): choosing them opens its Edit page with the note "Monthly fees is already assigned to One (A). You're editing it." (a save that meets one does the same). One assign per session, group and class-section (`uq_fees_assign_session_group_class_section`).
  - **Submit** ("Update" on edit) saves the ticked students × the ticked fees: a missing student fee is added (amount copied from the fees master; a fee the student already has, from any assign, is skipped), and on edit this assign's fees outside the selection are removed, unless one has payment history (a payment row, active or reverted: payments are never deleted, BR-F4): then nothing is saved ("Dave Carter's January tuition has payment history, so it can't be removed."; the first such fee in id order is named). Every check runs inside the save's transaction (the assign row locked `FOR UPDATE`, its fees masters read in share mode), before anything is written. Toasts "4 fees assigned, 2 skipped (already assigned)" ("1 fee …"), and on edit "Fees assign updated: 6 added, 2 removed" (with ", 1 skipped (already assigned)" only when one was skipped). An edit that leaves no fee keeps the assign.
  - **Messages:** "Select a fees group", "Select a class", "Select a section", "Select at least one fee", "Select at least one student", "Select a valid option", "This fees group is for online admission and can't be assigned to students." (BR-F6), "This fees group is inactive", "This student category is inactive", "This student category no longer exists", "The fees of this group have changed. Check the ticked fees and try again." and "The students of this class have changed. Check the ticked students and try again." (the lists reload), "These fees changed while you were editing. Reload the page and try again."; with no academic session "No academic session is set up yet."
- **In use (BR-G3):** a class, section, student category or fees group that a fees assign of any session uses can't be deleted ("This class has fees assigned and can't be deleted."); a fees master with student fees can't be deleted (A-45) and is locked (A-46); a student with fees can't be deleted (A-31). Deleting the assign frees them.

**A-58 Fees Collect search: `/admin/fees/collect`** (`Admin Dashboard/Fees Collect 2.png`, given with the Fees part 4 brief; no older screenshot)
- **Built (Dec 2026, OQ-12 collection):** admin only; teachers and students are sent to their own dashboards. Session-scoped: the working (top-bar) session; older fees are collected by switching it. Title "Fees Collect", breadcrumb "Home > Fees Collect"; the design's **+ Add** is not built.
  - Card **"Filtering"**: Class and Section (Class Setup's sections), Select Student (the class-section's students who have fees in the session, "Name (Admission No)", type to filter; "Choose a class and section first" until both are chosen, "No student with fees" when none), Name (each word in the first or last name or the admission no, any case; at most 50 characters), all optional, and **Search**. Search puts every filter in the URL (`?class=&section=&student=&name=`), so a refresh or a shared link shows the same list.
  - Card **"Fees Collect"**: before a search "Choose filters and press Search."; then the working session's students with at least one fee in it who match, by name, 10 per page: Student Name, Admission No, Class (Section) ("N/A" without an enrollment in the session), Guardian Name, Mobile Number (the guardian's phone), Action (**Collect** → A-59). "No Data Available" on no match or with no academic session.

**A-59 Fees Collect details: `/admin/fees/collect/[studentId]`** (`Admin Dashboard/Fees Collect Details 2.png` and `Admin Dashboard/Fees Collect Pay 2.png`, given with the brief)
- **Built (Dec 2026):** admin only; an unknown or invalid student id is a 404. Title "Fees Collect", breadcrumb "Home > Fees Collect > Details", **+ Collect** (disabled, "Select at least one fee", until a fee is ticked).
  - Card **"Fees Collect"**: Admission No, Class, Roll No, Guardian Name, Student Name, Section, Date Of Birth ("03 Feb 2016"), Mobile Number (the guardian's phone); Class, Section and Roll No are "N/A" without an enrollment in the working session.
  - Card **"Fees Details"**: the student's fees in the working session, the same lines as Student Details ▸ Fees (BR-F2–BR-F4), by due date, then type: a checkbox ("All" ticks every unpaid fee on the page), Group, Type, Due Date, Amount ($), Discount ($), Tax ($), Payable ($), Status (pill), Fine Type, Percentage, Fine ($), Action. An unpaid fee has a checkbox and today's fine; a paid fee has no checkbox, the fine saved on its payment and a **Revert** button. **Search** (`?q=`, "Search"): the keyword inside the group's or the type's name; a new search clears the ticks. Show [100] Per Page by default, as designed; "No Data Available".
  - **The modal "Fees Collect"** (from + Collect): Payment Date * (default today in school time; "Payment Date can't be in the future"), Payment Method (Cash, the default; Online Payment; Cheque), and for Online "Transaction ID" *, for Cheque "Cheque No" * (trimmed, 1–50 characters: "Transaction ID is required", "Cheque No is required", "Reference No must be 50 characters or less"; not saved for Cash). The table "Fees to pay": Group, Type, Due Date, Amount ($), Discount ($), Tax ($), Fine ($), Total ($), and **Total Payable**. The server works the lines out (integer cents) when the modal opens and whenever the Payment Date changes, with the fine of that date (BR-F2). Cancel / **Pay**.
  - **Pay** pays each ticked fee in full (OQ-12). One transaction locks the ticked `student_fee` rows (`SELECT … FOR UPDATE`, by id), checks that each is this student's, of the working session, UNPAID and without an active payment, and works the total out again. A total different from the one shown saves nothing ("The amounts changed (new total $146.13). Check them and pay again."). It adds one `fee_payment` per fee and sets the fee PAID with paid_amount = its total paid (BR-F4). Toast "Collected $146.13 for 2 fees". A fee paid meanwhile: "Some of these fees are already paid. The list has been refreshed."; a double click saves once.
  - **Revert** asks "Revert the $125.00 payment for January tuition?" ("The fee will be Unpaid again."), then marks the payment (reverted_at, reverted_by) and sets the fee UNPAID with paid_amount 0. The payment row is **never deleted**, and the fee can be paid again (a new payment row). Toast "Payment reverted"; one reverted meanwhile: "This payment was already reverted. The list has been refreshed."
  - **Payment history (BR-G3):** Fees Assign keeps every fee with a payment row, active or reverted (A-56/A-57), and the foreign keys (Restrict) refuse deleting a fee, a student or a user with payments.
  - **Not built:** receipts (later), online payment by students (OQ-13), the search page's + Add.

#### Reports ▸ Report

Both reports are **admin only and read-only** (the admin layout, and `requireRole("admin")` in each page; no mutation; a teacher or a student is sent to their own dashboard). Each page has a **"Filtering"** card (hidden in print) and a report card titled like the page with **Print Now** and **Pdf Download** (the attendance report's printable card, now shared). The card holds a sheet like S-03's: the school's logo and name (`SCHOOL_INFO`, OQ-33), the title in capitals, a meta line ("Class: … Total Records: … Printed At: 21 Dec 2026, 11:45 PM"), the table and its summary, or "No Data Available" with no rows. Money shows as "1,200.00" with ($) in the headers, and is added up in whole cents on the server. There is **no pagination**: every matching row is on the sheet, and the PDF goes on over as many A4 pages as it needs, cut between rows. The filters live in the URL and survive a refresh; a class, section or fees type that isn't a choice is ignored. **Reset** clears them, **Search** applies them. The class-section of a row is always the one of the fee's **fees assign** (the class when the fee was assigned), never the student's enrollment today. The class list is Student List's (every class with a Class Setup, an inactive one marked "(Inactive)"); a class alone means all its sections. One Prisma query per report.

**A-60 Due Fees: `/admin/reports/due-fees`** (`Admin Dashboard/Due Fees 2.png`, given with the brief)
- **Built (Dec 2026), BR-F5:** title "Due Fees", breadcrumb "Home > Due Fees". Session-scoped: with no academic session the page shows "No academic session is set up yet." like the other session pages.
- **Filtering:** Class ("Select Class"), Section ("Select Section", Class Setup's sections of that class), **Select Fees Type** (the fees types with a fees master in the working session, by name); all optional; none = every due fee of the session. Reset, Search (`?class=&section=&type=`).
- **Card "Due Fees":** meta "Class: One (B) · Fees Type: November tuition · Total Records: 2 · Printed At: …" ("All" for an empty filter). Table: **#**, **Name** (bold), **Admission No**, **Class (Section)** ("One (B)"), **Fees Type**, **Amount ($)** = the fee's Payable (Amount − Discount + Tax, BR-F3), with today's fine as a red badge "+ 5.00" when there is one (BR-F2, `fineOf`). Sorted by class (the dropdown's order), section, student name, due date. Summary: **Total Amount ($)**, **Total Fine ($)**, **Grand Total Due ($)** = Amount + Fine.
- **PDF:** A4 portrait, `due-fees-2026-12-21.pdf` (today in school time).
- **Not the same as Total Due:** Student Details ▸ Fees' Total Due also counts unpaid fees that aren't due yet; this report lists only fees **past** their due date, so the two match when every unpaid fee of the student is overdue.

**A-61 Fees Collection: `/admin/reports/fees-collection`** (`Admin Dashboard/Fees Collection 2.png`, given with the brief)
- **Built (Dec 2026), BR-F7:** title "Fees Collection", breadcrumb "Home > Fees Collection". Not session-scoped: payments of any session in the date range.
- **Filtering:** Class, Section (optional, as A-60) and **Date** = two date fields, **From** and **To** (default: the 1st of this month to today, school time). Reset (back to the default range) and Search (`?class=&section=&from=&to=`). The design shows only Search; Reset was added like A-60's (the brief). Messages, under Date: "From date is required", "To date is required", "Enter a valid date", "To date can't be before From date", "The date range can be at most 1 year", "To date can't be in the future"; a wrong range in the URL shows the same message and no report.
- **Card "Fees Collection":** meta "Class: All · Date: 01 Dec 2026 – 21 Dec 2026 · Total Records: 3 · Printed At: …". Table: **#**, **Payment Date** ("05 Dec 2026"), **Name** (bold), **Admission No**, **Class (Section)**, **Fees Type**, **Payment Method** (Cash, Online Payment, Cheque), **Reference No** (the Transaction ID or Cheque No; "—" for cash), **Amount ($)** = the payment's amount − discount + tax, **Fine ($)** = the fine saved on the payment, **Total ($)** = its total paid (bold). Sorted by payment date, newest first, then student name. Summary: **Total Amount ($)**, **Total Fine ($)**, **Grand Total Collected ($)**; then **"By payment method"**: a small table of Cash, Online Payment and Cheque, each with its Count and Total ($) ("0" and "0.00" with none).
- **PDF:** A4 landscape, `fees-collection-2026-12-01-to-2026-12-21.pdf`.
- **Not built:** the teacher's T-14 and the design's other Report items (OQ-20).

#### Staff ▸ Staff Manage

**A-47 Staff list: `/admin/staff`** (`Admin Dashboard/Staff.png`)
- **+ Add** button.
- Filters: Role, Department, Designation, **Clear**, search ("Name Or Email Or Phone").
- **Table:** select checkbox, Sr No, Staff Id, Name (avatar + name), Roles, Departments, Designation, Email, Phone, Status, Action (Edit, Delete).
- The shield and gear icons have no labels and are not built until OQ-23 is answered.
- **Built (Dec 2026), as `Staff 2.png` (given with the task; not in `docs/reference/screenshots/`):** admin only; sidebar Staff ▸ Staff (also current on the Create and Edit pages). Title "Staff", breadcrumb "Home > Staff", **+ Add** → `/admin/staff/new`.
  - **Rows:** every **teacher account** (OQ-23: every staff member is a teacher), newest first, 10 per page (10/25/50/100) with ellipsis pagination; empty: "No Data Available". A teacher made by the seed has no staff row yet: Staff Id "—", Departments and Designation "N/A", Phone from the login (or "N/A"), Status Active.
  - **Filters** (card header): Select Role (Teacher), Select Department, Select Designation (all of them, inactive ones marked "(Inactive)", so old records can be found) and the search "Name Or Email Or Phone". They live in the URL (`?role=teacher&department=&designation=&q=`), combine, start again at page 1, and are kept by pagination and refresh; values that aren't choices are ignored. The search is split into words (at most 5); every word must match the first or last name, the login name, the email or the phone (a word written like a phone number also matches the phone's digits).
  - **Table:** checkbox (design only: no bulk action), **SL**, Staff Id, Name (photo or initials + name), Roles, Departments, Designation, Email, Phone, Status, Action: Edit (pencil) and Delete (trash) work; the shield and gear are shown disabled with the tooltip "Not available" (OQ-23).
  - **Delete** asks "Delete Samuel Turner?" / "This also deletes their login account and documents. This cannot be undone." It is refused (BR-G3) with "{Name} can't be deleted because they {reason}. Set them Inactive instead.", the reason being "are assigned in Subject Assign", "manage a department" or "uploaded files"; when the foreign key refuses: "This staff member has linked records and can't be deleted. Set them Inactive instead." Otherwise one transaction deletes the documents, the staff row, their file rows and the login (user, accounts and sessions); the files leave the disk after the commit. A teacher without a staff row is deleted the same way. Toast "Staff deleted successfully".
  - **Files:** a staff photo or document is served to admins only (`canViewFile`); documents download as attachments.

**A-48 Create Staff: `/admin/staff/new`** (`Admin Dashboard/Staff Add.png`); edit at `/admin/staff/[id]/edit`
- **+ Import** button (OQ-28).
- **Basic Information:**
  - Staff Id *, Roles * (Admin / Teacher; OQ-23), Designations *, Departments *
  - First Name *, Last Name, Father Name, Mother Name
  - Genders *, Date Of Birth *, Joining Date, Marital Status, Status *
  - Image (95×95 px)
- **Contact Information:** Email *, Phone *, Emergency Contact, Basic Salary * (number), Current Address, Permanent Address.
- **Account Information** (added, see 3.5): Default / Custom Password.
- **Upload Documents:** + Add rows (Name, Document, Action).
- Cancel / Submit.
- **Saving** creates the staff record and the auth user (role from Roles) in one transaction.
- **Built (Dec 2026), as `Staff Add 2.png` (given with the task; not in `docs/reference/screenshots/`):** admin only. **Create Staff** (`/admin/staff/new`, "Home > Staff > Add New", **+ Import** disabled: "Not available yet") and **Edit Staff** at **`/admin/staff/[userId]/edit`**: keyed by the teacher's **user id**, because a seeded teacher has no staff row until their first save ("Home > Staff > Edit", button **Update**). An id that is not a teacher's, or not a possible user id, gives the 404 page. Layout: 4 columns, 2 on tablets, 1 on phones.
  - **Basic Information:** Staff Id * ("Enter Staff Id"; 1–20 letters, digits and hyphens; unique ignoring case), Roles * (**Teacher** only, preselected; the server always saves "teacher" whatever is posted, BR-P7), Designations * and Departments * (active ones; a saved one that became inactive stays, shown "Name (Inactive)"), First Name * (≤ 50), Last Name (≤ 50), Father Name and Mother Name (≤ 100), **Gender** * (Male, Female; the design's "Genders", 10.3), Date Of Birth * (a real day in the past, after 01 Jan 1900), Joining Date (after the Date Of Birth), Marital Status (Married, Unmarried; Unmarried preselected), Status * (default Active), Image (95 × 95 px; BR-G5).
  - **Contact Information:** Email * ("Enter Your Email"; valid, saved in lower case; it **is** the login email, unique among all users), Phone * (as A-53; unique among staff by its digits), Emergency Contact (same format), Basic Salary * (0 or more, at most 2 decimals, at most 9999999999.99; stored as `DECIMAL(12,2)`, never as a float), Current Address and Permanent Address (≤ 255).
  - **Account Information** (added, 3.5): Login Email (read-only, follows Email). Create: Default Password (123456) or Custom Password + Confirm Password. Edit: "The password is not changed here."
  - **Upload Documents:** **+ Add** rows (Name * ≤ 100, Document: PDF, DOC, DOCX, JPG, PNG ≤ 10 MB); at most 5 new documents and 20 MB of files in one save (as A-32). On edit, saved documents can be removed and new ones added.
  - **Messages:** "{Label} is required", "{Label} must be N characters or less", "Staff Id may only have letters, digits and hyphens", "A staff member with this Staff Id already exists", "The selected designation is no longer available", "The selected department is no longer available", "Date Of Birth must be in the past", "Joining Date must be after the Date Of Birth", "Enter a valid email address", "This email is already used by another account", "Enter a valid phone number", "Another staff member already uses this phone number", "Basic Salary must be 0 or more", "Basic Salary must be a number", "Basic Salary can have at most 2 decimals", "Passwords do not match". Text is trimmed; empty optional fields are saved as NULL. Toasts "Staff created successfully" / "Staff updated successfully"; after saving, back to the list.
  - **Saving (BR-P5):** new files are written first; one transaction writes their file rows, the user (role "teacher") with its credential account, the staff row and the documents (BR-P5); if it fails the new files are deleted. Every save writes the login's name ("First Last"), email, phone and date of birth from the staff record. Edit of a seeded teacher starts from the login (name split into first and last, email, phone, date of birth) and creates the staff row. A replaced or removed photo or document leaves the disk after the commit. Setting **Inactive** ends the teacher's sessions in the same transaction (BR-P6).

**A-49 Department: `/admin/staff/departments`** (`Admin Dashboard/Staff Department 2.png`; the older `Staff Department.png` says "Sr No"; built Dec 2026)
- Two-panel page.
- **Add Department:** Name *, Status *, Select Manager (staff).
- **Table:** SL, Name, Manager, Status, Action.
- The same department list is used for students (OQ-27).
- **Built (Dec 2026), as `Staff Department 2.png`:** admin only; sidebar Staff ▸ Departments. Title "Department", breadcrumb "Home > Department". No checkboxes, so no bulk delete.
  - **Add Department:** Name * ("Enter Name"; BR-G1), Status * (default Active), **Select Manager** ("Select One" = no manager, saved as NULL). The managers are the **teacher accounts** (every staff member is a teacher, OQ-23), sorted by name and shown as "Name (email)"; a teacher whose staff row is Inactive is not offered, but a department's current manager stays valid and shows "Name (email) (Inactive)". Submit.
  - **Table:** SL, Name, Manager (the name, or "N/A"), Status, Action (Edit, Delete). Sorted by name; SL runs on across pages; 10 per page (10/25/50/100), `?page=` and `?perPage=` in the URL; empty: "No Data Available".
  - **Edit** (no design): as A-33: the row loads into the left form, titled **Edit Department**, with **Cancel** and **Update**.
  - **Messages:** "Name is required", "Name must be 100 characters or less", "A department with this name already exists" (any case or spacing; also when the unique index refuses), "Status is required", "The selected manager is no longer available" (the account was deleted, or is not a teacher). Toasts "Department created successfully" / "updated successfully" / "deleted successfully". Delete asks "Delete this department?" / "This cannot be undone."; a department deleted meanwhile gives "This department no longer exists".
  - **Delete:** a department that staff or students have can't be deleted: "This department has staff or students and can't be deleted." (BR-G3; also when the foreign key refuses).

**A-50 Designation: `/admin/staff/designations`** (`Admin Dashboard/Staff Designation 2.png`; the older `Staff Designation.png` says "Sr No"; built Dec 2026)
- Two-panel page. **Add Designation:** Name *, Status *.
- **Built (Dec 2026), as `Staff Designation 2.png`:** the same page as A-33 (the shared name + status page, BR-G1 names, list, edit, delete), without checkboxes, so no bulk delete. Admin only; sidebar Staff ▸ Designations.
  - Title "Designation", breadcrumb "Home > Designation"; the form card says **Add Designation** (**Edit Designation** while editing, with **Cancel** and **Update**), the table card **Designation**.
  - **Table:** SL, Name, Status, Action (Edit, Delete). "SL" is this design's label for the serial number; it runs on across pages. Rows are ordered by id, oldest first; 10 per page (10/25/50/100), `?page=` and `?perPage=` in the URL; empty: "No Data Available".
  - **Messages:** "Name is required", "Name must be 100 characters or less", "A designation with this name already exists" (any case or spacing; also when the unique index refuses), "Status is required". Toasts "Designation created successfully" / "updated successfully" / "deleted successfully". Delete asks "Delete this designation?" / "This cannot be undone."; a designation deleted meanwhile gives "This designation no longer exists".
  - **Delete:** a designation that staff have (`staff.designation_id`, `onDelete: Restrict`) can't be deleted: "This designation is assigned to staff and can't be deleted." (BR-G3; also when the foreign key refuses). Create Staff offers the active designations only (A-48).

#### Profile

**A-51 My Profile: `/admin/profile`** (`Admin Dashboard/Admin Profile.png`)
- Cover banner (the theme's primary colour, not the screenshot's purple), round initials avatar (first letters of the first two words of the name), name, then role, email and phone ("—" when empty), **Edit** button.
- Tabs: **My Profile** (read-only Name, E Mail Address, Phone, Date Of Birth) and **Update Password**. The tabs are links to the two routes, so refresh and Back keep the tab. Breadcrumb "Home > My Profile", Home → the role's dashboard.
- **Edit** (not designed) opens `/admin/profile?edit=1`: the same two-column grid as inputs. **Name *** (2–100 characters), **Phone** (optional; digits, spaces, "+" and "-", 7–20 characters), **Date Of Birth** (optional date picker; in the past and after 01 Jan 1900); E Mail Address is shown disabled. **Cancel** and **Update** at the bottom right. On success: toast "Profile updated successfully", back to the read-only tab, and the top bar shows the new name at once.
- No avatar upload. Email cannot be changed here (a later task: a login email change needs verification).

**A-52 Update Password: `/admin/profile/password`** (`Admin Dashboard/Admin Password Update.png`)
- See Section 3.5.

---

### 4.4 Teacher dashboard (`/teacher/...`)
Teacher screens are the same as the admin versions unless a difference is listed. Data scope is **as designed (all classes)** until OQ-2 is answered.

**T-01 Dashboard: `/teacher/dashboard`** (`Teacher Dashboard/Teacher Dashboard.png`)
- The same 5 stat cards as A-01.
- Widgets: Total Attendance Report, Fee Collection, Enrollment, Academic Calendar.
- Not shown to teachers: Income and Expense, Today's Attendance, Upcoming Events, Fees By Type.
- The numbers are school-wide, as designed (OQ-4).

**T-02 Student List: `/teacher/students`** (`Teacher Dashboard/Student List 2.png`; built Dec 2026)
- **Export** button only (not built yet: disabled, "Not available yet").
- The A-31 filters, keyword, pagination and empty state, for the current session.
- **Table:** SL, Name (photo + name + admission no; the name opens T-18), Roll No, Department, Class (Section), Guardian, Gender, Mobile, Status.
- **Read-only:** no checkboxes, no Action column, no Add or Bulk Update. Sidebar: Students ▸ Student Info ▸ Students.
- Teachers see every student until OQ-2 decides the teacher scope (`teacherStudentScope()` in `permissions.ts`); they see students' photos but not their documents (`canViewFile`).

**T-03 Daily Attendance: `/teacher/attendance/daily`** (`Teacher Dashboard/Attendance.png`)
- Same as A-37 (statistics cards, Class, Section, Department, Date → Search → entry grid → Submit).
- This is the teacher's main daily task.
- **Built (Dec 2026):** the A-37 page (OQ-21: any past date). The teacher also has Subject Attendance (`/teacher/attendance/subject`) and the Daily Attendance Report (T-15).

**T-04 Class Routine (weekly timetable): `/teacher/routines/class-routine`** (`Teacher Dashboard/Class Routine.png`)
- Buttons: **+ Add**, **Bulk Update** (OQ-28), **Export**.
- Filters: Class *, Section *, Shift, View (**Weekly**), and a week navigator ("Dec 05 2026 – Dec 11 2026", prev/next arrows, calendar picker).
- Empty state: "Select Class And Section To View The Routine".
- **Interactive grid:** days × Class-type time slots. Each card shows Subject, Teacher and Room.
  - **Click an empty slot** → opens the add form prefilled with class, section, day and slot.
  - **Open a card** → edit or delete it.
  - **Drag a card** to another slot → moves it, after the clash checks in Section 7.4.
  - The design's hint text reads "Click an empty slot to add a class, open a card to edit, or drag a card to another slot".
- Teacher edit rights are as designed (OQ-3).
- Export downloads the visible routine (format OQ-28).
- **As built (Dec 2026; admin A-14 is the same page):**
  - The routine repeats every week: the week navigator only changes the dates shown next to the days (Saturday → Friday, school time zone), and today's row is marked "Today".
  - The grid's columns are the active Class slots, plus an inactive one that still has periods. A card shows Subject, Teacher and "Room No: …", in one of eight subject colours, with a legend of the subjects below.
  - **Shift:** a class-section has at most one period per day and slot whatever the shift; a period's shift is an optional label. With a Shift chosen, the grid shows that shift's periods and those with no shift; without one, every period. A period added from the grid takes the chosen shift.
  - **Add / Edit modal** (title "Add" or "Edit", subtitle "Pick the subject and room for this period"): Day and Time (read-only), Subject *, Teacher (read-only, from Subject Assign), Room No ("Auto-assign" or a room; rooms already used at that time are listed as "(in use)" and can't be chosen). Edit adds **Delete** ("Delete Physics on Sunday at 11:00 – 11:59?"). The design's duplicate Teacher and Room No fields are shown once (10.3).
  - **Moving a period:** drag the card's handle to another slot (mouse or touch), or, without dragging (PRD §8.3), press Space on the handle, choose a slot with the arrow keys and press Space again, or click the handle and then **Move here** on an empty slot (Esc cancels). A move keeps the subject, teacher and room, and goes through the same checks as a save.
  - **Bulk Update** and **Export** are shown disabled until OQ-28 is answered.
  - Teachers have the same rights as admins on every class (OQ-3, OQ-2).

**T-05 Class Routine add: `/teacher/routines/class-routine/new`** (`Teacher Dashboard/Class Routine add.png`)
- Same as A-15.

**T-06 Exam Routine list: `/teacher/routines/exam-routine`** (`Teacher Dashboard/Exam Routine.png`)
- **+ Add** button.
- **Table:** Sr No, Class (Section), Type (exam type), Date, Action (Edit, Delete).
- **As built (Dec 2026; admin A-16 is the same page; the List, View and PDF designs were given with the task):**
  - Title "Exam Routine", **Add**. **Table:** SL, Class (Section) (the section under the class name), Type, Date ("22 Nov 2026"), Action: View, PDF, Edit, Delete. The working session's routines, newest date first, then class and section; 10 per page; empty: "No Data Available".
  - **View** opens the "Exam Routine" modal: Type and Class (Section), then the whole exam (every date of that class-section and exam type) as Date (with its weekday), Subject, Time Schedule, Class Room. **Download PDF** and **Close**.
  - **PDF** (the list's icon or the modal's button) saves `exam-routine-<type>-<class>-<section>.pdf` on A4 landscape. It has the S-03 header with **EXAM ROUTINE** and "Class: Three (B)  Exam Type: Final Exam  Printed At: …". The table has the dates as rows (with the weekday) and the exam's Exam slots as columns ("9:00 AM - 9:59 AM", BR-G6). Each cell shows the Subject and "Room No: 101", or "-". The footer reads "© 2026 Sunrise School. All rights reserved."; only this sheet has it, S-03 has none.
  - **Delete** asks "Delete the Final Exam routine of Three (B) on 22 Nov 2026?" / "Its papers are deleted too. This cannot be undone.", then "Exam routine deleted successfully".
  - Teachers have the same rights as admins on every class (OQ-3, OQ-2). The scope sits in `teacherExamRoutineScope()` in `permissions.ts`.

**T-07 Exam Routine add: `/teacher/routines/exam-routine/new`** (`Teacher Dashboard/Exam Routine Add.png`)
- Same as A-17, with the Edit page `/teacher/routines/exam-routine/[id]/edit` (built Dec 2026).

**T-08 Marks Register list: `/teacher/examination/marks-register`** (`Teacher Dashboard/Marks Register.png`; built Dec 2026)
- Same as A-23, with the View modal (one page component for both roles). Examination ▸ has **only** this item for teachers.

**T-09 Marks Register add: `/teacher/examination/marks-register/new`** (`Teacher Dashboard/Marks Register Add.png`; built Dec 2026)
- Same as A-24, with the Edit page `/teacher/examination/marks-register/[id]/edit`.

**T-10 Homework list: `/teacher/homework`** (`Teacher Dashboard/Homework.png`; built Dec 2026)
- Same as A-26, on every class (OQ-10; OQ-2 through `teacherHomeworkScope()`), with the Submissions page at `/teacher/homework/[id]/submissions`: teachers mark submissions.
- The Homeworks ▸ menu also has Question Group and Question List. Teachers manage them exactly like admins (OQ-11): `/teacher/homework/question-groups` and `/teacher/homework/questions` (with `/new` and `/[id]/edit`), the A-28–A-30 pages.

**T-11 Homework add: `/teacher/homework/new`** (no teacher design; built Dec 2026)
- Same form as A-27, with the Edit page `/teacher/homework/[id]/edit`.

**Reports ▸** All report pages share one layout:
- a **"Filtering"** card with dropdowns and a **Search** button;
- the result appears below;
- results are printable and downloadable as PDF, in the same style as S-03.

None of the result layouts are designed (OQ-20). The expected content is listed for each report. (The admin's Due Fees and Fees Collection are designed and built, A-60 and A-61.)

**T-12 Marksheet: `/teacher/reports/marksheet`** (`Teacher Dashboard/Marksheet.png`)
- Filters: Class *, Section *, Exam Type *, Student * → Search.
- **Expected result:** the student's details; per subject: total mark, obtained mark (by part), percentage, grade, point; and overall: total, average percentage, GPA, result (Pass/Fail). Calculation rules are in Section 7.6.

**T-13 Merit List: `/teacher/reports/merit-list`** (`Teacher Dashboard/Merit List.png`)
- Filters: Class *, Section *, Exam Type *, Shift → Search.
- **Expected result:** students ranked by GPA, then total marks. Columns: rank, name, admission no, roll, total, GPA, grade, result. Tie-break is OQ-16.

**T-14 Due Fees: `/teacher/reports/due-fees`** (`Teacher Dashboard/Due Fees.png`)
- Filters: Class *, Section *, Fees Type → Search.
- **Expected result:** students with an unpaid balance for the selected fees type. Columns: name, admission no, fees type, due date, amount, fine, discount, paid, balance.
- Fee assignment (A-56/A-57) and collection (A-58/A-59) are built; the report itself is not.
- The admin's Due Fees (A-60, Dec 2026) is built with the rules of BR-F5. Whether T-14 reuses that page (with OQ-2's teacher scope) or keeps the expected content above is decided when T-14 is built.

**T-15 Attendance (report): `/teacher/attendance/report`** (`Teacher Dashboard/Attendance Report.png`)
- Same filters as A-39. View defaults to **Short View**.
- **Built (Dec 2026):** the A-39 page at `/teacher/attendance/report` (moved from `/teacher/reports/attendance`; sidebar Attendance ▸ Daily Attendance Report, as the admin's). View defaults to **Details View**, as `Daily Attendance Report 2.png`.

**T-16 My Profile / Update Password: `/teacher/profile`, `/teacher/profile/password`** (no teacher design)
- Same as A-51 / A-52.
- **Teacher with a staff record (built Dec 2026, OQ-23):** the staff record is the source of the name, phone and date of birth, so My Profile shows them read-only with the note "Managed by the school office" and has no **Edit** button (`?edit=1` opens no form either). The server refuses the change too: "Your name, phone and date of birth are managed by the school office." Update Password works as A-52. A seeded teacher without a staff row keeps the A-51 Edit.

**Teacher menu items with a design elsewhere but not for teachers:**
- Subject Attendance and Daily Attendance Report under Attendance ▸ (the admin designs exist).
- Hidden for teachers until OQ-21 is answered.
- **Built (Dec 2026, OQ-21 answered):** teachers have both, with the admin's pages.

---

### 4.5 Student dashboard (`/dashboard`; other routes: see 5.4)
Every student screen shows **only the logged-in student's data**, for the current session. Their class and section come from their enrollment. The student never picks a class or section.

**S-01 Dashboard: `/dashboard`** (`Student Dashboard/Student Dashboard.png`)
- **4 stat cards** (exact definitions: OQ-35):
  - **Week Class**: number of class-routine periods for the student's class-section in a week.
  - **Subject**: number of subjects assigned, including their optional subject.
  - **Teacher**: number of distinct teachers.
  - **Event**: number of upcoming events.
- **Student Info card:** photo, full name, Admission No, Class (Section), Roll No, Guardian Name, Mobile Number.
- **Upcoming Events:** a date header (today) and the next events. Each row has a date tile (day + weekday), title, and date/time; today's event shows "Today".

**S-02 Subject: `/dashboard/subjects`** (`Student Dashboard/Subject.png`; the student pages live under `/dashboard`)
- Read-only **table:** Sr No, Name, Code, Type, Teacher.
- Source: Subject Assign for the student's class-section, plus their optional subject.
- **As built (Dec 2026, as `Subject 2.png` given with the task):**
  - Student only; the menu's **My subjects** (sidebar and the phone's More sheet) opens it and is highlighted there.
  - Title "Subject", breadcrumb "Home > Subject", one card "Subject" with the columns **SL, Name, Code, Type, Teacher**. Type is a pill: Theory with a grey dot, Practical with a green dot. Teacher is the name with the email below it, smaller and muted. No buttons, filters, search or row actions; the table scrolls sideways on a phone.
  - Rows: the subjects of the **Active** Subject Assign for the student's class-section in the current session, only **Active** subjects, each with its assigned teacher. The class-section comes from the student's own enrollment, never from the URL (`?class=`/`?section=` change nothing).
  - Sorted by **code**, numbers in order ("102" before "1000"), then by name.
  - **Optional subjects** are listed like the others. "Plus their optional subject" (a student's own optional subject, A-11) waits for that feature.
  - **No pagination:** a class has a handful of subjects, so the whole list is shown (an intended exception to "10 per page").
  - A student with no enrollment this session sees "You are not enrolled in a class this session." With no Active assign, or no Active subject in it: "No subjects have been assigned to your class yet".
  - Read fresh on every visit (no caching), so a change in Subject Assign or Subject shows on the next load.

**S-03 Class Routine: `/dashboard/class-routine`** (`Student Dashboard/Class Routine.png`; the student pages live under `/dashboard`)
- **Print Now** and **Pdf Download** buttons.
- **Printable header:** logo, "School Management System" (school name, OQ-33), school address, title **CLASS ROUTINE**, "Class · Section · Printed At {date time}".
- **Table:** rows Saturday → Friday, columns = Class-type time slots. Each cell shows Subject, Teacher and Room, or "-".
- **As built (Dec 2026):**
  - Class, section and shift come from the student's own enrollment in the current session, never from the URL. A student with none sees "You are not enrolled in a class this session."
  - The student sees their shift's periods and those with no shift (a student with no shift sees all of the class-section's periods).
  - Header: the logo, name and address from `SCHOOL_INFO` (`src/lib/school.ts`) until OQ-33 is answered; the address line is hidden while it is empty. "Class: Three  Section: B  Printed At: 15 Dec 2026, 05:40 AM"; columns as "9:00 AM - 9:59 AM" (BR-G6); cells "Room No: 101".
  - **Print Now** prints the page: the print styles hide the sidebar, top bar, buttons and toasts, on A4 landscape.
  - **Pdf Download** saves `class-routine-<class>-<section>.pdf` (A4 landscape): the printable block is drawn as an image (html-to-image) into a PDF (jsPDF), so the file looks like the page.

**S-04 Fees: `/dashboard/fees`** (`Student Dashboard/Fees.png`)
- Read-only **table:**
  - Type, Due Date
  - **Amount ($) + Tax + Fine Amount**, Amount
  - Status, Percentage, Fine Amount ($)
  - Discount, **Payable ($)**
  - Details, Action
- Paginated.
- Depends on fee assignment (OQ-12).
- **Tax** has no source (OQ-13).
- **Action** (pay online?) is not built until OQ-13 is answered.
- **Details** opens a breakdown of the fee and any payments (no design).
- **Built (Dec 2026, Fees parts 3–4):** `/dashboard/fees`, the signed-in student only (the student comes from the session, never the URL). Title "Fees", breadcrumb "Home > Fees". The student's fees in the current session: the Fees Overview tiles of Student Details ▸ Fees (`Student Details Fees 2.png`), then the card "Fees" by due date (then type) with the design's columns: Type, Due Date, **Amount ($) + Tax + Fine Amount** ("120.00 + 0.00 + 5.00", the fine in red when above 0), Amount, Status (pill), Percentage, Fine Amount ($), Discount, Payable ($), Details. Each figure is the same line as on Student Details, so the totals match (BR-F2–BR-F4): an unpaid fee with today's fine, a paid one with its payment's amount, discount, tax and saved fine. **Details** is the payment for a paid fee ("Cash", "Cheque #CHQ-42", "Online Payment #XT4OXRD7…": a reference longer than 8 characters is cut, and the whole one shows on hover) and "—" for an unpaid one; it opens nothing (no design). View only: the design's **Action** column is not built (online payment, OQ-13). `Student Dashboard/Fees 2.png` was not given, so the columns follow `Fees.png`. 10 per page, "No Data Available" with none. Not enrolled in the current session: "You are not enrolled in a class this session." The student menu's Fees and the phone's More ▸ Fees open it and are highlighted there. Admins and teachers are sent to their own dashboards.

**S-05 Exam Routine: `/dashboard/exam-routine`** (`Student Dashboard/Exam Routine.png`; the student pages live under `/dashboard`)
- **Filtering:** Exam Type * (First Term Exam, Mid Term Exam, Final Exam) → Search.
- **Result:** printable routine with the same header as S-03, title **EXAM ROUTINE**, "Exam Type · Printed At". **Table:** date/day rows × Exam-type slots; each cell shows Subject and Room. Print Now / Pdf Download.
- **As built (Dec 2026, as the student design given with the task):**
  - The class and section come from the student's own enrollment in the current session, never from the URL. A student with none sees "You are not enrolled in a class this session."
  - **Filtering** card: Select Exam Type (the active exam types) → **Search** (`?type=<id>`).
  - The result is the "Exam Routine" card, laid out like the T-06 View modal: Type and Class (Section), then Date, Subject, Time Schedule, Class Room. Its **Download PDF** saves the T-06 PDF. There is no Print Now in this design.
  - When that type has no routine: "No exam routine found for this exam type".

**S-06 Homework: `/dashboard/homework`** (`Student Dashboard/homework.png`; built Dec 2026 from `Homework 2.png`)
- Page title fixed to "Homework" (10.3), breadcrumb Home > Homework.
- The class-section comes from the student's own enrollment in the current session, never from the URL. A student with none sees "You are not enrolled in a class this session." Only Active homework (BR-H3).
- Card "Homework" with **Select Subject** (the student's own subjects, `?subject=`). Newest date first, 10 per page.
- **Table:** SL, Type, Subject, Date, Submission Date, Marks, Document (the teacher's file, or "—"), Status, Action.
  - Status: a red "Not Submitted Yet"; or a green "Submitted" with "Evaluated Marks: 66" below it ("Evaluated Marks:" until marked).
  - Action: not submitted and open → an upload icon; not submitted and closed → a grey "Closed" badge; submitted → an eye. Both icons open the detail page.
- **Detail `/dashboard/homework/[id]`:** another class's, an inactive or an unknown homework shows 404. A card with the subject, type, dates, marks, status, description and document, then:
  - **Not submitted and open:**
    - Documents: a file (pdf/doc/docx/jpg/png, at most 5 MB) and Submit;
    - Quiz: each question with its mark and its input: radios (Single Choice, True / False), checkboxes (Multiple Choice), a text area up to 5000 characters (Descriptive), a file (File Submission);
    - every question must be answered ("Answer every question before submitting");
    - Submit asks "You can submit only once. Submit now?"; toast "Homework submitted successfully".
  - **Submitted:** read-only: Submitted At, Evaluated Marks ("66 / 100", or "Not marked yet"), and the file or the answers with each question's mark ("Not marked yet" until a teacher marks it). The correct options show only after the Submission Date.
  - **Not submitted and closed:** "The submission date has passed." (no form).
- The server refuses a second submission ("You have already submitted this homework."), a closed homework ("The submission date has passed."), and answers or options that are not the homework's.

**S-07 Leave Request list: `/dashboard/leave`** (`Student Dashboard/Leave Request.png`)
- **+ Add Leave Request** button.
- **Table:** Sl No, Student, Leave Date, Leave Type, Status, Requested By, Attachment, Action.
- Action: **Edit** and **Delete** while the request is PENDING; **View** after it is decided.
- **Built (Dec 2026), as `Student Leave Request 2.png`:** the signed-in student's own requests in the current session (the student comes from the session, never the URL), newest first: title "Leave Request", breadcrumb "Home > Leave Request", "+ Add Leave Request"; Leave Date "20 Dec 2026 – 22 Dec 2026 / (3 Days)", Status badge, Attachment "View" / "No Attachment"; Action pencil + trash while Pending (trash asks "Delete your leave request for …?"), the eye once decided; "No Data Available" with none. A student not enrolled in the current session sees "You are not enrolled in a class this session." and no Add button.

**S-08 Add Leave Request: `/dashboard/leave/new`** (`Student Dashboard/Add Leave Request.png`)
- Fields: **Leave Type *** (active types with Role = Student), **Start Date ***, **End Date ***, Description, Attachment (drag & drop). Cancel / Submit.
- There is no role, class, student or status field. The request is for the logged-in student and always starts as **PENDING**.
- **Built (Dec 2026), as `Add Leave Request 2.png`:** title "Add Leave Request", breadcrumb "Home > Leave Request > Add New"; Leave Type *, Start Date *, End Date *, Description, Attachment (PDF, JPG or PNG, at most 5 MB); toast "Leave request submitted successfully". Any status, student, class or section sent is ignored; Requested By is the student. **`/dashboard/leave/[id]`:** an own Pending request opens the same form, prefilled ("Edit Leave Request"; toast "Leave request updated successfully"); a decided one opens read-only "Leave Request Details" (Leave Type, Leave Date, Days, Status, Approved By, Attachment, Description); another student's request or an unknown id shows 404. Update and delete need the request to be Pending still, inside the save: "This request was already reviewed, so it can't be changed."; overlap: "You already have a pending or approved leave for 21 Dec 2026 – 23 Dec 2026.".

**S-09 Marksheet: `/dashboard/marksheet`** (`Student Dashboard/Marksheet.png`; `Student Marksheet 2.png` given with the task; built Dec 2026)
- **Filtering:** Exam Type * → Search.
- **Result:** the student's own marksheet, with the same content as T-12. Printable / PDF.
- Shown only when marks exist for that exam. Whether results need to be "published" first is OQ-16.
- **Built (Dec 2026):** route `/dashboard/marksheet` (like S-03 and S-05). Title "Marksheet", breadcrumb "Home > Marksheet"; the card "Filtering" with "Select Exam Type" (the active exam types) and Search → `?type=<id>`. The class, section and roll come from the student's enrollment in the current session, never the URL; not enrolled: "You are not enrolled in a class this session."
  - **After a SAME promotion (Dec 2026, A-34):** the marksheet is the current class-section's when it has the student's marks for that exam type, else the newest class-section the student left this session that has them, with that class-section's class and roll.
  - **Published** (OQ-16): when every Exam Assign of that exam type for the student's class-section has the student's entry (marks or Absent). Until then: "Result not published yet". There is no publish step.
  - **The marksheet** (a paper-white sheet, also in the dark theme): the school's header (`SheetHeader`), **MARKSHEET** and the exam type; Student Name, Admission No, Roll, Class (Section), Exam Type; the table Subject Code, Subject Name, Full Mark, Obtained Mark ("Absent" in red), Grade, Point; Total ("412.50 / 500"), Percentage ("82.50%"), GPA ("4.60"), Result (green Pass / red Fail); the footer (`SheetFooter`).
  - **Download PDF:** the sheet on one A4 **portrait** page, `marksheet-<exam-type>-<admission-no>.pdf`.

**S-10 Attendance: `/dashboard/attendance`** (`Student Dashboard/Attendance.png`)
- **Filtering:** View (Short View / Details View), Month (YYYY-MM), Date → Search.
- **Result:** the student's own attendance. Short View shows monthly totals; Details View shows a day-by-day list (no design, OQ-20).
- **Built (Dec 2026), as `Student Dashboard/Attendance 2.png`:** route `/dashboard/attendance` (like S-03 and S-09); sidebar and the phone's More sheet "Attendance". Title "Attendance", breadcrumb "Home > Attendance".
  - **Filtering:** View * (Short View / Details View; default Short View; "Select a view"), Month (default this month), Date (optional; Details View only: it narrows the view to that day) → Search (`?view=&month=&date=`). No future date or month.
  - Only the signed-in student's daily attendance in the current session: the student comes from the session, never the URL (`?student=` is ignored). Not enrolled: "You are not enrolled in a class this session."
  - **Card "Attendance":** Print Now and Pdf Download, then the sheet "ATTENDANCE REPORT" with Student Name, Class ("One (A)"), Date/Period, Printed At. Short View: the legend, the month, and one row of days 1…N (letter or "–"). Details View: Date ("Sat, 19 Dec 2026"), Attendance, Note, newest first, 10 per page on screen.
  - Print and PDF as A-39 (A4 landscape, every row); file `attendance-<admission-no>-<month>.pdf`.

**S-11 My Profile / Update Password: `/dashboard/profile`, `/dashboard/profile/password`** (no student design)
- Same as A-51 / A-52: students also edit their own name, phone and date of birth.

---

### 4.6 System screens (no design)
| ID | Route | Purpose |
|---|---|---|
| X-01 | `/forgot-password` | Request a reset link (3.5). Same card style as P-04. |
| X-02 | `/reset-password` | Set a new password from the emailed link (3.5) |
| X-03 | 403 (rendered inside the area layout) | "You don't have access to this page" + "Go to my dashboard" |
| X-04 | 404 | "Page not found" + link home |
| X-05 | Error boundary | "Something went wrong" + Try again. The error is logged on the server (8.5). |

---

## 5. Screen inventory

All **78 screenshots** are listed. Rows marked "— (no design)" are screens the system needs but that have no screenshot.

### 5.1 Public and auth
| ID | Screen | Role | Route | Purpose | Source screenshot |
|---|---|---|---|---|---|
| P-01 | Home | Public | `/` | School website home | `Frontend/homepage.png` |
| P-02 | About Us | Public | `/about` | About the school | `Frontend/aboutus page.png` |
| P-03 | Online Admission | Public | `/online-admission` | Submit an admission application | `Frontend/onlineadmission.png` |
| P-04 | Staff Login | Admin, Teacher | `/admin/login` | Staff sign-in | `Admin Dashboard/Admin Login.png` (built from `staff-sign-in.html`) |
| P-05 | Student Login | Student | `/login` | Student sign-in | — (built from `student-sign-in.html`) |
| P-06 | Student Register | Public (creates a Student) | `/register` | Student self-registration | — (built from `student-sign-in.html`) |
| X-01 | Forgot Password | Admin, Teacher | `/forgot-password` | Request reset link | — (no design) |
| X-02 | Reset Password | Admin, Teacher | `/reset-password` | Set new password | — (no design) |
| X-03 | Access denied | All | (403) | Wrong-role access. Not used for pages: those redirect to the user's own dashboard (3.3). | — (no design) |
| X-04 | Not found | All | (404) | Unknown route | — (no design) |
| X-05 | Error | All | (error boundary) | Unexpected error | — (no design) |

### 5.2 Admin
| ID | Screen | Role | Route | Purpose | Source screenshot |
|---|---|---|---|---|---|
| A-01 | Dashboard | Admin | `/admin/dashboard` | School-wide stats, charts, calendar | `Admin Dashboard/Admin Dashboard.png` |
| A-02 | Class | Admin | `/admin/academic/classes` | Manage classes | `Admin Dashboard/Class.png` |
| A-03 | Section | Admin | `/admin/academic/sections` | Manage sections | `Admin Dashboard/Section.png` |
| A-04 | Shift | Admin | `/admin/academic/shifts` | Manage shifts | `Admin Dashboard/Shift.png` |
| A-05 | Class Setup list | Admin | `/admin/academic/class-setup` | Class ↔ sections links | `Admin Dashboard/Class Setup.png` |
| A-06 | Class Setup add / edit | Admin | `/admin/academic/class-setup/new`, `/admin/academic/class-setup/[id]/edit` | Link sections to a class | `Admin Dashboard/Class Setup Add.png` (sections: `Class Setup Add 2.png`) |
| A-07 | Subject list | Admin | `/admin/academic/subjects` | Manage subjects | `Admin Dashboard/Subject.png` |
| A-08 | Create / Edit Subject | Admin | `/admin/academic/subjects/new`, `/admin/academic/subjects/[id]/edit` | Add or change a subject | `Admin Dashboard/Subject Add.png` |
| A-09 | Subject Assign list | Admin | `/admin/academic/subject-assign` | Subjects + teachers per class-section | `Admin Dashboard/Subject Assign.png`, `Admin Dashboard/Subject Assign 2.png` (eye icon), `Admin Dashboard/Subject Assign View.png` (popup) |
| A-10 | Subject Assign add / edit | Admin | `/admin/academic/subject-assign/new`, `/admin/academic/subject-assign/[id]/edit` | Assign subjects and teachers | `Admin Dashboard/Subject Assign Add.png` |
| A-11 | Optional Subject Assign | Admin | `/admin/academic/optional-subjects` | Choose each student's optional subject | `Admin Dashboard/Optional Subject Assign.png` |
| A-12 | Time Schedule | Admin | `/admin/academic/time-schedules` | Class / exam time slots | `Admin Dashboard/Time Schedule.png` |
| A-13 | Class Room | Admin | `/admin/academic/class-rooms` | Rooms and capacity | `Admin Dashboard/Class Room.png` |
| A-14 | Class Routine (timetable) | Admin | `/admin/routines/class-routine` | View/edit weekly routine | — (no design; uses T-04) |
| A-15 | Class Routine add | Admin | `/admin/routines/class-routine/new` | Add a day's periods | `Admin Dashboard/Class Routine.png` |
| A-16 | Exam Routine list | Admin | `/admin/routines/exam-routine` | List exam routines | — (no design; uses T-06) |
| A-17 | Exam Routine add / edit | Admin | `/admin/routines/exam-routine/new`, `/admin/routines/exam-routine/[id]/edit` | Add or change an exam day | `Admin Dashboard/Exam Routine.png` |
| A-18 | Exam Type | Admin | `/admin/examination/exam-types` | Manage exam types | `Admin Dashboard/Exam Type 2.png` |
| A-19 | Marks Grade list | Admin | `/admin/examination/marks-grades` | Grading scale | `Admin Dashboard/Marks Grade 2.png` |
| A-20 | Marks Grade add / edit | Admin | `/admin/examination/marks-grades/new`, `/admin/examination/marks-grades/[id]/edit` | Add or change a grade band | `Admin Dashboard/Marks Grade Add 2.png` |
| A-21 | Exam Assign list | Admin | `/admin/examination/exam-assign` | Examined subjects + mark split | `Admin Dashboard/Exam Assign 2.png` (given with the task; the repo has `Exam Assign.png`) |
| A-22 | Exam Assign add / edit | Admin | `/admin/examination/exam-assign/new`, `/admin/examination/exam-assign/[id]/edit` | Assign exams to subjects | `Admin Dashboard/Exam Assign Add 2.png` (given with the task; the repo has `Exam Assign Add.png`) |
| A-23 | Marks Register list | Admin | `/admin/examination/marks-register` | Entered mark sheets, View modal | `Admin Dashboard/Marks Register.png` (`Marks Register 2.png`, `Marks Register View.png` given with the task) |
| A-24 | Marks Register add / edit | Admin | `/admin/examination/marks-register/new`, `/admin/examination/marks-register/[id]/edit` | Enter or change marks | `Admin Dashboard/Marks Register Add.png` (`Marks Register Add 2.png` given with the task) |
| A-25 | Examination Settings | Admin | `/admin/examination/settings` | Pass mark % | `Admin Dashboard/Examination Settings 2.png` |
| A-26 | Homework list | Admin | `/admin/homework` | Manage homework | `Admin Dashboard/Homework.png` (`Homework 2.png` given with the task) |
| A-27 | Homework add | Admin | `/admin/homework/new`, `/admin/homework/[id]/edit` | Post homework | `Admin Dashboard/Homework add.png` (`Homework Add Document.png`, `Homework Add Quiz.png` given with the task) |
| — | Homework Submissions | Admin | `/admin/homework/[id]/submissions` | Mark submissions | — (no design) |
| A-28 | Question Group | Admin | `/admin/homework/question-groups` | Question bank groups | `Admin Dashboard/Question Group.png` (`Question Group 2.png` given with the task) |
| A-29 | Question List | Admin | `/admin/homework/questions` | Question bank | `Admin Dashboard/Question List.png` (`Question List 2.png` given with the task) |
| A-30 | Question Create | Admin | `/admin/homework/questions/new`, `/admin/homework/questions/[id]/edit` | Add a question | `Admin Dashboard/Question Create.png` (`Question Create 2.png`, `Question Create Type.png`, `Question Create Answer.png` given with the task) |
| A-31 | Student List | Admin | `/admin/students` | Manage students | `Admin Dashboard/Student List 2.png` |
| A-32 | Student Create / Edit | Admin | `/admin/students/new`, `/admin/students/[id]/edit` | Add or edit a student + login | `Admin Dashboard/Student Create 2.png`, `Admin Dashboard/Student Edit.png` |
| A-33 | Student Category | Admin | `/admin/students/categories` | Student categories | `Admin Dashboard/Student Category 2.png` (built from this one: "SL", "Irregular"); older `Admin Dashboard/Student Category.png` |
| A-34 | Promote Students | Admin | `/admin/students/promote` | Move students to another class this session (SAME) or into the next session (NEXT) | `Admin Dashboard/Promote Students 2.png` (given with the task; built from this one); older `Admin Dashboard/Promote Students.png` (the empty form) |
| A-35 | Online Admission list | Admin | `/admin/online-admission` | Review applications | `Admin Dashboard/Online Admission.png` |
| A-36 | Admission Fees | Admin | `/admin/online-admission/fees` | Admission fee per class-section | `Admin Dashboard/Admission Fees.png` |
| A-37 | Daily Attendance | Admin | `/admin/attendance/daily` | Take daily attendance | `Admin Dashboard/Daily Attendance.png` |
| A-38 | Subject Attendance | Admin | `/admin/attendance/subject` | Take subject attendance | `Admin Dashboard/Subject Attendance.png` |
| A-39 | Daily Attendance Report | Admin | `/admin/attendance/report` | Attendance report | `Admin Dashboard/Daily Attendance Report.png` |
| A-40 | Leave Type | Admin | `/admin/leave/types` | Leave types per role | `Admin Dashboard/Leave Type.png` |
| A-41 | Leave Request list | Admin | `/admin/leave/requests` | Review and approve leave | `Admin Dashboard/Leave Request.png` |
| A-42 | Leave Request add | Admin | `/admin/leave/requests/new`, `/admin/leave/requests/[id]/edit` | Add leave for a student, or edit and decide a request | `Admin Dashboard/Leave Request add.png` |
| A-43 | Fees Group | Admin | `/admin/fees/groups` | Fee groups | `Admin Dashboard/Fees Group 2.png` (built from this one: "SL"); older `Admin Dashboard/Fees Group.png` |
| A-44 | Fees Type | Admin | `/admin/fees/types` | Fee types | `Admin Dashboard/Fees Type 2.png` (built from this one: "SL", codes); older `Admin Dashboard/Fees Type.png` |
| A-45 | Fees Master list | Admin | `/admin/fees/masters` | Fee amounts and due dates | `Admin Dashboard/Fees Master 2.png` (built from this one: "SL"); older `Admin Dashboard/Fees Master.png` |
| A-46 | Fees Master add | Admin | `/admin/fees/masters/new` (edit: `/admin/fees/masters/[id]/edit`) | Add a fee master | `Admin Dashboard/Fees Master Add 2.png` (built from this one); older `Admin Dashboard/Fees Master add.png` |
| A-47 | Staff list | Admin | `/admin/staff` | Manage staff (teachers) | `Admin Dashboard/Staff 2.png` |
| A-48 | Create / Edit Staff | Admin | `/admin/staff/new`, `/admin/staff/[userId]/edit` | Add or edit a teacher + login | `Admin Dashboard/Staff Add 2.png` |
| A-49 | Department | Admin | `/admin/staff/departments` | Departments | `Admin Dashboard/Staff Department 2.png` |
| A-50 | Designation | Admin | `/admin/staff/designations` | Designations | `Admin Dashboard/Staff Designation 2.png` |
| A-51 | My Profile | Admin | `/admin/profile` | Own profile | `Admin Dashboard/Admin Profile.png` |
| A-52 | Update Password | Admin | `/admin/profile/password` | Change own password | `Admin Dashboard/Admin Password Update.png` |
| A-53 | Parent List | Admin | `/admin/guardians` | Guardian records for Student Create | `Admin Dashboard/Guardian List.png` |
| A-54 | Parent Create / Edit | Admin | `/admin/guardians/new`, `/admin/guardians/[id]/edit` | Add and edit a guardian | `Admin Dashboard/Guardian Create.png` (edit: no design) |
| A-55 | Student Details | Admin | `/admin/students/[id]` | One student's profile, guardian, fees, result, exam, attendance and leave (`?tab=`) | `Admin Dashboard/Student Details Profile.png` (and the other tab screenshots) |
| A-56 | Fees Assign list | Admin | `/admin/fees/assign` | Fees groups assigned to class-sections; the Students List modal | `Fees Assign 2.png`, `Fees Assign Students 2.png` (given with the Fees part 3 brief) |
| A-57 | Fees Assign add | Admin | `/admin/fees/assign/new` (edit: `/admin/fees/assign/[id]/edit`) | Assign a group's fees to a class-section's students | `Fees Assign Add 2.png` (given with the Fees part 3 brief) |
| A-58 | Fees Collect search | Admin | `/admin/fees/collect` | Find a student with fees in the working session | `Admin Dashboard/Fees Collect 2.png` (given with the Fees part 4 brief) |
| A-59 | Fees Collect details | Admin | `/admin/fees/collect/[studentId]` | A student's fees: collect them (the payment modal), revert a payment | `Admin Dashboard/Fees Collect Details 2.png`, `Admin Dashboard/Fees Collect Pay 2.png` (given with the Fees part 4 brief) |
| A-60 | Due Fees | Admin | `/admin/reports/due-fees` | Unpaid fees past their due date, with today's fine (BR-F5); print, PDF | `Admin Dashboard/Due Fees 2.png` (given with the fee reports brief) |
| A-61 | Fees Collection | Admin | `/admin/reports/fees-collection` | Active payments in a date range, by payment method (BR-F7); print, PDF | `Admin Dashboard/Fees Collection 2.png` (given with the fee reports brief) |

### 5.3 Teacher
| ID | Screen | Role | Route | Purpose | Source screenshot |
|---|---|---|---|---|---|
| T-01 | Dashboard | Teacher | `/teacher/dashboard` | Stats, charts, calendar | `Teacher Dashboard/Teacher Dashboard.png` |
| T-02 | Student List | Teacher | `/teacher/students` | Read-only student list | `Teacher Dashboard/Student List 2.png` |
| T-03 | Daily Attendance | Teacher | `/teacher/attendance/daily` | Take attendance | `Teacher Dashboard/Attendance.png` |
| T-04 | Class Routine (timetable) | Teacher | `/teacher/routines/class-routine` | Weekly drag-and-drop timetable | `Teacher Dashboard/Class Routine.png` |
| T-05 | Class Routine add | Teacher | `/teacher/routines/class-routine/new` | Add periods | `Teacher Dashboard/Class Routine add.png` |
| T-06 | Exam Routine list | Teacher | `/teacher/routines/exam-routine` | List exam routines | `Teacher Dashboard/Exam Routine.png` |
| T-07 | Exam Routine add / edit | Teacher | `/teacher/routines/exam-routine/new`, `/teacher/routines/exam-routine/[id]/edit` | Add or change an exam day | `Teacher Dashboard/Exam Routine Add.png` |
| T-08 | Marks Register list | Teacher | `/teacher/examination/marks-register` | Entered mark sheets | `Teacher Dashboard/Marks Register.png` |
| T-09 | Marks Register add / edit | Teacher | `/teacher/examination/marks-register/new`, `/teacher/examination/marks-register/[id]/edit` | Enter or change marks | `Teacher Dashboard/Marks Register Add.png` |
| T-10 | Homework list | Teacher | `/teacher/homework` | Manage homework; also Question Group and Question List (`/teacher/homework/question-groups`, `/teacher/homework/questions`; OQ-11) | `Teacher Dashboard/Homework.png` |
| T-11 | Homework add | Teacher | `/teacher/homework/new`, `/teacher/homework/[id]/edit` | Post homework | — (no design; uses A-27) |
| — | Homework Submissions | Teacher | `/teacher/homework/[id]/submissions` | Mark submissions | — (no design; as the admin's) |
| T-12 | Marksheet | Teacher | `/teacher/reports/marksheet` | Student marksheet report | `Teacher Dashboard/Marksheet.png` |
| T-13 | Merit List | Teacher | `/teacher/reports/merit-list` | Ranked results | `Teacher Dashboard/Merit List.png` |
| T-14 | Due Fees | Teacher | `/teacher/reports/due-fees` | Unpaid fees report | `Teacher Dashboard/Due Fees.png` |
| T-15 | Attendance report | Teacher | `/teacher/attendance/report` | Attendance report | `Teacher Dashboard/Attendance Report.png` |
| T-16 | Profile / Password | Teacher | `/teacher/profile` | Own profile and password | — (no design; uses A-51/A-52) |
| T-17 | Parent List | Teacher | `/teacher/guardians` | Read-only guardian list | `Teacher Dashboard/Guardian List.png` |
| T-18 | Student Details | Teacher | `/teacher/students/[id]` | One student's details, read-only | — (A-55 without Edit and Delete) |

### 5.4 Student
| ID | Screen | Role | Route | Purpose | Source screenshot |
|---|---|---|---|---|---|
| S-01 | Dashboard | Student | `/dashboard` | Own info, counts, events | `Student Dashboard/Student Dashboard.png` |
| S-02 | Subject | Student | `/dashboard/subjects` | Own subjects + teachers | `Student Dashboard/Subject.png` (`Subject 2.png` given with the task) |
| S-03 | Class Routine | Student | `/dashboard/class-routine` | Printable weekly routine | `Student Dashboard/Class Routine.png` |
| S-04 | Fees | Student | `/dashboard/fees` | Own fees, dues, payable | `Student Dashboard/Fees.png` (built with the Fees Overview of `Student Details Fees 2.png` above the design's table) |
| S-05 | Exam Routine | Student | `/dashboard/exam-routine` | Own exam routine + PDF | `Student Dashboard/Exam Routine.png` |
| S-06 | Homework | Student | `/dashboard/homework`, `/dashboard/homework/[id]` | Own homework, submit | `Student Dashboard/homework.png` (`Homework 2.png` given with the task) |
| S-07 | Leave Request list | Student | `/dashboard/leave` | Own leave requests + status | `Student Dashboard/Leave Request.png` |
| S-08 | Add Leave Request | Student | `/dashboard/leave/new`, `/dashboard/leave/[id]` (edit while Pending, else read-only) | Apply for leave | `Student Dashboard/Add Leave Request.png` |
| S-09 | Marksheet | Student | `/dashboard/marksheet` | Own marksheet + PDF | `Student Dashboard/Marksheet.png` (`Student Marksheet 2.png` given with the task) |
| S-10 | Attendance | Student | `/dashboard/attendance` | Own attendance | `Student Dashboard/Attendance.png` |
| S-11 | Profile / Password | Student | `/dashboard/profile`, `/dashboard/profile/password` | Own profile and password | — (no design; uses A-51/A-52) |

- Phase 1 moved S-01 to `/dashboard`, and the protected student area is `/dashboard/*`; S-11 is built there, and so are S-02 to S-10 (routes above).

**Count check:** 3 Frontend + 51 Admin (A-01–A-52 without A-14 and A-16, plus P-04) + 14 Teacher + 10 Student = **78 screenshots**.

Later designs, given with the feature briefs and not in `docs/reference/screenshots/`: A-53, A-54 and T-17 (Guardian), the "2" versions of Student Category, Student List, Student Create and the teacher's Student List, Student Edit, and the seven Student Details tabs (A-55; T-18 reuses them); Exam Type 2, Marks Grade 2, Marks Grade Add 2 and Examination Settings 2 (A-18–A-20, A-25); Question Group 2, Question List 2, Question Create 2, Question Create Type, Question Create Answer, Homework 2, Homework Add Document and Homework Add Quiz (A-26–A-30), and the student's Homework 2 (S-06); Fees Assign 2, Fees Assign Add 2 and Fees Assign Students 2 (A-56, A-57), Student Details Fees 2 (the A-55 Fees tab, also S-04's cards), and Fees Collect 2, Fees Collect Details 2 and Fees Collect Pay 2 (A-58, A-59); Due Fees 2 and Fees Collection 2 (A-60, A-61).

---

## 6. Data model

### 6.1 Conventions
- **Database:** MySQL 8, InnoDB, utf8mb4. All foreign keys are enforced.
- **IDs:** Better Auth tables use Better Auth's string IDs. Domain tables use auto-increment integer IDs.
- **Timestamps:** every table has `created_at` and `updated_at`. Tables that record school activity (attendance, marks, homework, leave, fees, admissions) also have `created_by` / `updated_by` (user ID).
- **Status:** `ACTIVE` / `INACTIVE` on every setup table (as designed), default `ACTIVE`. One shared Prisma enum, `RecordStatus`.
- **Data types:**
  - money: `DECIMAL(12,2)`
  - marks and percentages: `DECIMAL(6,2)`
  - grade points: `DECIMAL(3,2)`
  - dates: `DATE`; times of day: `TIME`
- **Session-scoped** tables have a `session_id`. They are marked **[S]** below.
- **Delete rules:**
  - Parent records cannot be deleted while other records use them (RESTRICT).
  - Child rows of a form (routine periods, assign items, mark parts, documents) are deleted with their parent (CASCADE). Student documents are the exception so far: their keys are Restrict and the student delete removes them in its own transaction, with their file rows.
- **Files:** uploads are stored in file storage (OQ-36). The database keeps only a `file` row.
  - **Built (Dec 2026, with A-54):** files are stored on disk in `UPLOAD_DIR` (default `uploads/`, outside `public/`, git-ignored) as `<random uuid>.<jpg|png|webp|pdf|doc|docx>`, and served only by `GET /api/files/[id]`: 401 signed out, 404 unknown, 403 when `canViewFile` (`permissions.ts`) says no, with the stored type, `X-Content-Type-Options: nosniff` and `Cache-Control: private`. Who sees what (Dec 2026, with the Students module): admins every file; teachers guardian and student photos; a student their own photo; documents only admins. With Homework (Dec 2026): teachers also see every homework document and submission file; a student sees the document of an Active homework of their class-section and session, and their own submission and answer files (BR-H7). Documents are sent as attachments with their original name.
  - A record links its files with `onDelete: Restrict`. Replacing or deleting runs in this order: check, then write the new files; one transaction creates their rows, relinks the record and deletes the old rows; after the commit the old files are deleted (a failure is logged by file id only). If the transaction fails, the new files are deleted instead.

### 6.2 Entities

**Auth (Better Auth)**

| Entity | Key fields | Relationships |
|---|---|---|
| `user` | id, name, email (unique), email_verified, image, **role** (`admin`/`teacher`/`student`), **username** (unique, students; VARCHAR(30), lower case) and **display_username** (as typed; Better Auth's username plugin), **phone** (nullable, up to 20), **date_of_birth** (nullable DATE), created_at. Phone and date of birth are edited on the profile pages; the Staff and Student modules will read them from here | 1–1 `staff` or `student`; 1–n `session`, `account` |
| `session` | id, user_id, token, expires_at, ip_address, user_agent | n–1 `user` |
| `account` | id, user_id, provider_id (`credential`), password (hash) | n–1 `user` |
| `verification` | id, identifier, value, expires_at | Password reset tokens |

Note: Better Auth requires an email on every user. A student without an email gets a generated, non-deliverable placeholder address that is never shown or used for mail.

**School settings and sessions**

| Entity | Key fields | Relationships |
|---|---|---|
| `academic_session` | id, name (e.g. "2026", unique), is_current (exactly one true), status. Start and end dates: OQ-26 | Referenced by every [S] table. Model `AcademicSession`; seeded until OQ-26. A-34 Promote Students (NEXT) adds the next year's row ("2027") when it has none: Active, never current |
| `setting` | key (VARCHAR(50), primary key), value (VARCHAR(255), text), updated_at | Keys: school_name, school_address, school_phone, school_email, currency_symbol ("$"), **exam_pass_mark** (33; first planned as average_pass_mark). Built Dec 2026 with exam_pass_mark only (A-25), seeded insert-only; the other keys come with their screens |
| `file` | id, storage_key (VARCHAR(64), unique, random), original_name (VARCHAR(255)), mime_type (VARCHAR(100), the detected type), size_bytes, uploaded_by → user (Restrict), created_at. Built Dec 2026 (Prisma model `UploadedFile`: `File` is a global class) | Referenced by any table with an upload |

**Academic setup**

| Entity | Key fields | Relationships |
|---|---|---|
| `class` | id, name (unique), status | Prisma model **`SchoolClass`** ("Class" is a JavaScript keyword); the table keeps this name. Later tables point here with `onDelete: Restrict` (BR-G3) |
| `section` | id, name (unique), status | Model `Section`; `onDelete: Restrict` as for `class` |
| `shift` | id, name (unique), status | Model `Shift`; `onDelete: Restrict` as for `class` |
| `class_setup` | id, class_id (unique), status | Model `ClassSetup`. n–n `section` via `class_setup_section` (model `ClassSetupSection`: class_setup_id, section_id, primary key on the pair). Deleting a setup deletes its links (`onDelete: Cascade`); class and section are `onDelete: Restrict`. No session column (OQ-17) |
| `subject` | id, name, code (unique), category (`MANDATORY`/`OPTIONAL`), type (`THEORY`/`PRACTICAL`), status | Model `Subject` (enums `SubjectCategory`, `SubjectType`). Code stored in upper case. Later tables point here with `onDelete: Restrict` (BR-G3) |
| `subject_assign` [S] | id, session_id, class_id, section_id, status. Unique (session, class, section) | 1–n `subject_assign_item`. Session, class and section: `onDelete: Restrict` |
| `subject_assign_item` | id, subject_assign_id, subject_id, teacher_id (→ `user` with role teacher until `staff` exists). Unique (subject_assign_id, subject_id) | Deleted with its assign (`Cascade`); subject and teacher: `Restrict` |
| `student_optional_subject` [S] | id, session_id, student_id, subject_id. Unique (session, student) | Subject must be category OPTIONAL |
| `time_schedule` | id, type (`CLASS`/`EXAM`), start_time, end_time, status. Unique (type, start_time, end_time) | Model `TimeSchedule` (enum `TimeScheduleType`). Not session-scoped. Times are 24-hour "HH:MM" text (`CHAR(5)`), with no date or time zone |
| `class_room` | id, room_no (unique), capacity, status | Model `ClassRoom`. Later tables point here with `onDelete: Restrict` (BR-G3) |

**Routines**

| Entity | Key fields | Relationships |
|---|---|---|
| `class_routine` [S] | id, session_id, class_id, section_id, shift_id (nullable: an optional label), day (`SAT`…`FRI`, enum `Weekday`), time_schedule_id (type CLASS), subject_id, teacher_id (→ `user`), class_room_id, created_at, updated_at. **One row per period** (built Dec 2026; it replaces the planned `class_routine` + `class_routine_period`). Unique (session, class, section, day, time_schedule) `uq_routine_class_slot`; (session, day, time_schedule, teacher) `uq_routine_teacher_slot`; (session, day, time_schedule, class_room) `uq_routine_room_slot` (BR-R2) | Model `ClassRoutine`. Every foreign key is `onDelete: Restrict` (BR-G3); teacher_id is always the Subject Assign teacher of the subject (OQ-18) |
| `exam_routine` [S] | id, session_id, class_id, section_id, exam_type_id, exam_date (`DATE`), created_at, updated_at. **One row per class-section, exam type and date** (built Dec 2026). Unique (session, class, section, exam_type, exam_date) `uq_exam_routine_day` (BR-R4 rule 1) | Model `ExamRoutine`. 1–n `exam_routine_paper`. Every foreign key is `onDelete: Restrict` (BR-G3) |
| `exam_routine_paper` | id, exam_routine_id, subject_id, time_schedule_id (type EXAM), class_room_id, created_at, plus **copies** of its routine's session_id, class_id, section_id, exam_type_id and exam_date (no foreign keys; written with the paper, so the indexes below can span an exam). Unique (exam_routine, time_schedule) `uq_paper_routine_slot` (rule 2); (session, class, section, exam_type, subject) `uq_paper_exam_subject` (rule 3); (exam_date, time_schedule, class_room) `uq_paper_room_slot` (rule 4); (class, section, exam_date, time_schedule) `uq_paper_class_slot` (rule 5) | Model `ExamRoutinePaper`. Its routine, subject, slot and room are `onDelete: Restrict`; a routine's papers are deleted with it in the same transaction, by the code |

**Examinations**

| Entity | Key fields | Relationships |
|---|---|---|
| `exam_type` | id, name (unique, VARCHAR(100)), status, created_at, updated_at. Built Dec 2026 | |
| `marks_grade` | id, name (unique, VARCHAR(20)), point (DECIMAL(3,2), 0.00–5.00), percent_from, percent_upto (SMALLINT: whole numbers 0–100, both ends included), remarks (VARCHAR(255), nullable), status, created_at, updated_at. Built Dec 2026 | Not session-scoped: one scale for every session |
| `exam_assign` [S] | id, session_id, exam_type_id, class_id, section_id, subject_id, total_mark (DECIMAL(6,2): the sum of its parts, at most 1000), created_at, updated_at. Built Dec 2026. Unique (session, exam_type, class, section, subject) `uq_exam_assign` | Model `ExamAssign`. 1–n `exam_assign_part`. Every foreign key is `onDelete: Restrict` (BR-G3); `marks_register` points here the same way, one per assign |
| `exam_assign_part` | id, exam_assign_id, title (VARCHAR(50), e.g. "Written"), mark (DECIMAL(6,2), > 0), sort_order (SMALLINT). Built Dec 2026. Unique (exam_assign, title) `uq_exam_assign_part_title`, any case through the collation | Model `ExamAssignPart`. Mark distribution (OQ-15). `onDelete: Restrict`: deleted with its assign by the code, in one transaction |
| `marks_register` [S] | id, session_id, exam_assign_id (gives exam type, class, section, subject), created_at, updated_at (DATETIME(3): the edit form's copy check). Built Dec 2026. Unique (exam_assign_id) `uq_marks_register_assign` | Model `MarksRegister`. 1–n `marks_register_entry`. Every foreign key is `onDelete: Restrict`; a delete removes the entry parts, entries and register in one transaction |
| `marks_register_entry` | id, marks_register_id, student_id, is_absent (default false), obtained_total (DECIMAL(6,2): the sum of its parts, computed on the server; 0 when absent). Built Dec 2026. Unique (marks_register_id, student_id) `uq_marks_entry_student` | Model `MarksRegisterEntry`. 1–n `marks_register_entry_part`. A student not entered has no row. `student_id` Restrict: a student with marks can't be deleted (A-31's "has records" message) |
| `marks_register_entry_part` | id, entry_id, exam_assign_part_id, mark (DECIMAL(6,2), 0 to the part's mark, at most 2 decimals). Built Dec 2026. Unique (entry_id, exam_assign_part_id) `uq_marks_entry_part` | Model `MarksRegisterEntryPart`. None for an absent student. `exam_assign_part_id` Restrict: the assign's distribution is locked once it has marks |

**Homework and question bank**

| Entity | Key fields | Relationships |
|---|---|---|
| `question_group` | id, name (VARCHAR(100), unique), status. Built Dec 2026 | Model `QuestionGroup`. 1–n `question`; a group with questions can't be deleted |
| `question` | id, question_group_id, type (`SINGLE_CHOICE`/`MULTIPLE_CHOICE`/`TRUE_FALSE`/`DESCRIPTIVE`/`FILE_SUBMISSION`), question_text (VARCHAR(1000)), mark (DECIMAL(6,2)), status, created_by. Built Dec 2026 | Model `Question`. 1–n `question_option`. Used in homework: only its status changes, and it can't be deleted (BR-H6) |
| `question_option` | id, question_id, option_text (VARCHAR(255)), is_correct, sort_order (SMALLINT). Unique (question_id, sort_order) `uq_question_option_order` | Model `QuestionOption`. None for Descriptive and File Submission; True / False has "True" and "False" |
| `homework` [S] | id, session_id, class_id, section_id, subject_id, type (`DOCUMENTS`/`QUIZ`, OQ-10), marks (DECIMAL(6,2); a quiz's is the sum of its questions' marks), date, submission_date (DATE), description (TEXT, null), document_file_id (null, unique), status, created_by, updated_by. Index (session_id, class_id, section_id). Built Dec 2026 | Model `Homework`. 1–n `homework_question`, 1–n `homework_submission` |
| `homework_question` | id, homework_id, question_id, sort_order. Unique (homework_id, question_id) `uq_homework_question` | Model `HomeworkQuestion`: a quiz's questions, in order |
| `homework_submission` | id, homework_id, student_id, file_id (null, unique; Documents), submitted_at, evaluated_mark (DECIMAL(6,2), null until evaluated), evaluated_by (null), evaluated_at (null). Unique (homework_id, student_id) `uq_submission_student`: one submission per student | Model `HomeworkSubmission`. 1–n `homework_answer`. `student_id` Restrict: a student with submissions can't be deleted (A-31's "has records" message) |
| `homework_answer` | id, submission_id, question_id, answer_text (TEXT, null), file_id (null, unique), mark (DECIMAL(6,2), null = not marked yet). Unique (submission_id, question_id) `uq_homework_answer` | Model `HomeworkAnswer`. 1–n `homework_answer_option` |
| `homework_answer_option` | id, answer_id, question_option_id. Unique (answer_id, question_option_id) `uq_homework_answer_option` | Model `HomeworkAnswerOption`: the options the student chose |

Built Dec 2026 (migration `add_homework_tables`, new tables only). Every foreign key is `onDelete: Restrict`; the code deletes in transactions. Every table has created_at and updated_at. Homework documents and submission and answer files are rows of the shared `file` table (BR-H7).

**People**

| Entity | Key fields | Relationships |
|---|---|---|
| `department` | id, name (unique, VARCHAR(100)), manager_user_id (nullable → `user`), status, created_at, updated_at. Built Dec 2026. The manager is **`manager_user_id`, not `manager_staff_id`**: the manager is a teacher's login account; a staff record has exactly one user (`staff.user_id` unique), so the same id names the staff member, including a seeded teacher with no staff row. `onDelete: Restrict` | Used by students and staff (OQ-27); n–1 `user` (manager) |
| `designation` | id, name (unique, VARCHAR(100)), status, created_at, updated_at. Built Dec 2026 | Used by staff (`staff.designation_id`, `onDelete: Restrict`, BR-G3) |
| `staff` | id, user_id (unique → `user`), staff_code (unique ignoring case, VARCHAR(20), "Staff Id"), designation_id → `designation`, department_id → `department`, first_name (50), last_name (50, nullable), father_name (100), mother_name (100), gender, date_of_birth (DATE), joining_date (DATE), marital_status (MARRIED, UNMARRIED), phone (20, as typed), phone_digits (20, unique: the phone's digits, set by the server), emergency_contact (20), basic_salary (DECIMAL(12,2)), current_address (255), permanent_address (255), image_file_id → `file` (unique), must_change_password (default false), status (default ACTIVE), created_at, updated_at. Built Dec 2026 (OQ-23). Only designation, department, first name, gender, date of birth, phone, basic salary and Staff Id are required. **No email column:** the email is `user.email` (the login). Every save copies the name ("First Last"), phone and date of birth to the `user` row. Every foreign key `onDelete: Restrict` | 1–1 `user` (role always "teacher", BR-P7); n–1 `designation`, `department`; 1–n `staff_document`. A teacher made by the seed has no staff row until an admin saves Edit Staff |
| `staff_document` | id, staff_id → `staff`, name (100), file_id → `file` (unique), created_at. Built Dec 2026; `onDelete: Restrict` | n–1 `staff` |
| `guardian` | id, name (100), phone (20, as typed), phone_digits (20, unique: the phone's digits, set by the server), email (255, lower case), profession (100), relation (50), address (255), position (100), place_of_work (150), image_file_id → file (unique), father_name (100), father_profession (100), father_nationality (100), father_phone (20), father_id_number (50), father_image_file_id → file (unique), mother_name (100), mother_profession (100), mother_phone (20), mother_id_number (50), mother_image_file_id → file (unique), status, created_at, updated_at. Only name, phone and status are required. The file links use `onDelete: Restrict`. Built Dec 2026 (OQ-7) | 1–n `student` (`student.guardian_id`, BR-P3) |
| `student_category` | id, name (unique), status | Model `StudentCategory`. Not session-scoped. `student.student_category_id` points here: nullable, with `onDelete: Restrict` (BR-G3) |
| `student` | id, user_id (unique), admission_no (unique, VARCHAR(20)), first_name, last_name (VARCHAR(50)), arabic_name (100), date_of_birth (DATE), gender (`MALE`/`FEMALE`, nullable), religion (20), blood_group (3), student_category_id (nullable), guardian_id, admission_date (DATE), attended_previously, previous_school_info (TEXT), previous_school_file_id (unique, nullable → file), mobile, emergency_contact (20), email (unique, nullable), residence_address, health_status (255), place_of_birth, nationality, spoken_language, id_certificate (100), cpr_number (50), rank_in_family (default 1), siblings_count (default 0), image_file_id (unique, nullable → file), must_change_password (default false), status, created_at, updated_at. Built Dec 2026; department_id (nullable → department) added Dec 2026 with A-49: required by the form, NULL in the database for students saved before departments existed. Every relation is `onDelete: Restrict` | 1–n `student_enrollment`, `student_document` |
| `student_enrollment` [S] | id, student_id, session_id, class_id, section_id, shift_id (nullable), roll_no (SMALLINT), status, created_at, updated_at. Unique (student, session); unique (session, class, section, roll_no). Built Dec 2026; every relation Restrict | The student's class for a session. Promotion into the next session (A-34 NEXT) creates a new row; a promotion within the session (SAME) updates its class, section and roll. |
| `student_promotion` | id, student_id, from_session_id, from_class_id, from_section_id, from_roll_no (SMALLINT), to_session_id, to_class_id, to_section_id, to_roll_no (SMALLINT), result (`PASS`/`FAIL`/`PENDING`: the Final Exam's result when promoted, information only), promoted_by → user, promoted_at. An index on each foreign key. Built Dec 2026 with A-34 (migration `add_student_promotion_table`); every relation Restrict; never updated or deleted by the app | One row per student per promotion: where they were and where they went. Shown as the Promotion History (A-55, T-18); keeps the class-sections a SAME promotion left, for the Result tab and S-09. A student, class, section or session in it can't be deleted |
| `student_document` | id, student_id, name (VARCHAR(100)), file_id (unique), created_at. Built Dec 2026 without `kind`: the previous school document is `student.previous_school_file_id` | Deleted with the student, in the delete's transaction (Restrict keys) |

**Admission**

| Entity | Key fields | Relationships |
|---|---|---|
| `online_admission` | id, application_no (unique, `ADM-YYYY-NNNN`), session_id, class_id, section_id, shift_id (nullable), all P-03 fields (first/last name, email, date_of_birth, gender, religion, place_of_birth, nationality, spoken_language, residence_address, attended_previously, previous_school_name, document_name, guardian/father/mother name, phone, profession, father_nationality), status (`PENDING` / `APPROVED` / `REJECTED`, default PENDING), reviewed_by (user), reviewed_at, submitted_ip_hash (HMAC-SHA256 of the IP, never the IP), created_at, updated_at. Indexes (status, created_at), (session, class, section), (submitted_ip_hash, created_at) | Session, class, section, shift and reviewer: all Restrict. Not session-scoped in the admin list (every session). May later link to a created `student` (OQ-8) |
| `online_admission_file` | id, online_admission_id, kind (`STUDENT_IMAGE` / `GUARDIAN_IMAGE` / `FATHER_IMAGE` / `MOTHER_IMAGE` / `DOCUMENT`, unique per application), storage_key (unique), original_name, mime_type, size_bytes, created_at | The visitor's files (the shared `file` table needs an uploader). Restrict; Delete removes the rows with the application, then the stored files |
| `online_admission_counter` | year (PK), last_no | The year's last application number (BR-O2, BR-O3): never goes back, so a deleted number isn't reused |
| `admission_fee` | id, fees_group_id (group with is_online_admission_fee = true), class_id, section_id, description. Amount source: OQ-9 | |

**Attendance and leave**

| Entity | Key fields | Relationships |
|---|---|---|
| `attendance` [S] (daily) | id, session_id, student_id, class_id, section_id (the class-section at save time), date (DATE), status (`PRESENT`/`LATE`/`ABSENT`/`HALF_DAY`/`HOLIDAY`/`LEAVE`), note (VARCHAR 255, nullable), created_by, updated_by, created_at, updated_at. Unique `uq_attendance_student_date` (student_id, date); index (session_id, class_id, section_id, date). Built Dec 2026 | Every foreign key `onDelete: Restrict` |
| `subject_attendance` [S] | The same columns plus subject_id. Unique `uq_subject_attendance` (student_id, subject_id, date); index (session_id, class_id, section_id, subject_id, date). Built Dec 2026 | Restrict, as `attendance`; OQ-39: separate from daily attendance |
| `leave_type` | id, name (VARCHAR 100, unique), description (VARCHAR 500, nullable), role (`STUDENT`/`TEACHER`, default `STUDENT`; always `STUDENT` so far, OQ-22), status, created_at, updated_at. Built Dec 2026 (migration `add_leave_tables`) | |
| `leave_request` [S] | id, session_id (the admin's working session or the student's current session at create), student_id, leave_type_id, start_date (DATE), end_date (DATE), days (SMALLINT, counted on the server), description (TEXT, nullable), attachment_file_id (nullable, unique), status (`PENDING`/`APPROVED`/`REJECTED`, default `PENDING`), requested_by (user), approved_by (user, nullable; the admin who approved or rejected), approved_at (nullable), updated_by (user), created_at, updated_at. Index (student_id, start_date, end_date) and (session_id, status). Built Dec 2026; student leave only: the planned requester_role and staff_id wait for teacher leave (OQ-6) | Every foreign key `onDelete: Restrict` |

**Fees**

| Entity | Key fields | Relationships |
|---|---|---|
| `fees_group` | id, name (VARCHAR 100, unique), description (VARCHAR 500, nullable), is_online_admission_fee (BOOLEAN, default false; BR-F6), status (default ACTIVE), created_at, updated_at. Built Dec 2026 (migration `add_fees_group_and_type_tables`) | `fees_master` points here (`onDelete: Restrict`) |
| `fees_type` | id, name (VARCHAR 100, unique), code (VARCHAR 20, nullable, unique; saved in upper case, NULL for no code), description (VARCHAR 500, nullable), status (default ACTIVE), created_at, updated_at. Built Dec 2026 | `fees_master` points here (`onDelete: Restrict`) |
| `fees_master` [S] | id, session_id, fees_group_id, fees_type_id, due_date (DATE), amount (DECIMAL 10,2), fine_type (`NONE` / `PERCENTAGE` / `FIXED`, default NONE; OQ-14), fine_percentage (DECIMAL 5,2, default 0), fine_amount (DECIMAL 10,2, default 0), status (default ACTIVE), created_at, updated_at. Unique (session, group, type) `uq_fees_master_session_group_type`; indexes on group and type. Built Dec 2026 (migration `add_fees_master_table`) | session, group and type with `onDelete: Restrict`; `student_fee` points here (`onDelete: Restrict`) |
| `fees_assign` [S] | id, session_id, fees_group_id, class_id, section_id, gender (`MALE`/`FEMALE`, nullable: the saved filter), student_category_id (nullable: the saved filter), created_by, updated_by (user ids), created_at, updated_at. Unique (session, group, class, section) `uq_fees_assign_session_group_class_section`; indexes on group, class, section, category and the two users. Built Dec 2026 (migration `add_fees_assign_tables`) | every relation `onDelete: Restrict`; 1–n `student_fee` |
| `student_fee` | id, fees_assign_id, student_id, fees_master_id, amount (DECIMAL 10,2: copied from the fees master when assigned), discount, tax_amount, paid_amount (DECIMAL 10,2, default 0: the active payment's total paid, 0 when unpaid; OQ-13), status (`UNPAID`/`PARTIAL`/`PAID`, default UNPAID; BR-F4), created_at, updated_at. Unique (student, fees_master) `uq_student_fee_student_master`: a student has a fees master's fee once, from one assign; indexes on the assign and the fees master. The fine is not stored (BR-F2). Built Dec 2026 (migration `add_fees_assign_tables`) | assign, student and fees master with `onDelete: Restrict`; 1–n `fee_payment` |
| `fee_payment` | id, student_fee_id, student_id (the fee's student), amount, discount, tax, fine, total_paid (DECIMAL 10,2, copied when paid: total_paid = Payable + Fine, so later Fees Master changes never alter a payment), payment_method (`CASH`/`ONLINE`/`CHEQUE`), reference_no (VARCHAR 50, nullable: the Transaction ID or Cheque No; NULL for cash), payment_date (DATE), collected_by (user id), reverted_at (DATETIME, nullable), reverted_by (user id, nullable), created_at, updated_at. A fee has at most one active (not reverted) payment, checked inside the Pay transaction after `SELECT … FOR UPDATE` on the fee (BR-F4). Rows are never deleted: Revert sets reverted_at and reverted_by. Indexes on student_fee_id, (student_id, payment_date), collected_by and reverted_by. Built Dec 2026 (migration `add_fee_payment_table`) | student fee, student and the two users with `onDelete: Restrict` |

**Content (public site and calendar)**

| Entity | Key fields | Relationships |
|---|---|---|
| `event` | id, title, description, date, start_time, end_time, image_file_id | Management screen: OQ-29 |
| `news_post` | id, title, excerpt, body, image_file_id, published_on | Not built: the blog is static in `content.ts` (OQ-30) |
| `gallery_item` | id, category (Admission / Annual Program / Awards / Curriculum), image_file_id, title | Not built: the gallery is static in `content.ts` (OQ-30) |
| `site_content` | key (unique), value (JSON) | Not built: hero slides, stats, statements, feature cards, tabs and about items are static in `content.ts` (OQ-30) |

### 6.3 Key relationships at a glance
- **Accounts:**
  - `user` 1–1 `staff` (admin, teacher) or 1–1 `student`.
  - `student` n–1 `guardian`.
  - `staff` n–1 `department`, n–1 `designation`.
  - `student` n–1 `department`, n–1 `student_category`.
  - `department` n–1 `user` (manager, optional).
- **Enrollment:** `student` 1–n `student_enrollment` (one per session). It links the student to class, section, shift and roll no for that session. **Every student-facing query uses the enrollment for the current session.** `student_promotion` keeps each promotion's from and to enrollment (A-34).
- **Class and section:** `class` n–n `section` (through `class_setup`). This set of valid class-section pairs is used by subject assign, routines, exam assign, marks, homework, attendance, admission fees and enrollment.
- **Subjects and teachers:** `subject_assign` (class-section, session) 1–n items (subject + teacher). This defines a student's subjects, the subjects available in routines, exams and homework, and teachers' assignments (OQ-2).
- **Results:** `exam_assign` (exam type + class-section + subject + mark parts) → `marks_register` → entries per student → marksheet, merit list, student marksheet.
- **Fees:** `fees_group` + `fees_type` → `fees_master`; `fees_assign` (a group for a class-section in a session) → `student_fee` (one per student × fees master) → `fee_payment` (Fees Collect: one per payment; a revert marks it, never deletes it).
- **Leave:** `leave_type` (per role) → `leave_request` (students only so far). An approved request pre-selects Leave in the attendance grids; it never writes attendance itself (OQ-22, BR-T5).

---

## 7. Business rules and validations

Rules marked **(confirm OQ-n)** are the proposed default until that question is answered. Everything else follows directly from the designs or is a standard data-integrity rule. Every rule is checked **on the server**; the browser only shows errors earlier.

### 7.1 General
- **BR-G1** Names of Class, Section, Shift, Exam Type, Student Category, Question Group, Department, Designation, Fees Group and Fees Type are required, 1–100 characters, trimmed, and unique (ignoring case).
- **BR-G2** Inactive records are not offered in dropdowns. Existing records that use them still display correctly.
- **BR-G3** A record cannot be deleted while other records use it. The message names what uses it (for example "This class has 32 enrolled students").
  - Built so far (Dec 2026): a class or section in a Class Setup can't be deleted: "This class is used in Class Setup and can't be deleted." (the same for a section). A bulk delete with one such row deletes nothing: "Some selected classes are used in Class Setup. Nothing was deleted." The foreign keys (`onDelete: Restrict`) refuse it too.
  - A subject in a Subject Assign row can't be deleted: "This subject is used in Subject Assign and can't be deleted." (bulk: "Some selected subjects are used in Subject Assign. Nothing was deleted.").
  - With the Students module (Dec 2026), checked before the other uses and again when the foreign key refuses: a guardian with students ("This guardian has students and can't be deleted."), a student category students use ("This student category is used by students and can't be deleted."), and a class, section or shift with enrolled students in any session ("This class has students and can't be deleted."; bulk: "Some selected classes have students. Nothing was deleted."; the same for sections and shifts).
  - A Class Setup whose class has a Subject Assign (in any session) can't be deleted: "This class setup is used in Subject Assign and can't be deleted." (bulk: "Some selected class setups are used in Subject Assign. Nothing was deleted."). No foreign key links the two tables, so this check is the guard.
- **BR-G4** All session-scoped data is read and written for the **working session**:
  - **Admin:** the session chosen in the top bar.
  - **Teacher and student:** the current session (`is_current`).
- **BR-G5** **Uploads**:
  - **Images:** jpg, png or webp, at most 2 MB. Student and guardian images are shown at 100×100 px, staff images at 95×95.
  - **Documents:** pdf, doc, docx, jpg or png, at most 10 MB (5 MB on the public admission form).
  - The file type is checked from the file content, not only the extension.
  - **Built for images (Dec 2026):** JPEG (`FF D8 FF`), PNG (its 8-byte signature) and WEBP (`RIFF`…`WEBP`) are recognised by their first bytes in `lib/file-type.ts`, which the form and the server share; the server checks the whole file again before storing it (`lib/uploads.ts`). Messages: "Image must be a JPG, PNG or WEBP file", "Image must be 2 MB or smaller".
  - **Built for documents (Dec 2026, with A-32):** PDF (`%PDF-`), DOC (the OLE signature), DOCX (a ZIP named `.docx`), JPG and PNG, by their first bytes; "Document must be a PDF, DOC, DOCX, JPG or PNG file", "Document must be 10 MB or smaller".
  - **Per save:** at most 5 new documents and 20 MB of new files (photo, previous school document and documents) in one save: "You can add at most 5 documents in one save. Save, then add more documents by editing the student." / "Files in one save can total 20 MB at most. …". Server actions and the proxy accept bodies up to 25 MB.
- **BR-G6** Dates are shown as "05 Dec 2026" and times as "5:12 AM". The week runs **Saturday → Friday**, as designed (confirm OQ-32).
  - Time Schedule slots are shown with a leading zero, "02:00 PM", as in `Time Schedule.png`.

### 7.2 Class, section and subject setup
- **BR-A1** Each class has **one** Class Setup listing its sections (built without a session; see OQ-17). Every class/section pair used anywhere must exist in Class Setup. Once later modules use the pairs, removing a pair in use, or deleting its setup, must be refused.
  - Built (Dec 2026) for enrolled students, in any session, checked first: unticking a section with students, or deleting the setup, is refused ("Section B has students in this class and can't be removed."; "Sections A and B have students …"), and a setup whose class has students can't move to another class ("This class has students, so its setup can't move to another class.").
  - Built (Dec 2026) for Subject Assign, in any session. Editing a Class Setup can't untick a section that an assign uses ("Section A is used in Subject Assign for this class and can't be removed.") or move the setup to another class ("This class is used in Subject Assign, so its setup can't move to another class."). Deleting the setup is refused (BR-G3).
- **BR-A2** Subject Code is unique. Category is Mandatory or Optional. Type is Theory or Practical.
- **BR-A3** Subject Assign: one per class-section per session. Each subject can appear only once in an assign. The teacher must be an **active staff member with role Teacher**. At least one subject row is required.
  - Built (Dec 2026): until staff records exist (Phase 3), the teacher is a user with role teacher; there is no inactive state to check yet. The class needs an active Class Setup with the section linked and active; each subject must be active. An inactive class, section or subject that an assign already has is kept when it is edited.
- **BR-A4** Optional Subject Assign: only subjects with category **Optional** that are in the class-section's Subject Assign. A student has at most **one** optional subject per session.
- **BR-A5** Time Schedule: Start Time must be before End Time. Slots of the same type must not overlap.
  - A slot never crosses midnight: "End Time must be later than Start Time".
  - Two slots overlap when one starts before the other ends and ends after the other starts. **Back-to-back slots are allowed** (10:00–10:30 and 10:30–11:00).
  - Overlaps are checked against **every** slot of the type, **inactive ones too**; an edited slot doesn't count against itself. The message names the earliest slot hit: "This overlaps the Class slot 01:15 PM – 02:00 PM". An exact copy: "This time slot already exists". Class and Exam slots never clash.
  - Delete is a real delete while nothing uses a slot. Class Routine and Exam Routine point here with `onDelete: Restrict` (built Dec 2026): a used slot can't be deleted, and its type can't change.
- **BR-A6** Class Room: Room No is unique; Capacity is a whole number from 1 to 1000.

### 7.3 Students, guardians, staff
- **BR-P1** Admission No is unique across all students. Roll No is unique within the class-section-session.
- **BR-P2** Date of birth is in the past. Admission date is not in the future.
- **BR-P3** Every student must have a guardian (Select Guardian * in A-32).
- **BR-P4** Username is unique. Student email and staff email, if given, are unique among users. Staff phone is unique among staff.
- **BR-P5** Creating a student or staff member creates its login account in the **same transaction**. If either step fails, nothing is saved.
- **BR-P6** Setting a student or staff member to Inactive blocks login and ends their sessions. Reactivating restores login.
- **Built for students (Dec 2026, A-32):** BR-P1 (Admission No unique ignoring case; Roll No per class-section-session), BR-P2 (also: the admission date is not before the date of birth), BR-P3, BR-P4 (username and email checked against every user), BR-P5 (user, credential account, student, enrollment, documents and file rows in one transaction) and BR-P6 (Inactive deletes the user's session rows in the same transaction; sign-in then answers "Your account is inactive. Please contact the school office.").
- **BR-P7** Staff Id is unique. Basic Salary is ≥ 0. A staff member's role is **Teacher** (OQ-23, decided Dec 2026): Create Staff never makes an admin, and the server never reads the role from the request.
- **Built for staff (Dec 2026, A-47/A-48):** BR-P4 (the email is unique among all users, the phone among staff by its digits), BR-P5 (user, credential account, staff row, documents and file rows in one transaction), BR-P6 (Inactive deletes the user's session rows in the same transaction; the sign-in hook refuses an inactive staff row with the same message as students) and BR-P7 (Staff Id unique ignoring case; Basic Salary 0 or more, at most 2 decimals). An inactive teacher is no longer offered as a department manager (A-49) or in Subject Assign (A-10); one already saved there stays valid and shows "(Inactive)".
- **BR-P8** The **last active admin cannot be deactivated, deleted or changed to another role.**
- **BR-P9** Promotion:
  - The target session must differ from the source session.
  - The target class-section must exist in Class Setup.
  - A student who already has an enrollment in the target session is skipped and reported.
  - Roll numbers carry over unless they clash (confirm OQ-37).
  - Promotion never changes past-session data.
  - **Built (Dec 2026, A-34), with the brief's decisions:** the source is the working session's class-section. The target session is SAME (the working session: the enrollment's class, section and roll change now, so the rule "must differ" doesn't apply to it) or NEXT (the name + 1: a new enrollment, the old one unchanged; the session is created Active and not current when missing, and an inactive one is refused, "Session 2027 is inactive."). Both class-sections must be Active in an Active Class Setup. SAME to the same class-section is refused; NEXT to it is allowed (repeating the year). For NEXT, a student who already has a class in the next session is left out of the list with a note; one enrolled there meanwhile refuses the whole request ("The student list has changed. Search again and retry."). The roll is prefilled with the current one and must be 1–9999, unique in the request and free in the target class-section (OQ-37). Every ticked student is promoted or none. The shift is copied. Attendance, marks, homework, leave and fees are never changed, and `is_current` is never set: the current session stays the admin's (OQ-26). Each promotion saves a `student_promotion` row.

### 7.4 Routines
- **BR-R1** Class Routine: one record per class-section-shift-day. A slot (time schedule of type **Class**) can be used once per routine day.
  - *As built (Dec 2026):* one row per period. A class-section has at most one period per day and slot, **whatever the shift**; the shift is an optional label (T-04, S-03 say who sees which). The routine repeats every week of the session.
- **BR-R2** Clash checks on save and on drag-and-drop, for the same day and slot in the same session:
  - a **teacher** cannot be in two places at once;
  - a **room** cannot be booked twice;
  - a **class-section** cannot have two periods.
  - *As built:* checked in that order, with messages such as "Three (B) already has Physics on Sunday at 11:00 – 11:59.", "Samuel Turner already has a class on Sunday at 12:00 – 12:59 (Four (A)).", "Room 101 is already used on Sunday at 12:00 – 12:59 by Four (A)."; three unique indexes have the last word ("This slot was just taken. Refresh and try again.").
  - *Room:* a period always has a room. An empty Room means auto-assign: the first active room, by Room No, that is free at that day and slot; if none is, "No free room on Sunday at 12:00 – 12:59. Choose a room or free one first."
- **BR-R3** The routine subject must be in that class-section's Subject Assign. The teacher **defaults** to the assigned teacher (confirm OQ-18 whether another teacher is allowed).
  - *As built (OQ-18):* the teacher is always the Subject Assign teacher; it can't be changed on the routine. An inactive teacher is refused ("Samuel Turner is inactive. Change the teacher in Subject Assign first."); a class-section with no Subject Assign says "No subjects are assigned to Three (B). Add them in Subject Assign first."
  - Changing a subject's teacher in Subject Assign moves its periods to the new teacher in the same save, unless the new teacher already has a class at one of them (the teacher clash message, under that row's Teacher). A subject with periods can't leave Subject Assign, nor can its assign be deleted: "Chemistry is in the class routine of Three (B). Remove those periods first."
- **Guards on earlier records (BR-G3, built Dec 2026):** a time slot used by a period can't be deleted ("This time slot is used in the class routine and can't be deleted.") or change type ("…can't change type."); a room, subject, class, section or shift with periods can't be deleted ("This room is used in the class routine and can't be deleted.", same pattern); Class Setup can't untick a section the routine uses for the class, move to another class, or be deleted while its class has periods; a teacher with periods can't be deleted ("…because they are in the class routine"). Each check runs after the ones that were there before it (students, Class Setup, Subject Assign).
- **BR-R4** Exam Routine: the slot must be of type **Exam**. Room and class-section clash checks apply as in BR-R2 for that date and slot. The subject must be in Subject Assign.
  - *As built (Dec 2026):* an **exam** is every routine (one per date) of the same session, class-section and exam type. Five rules, each also a unique index (§6):
    1. one routine per class-section, exam type and date: "Three (B) already has a Final Exam routine on 22 Nov 2026. Edit that one instead." (under Date);
    2. a slot once per date: "Each time can be used once on this date";
    3. a subject once per exam: "Math is already in the Final Exam of Three (B) on 22 Nov 2026." (under Subject);
    4. a room once per date and slot, whichever class: "Room 101 is already booked on 22 Nov 2026 at 10:00 – 10:59 (Four (A), Final Exam)." (under Room);
    5. a class-section sits at most one paper per date and slot, whichever exam type: "Three (B) already has Math (Mid Term Exam) on 22 Nov 2026 at 10:00 – 10:59." (under Time).
  - The form is checked first: class, section, exam type, Exam slots exist, Subject Assign exists, then rule 1. If those pass, each row is checked: the subject is in Subject Assign and active, the slot is an active Exam slot, the room is active (a room the routine already has may be inactive), then rules 3, 5 and 4. Each field gets at most one message.
  - There is no check against the weekly class routine. The unique indexes have the last word: "This time was just taken. Refresh and try again." (rule 1's own message after a re-check).
  - **Subject Assign:** a subject with papers can't leave its class-section's Subject Assign, and that assign can't be deleted: "Math is in the Final Exam routine of Three (B). Remove it there first." This runs after the class routine's check.
  - **Guards on earlier records (BR-G3):**
    - A used Exam slot can't be deleted ("This time slot is used in the exam routine and can't be deleted.") or change type ("This time slot is used in the exam routine and can't change type.").
    - A room, subject, class or section in an exam routine can't be deleted ("This room is used in the exam routine and can't be deleted.", same pattern).
    - An exam type with routines can't be deleted: "This exam type is used by exam routines or exam assigns and can't be deleted." (one message for both since Exam Assign, BR-E2).
    - Class Setup can't untick a section the exam routine uses for the class ("Section B is used in the exam routine for this class and can't be removed."). It can't move to another class ("This class is used in the exam routine, so its setup can't move to another class."), nor be deleted while its class has exam routines ("This class setup is used in the exam routine and can't be deleted.").
    - Each guard runs after the class routine's.

### 7.5 Attendance
- **BR-T1** Daily attendance: one status per student per date. Subject attendance: one status per student per subject per date. Statuses: Present (P), Late (L), Absent (A), Half Day (F), **Holiday (H)** and Leave.
  - **Holiday** (added Dec 2026) marks a whole class-section on a date: every listed student is saved as HOLIDAY. Daily attendance only, and not while a Department filter is set.
  - **Leave** (built Dec 2026 with the Leave module) is offered only to a student on approved leave that day (BR-T5), daily and subject attendance.
- **BR-T2** The attendance date cannot be in the future (`todayAtSchool()`). Listed: the students with an Active enrollment in the class-section for the session whose student status is Active, by roll. Each record stores the session, class and section at save time, so old reports stay right after a promotion or a move.
- **BR-T3** Submitting again for the same class-section and date **updates** the existing records. It never creates duplicates. Admins and teachers have the same rights and can change any past date (OQ-21, Dec 2026: the 7-day teacher limit is dropped).
- **BR-T4** Statistics cards count the saved records of the listed students (the class-section, and the department when the optional Department filter is set) on the selected date: Total Students = the listed students; Present / Absent / Late / Half Day (and Leave on Subject Attendance) = count per status.
- **BR-T5** When a student leave request is **approved**, days in its range that have no saved attendance are pre-filled as **Leave** in the entry grid (OQ-22, answered Dec 2026).
  - **Built (Dec 2026):** a listed student is "on leave" for a date when an APPROVED request covers it (any session). Daily and Subject Attendance mark the row "On Leave" and add a fifth radio, Leave; the row starts as Leave when nothing is saved (a saved Holiday counts as nothing here; the Holiday checkbox shows it). A saved status is never replaced, and Holiday still covers every row. Approved leave never writes attendance itself.
  - **Saving:** the save actions accept Leave only for a student on approved leave that day: "Leave can be chosen only for students on approved leave." They lock the rows of the students marked Leave (`SELECT … FOR UPDATE`, in id order) before reading their leave.
  - **The attendance guard:** an admin's edit or delete of a request may not take approved leave away from a date whose daily or subject attendance records Leave (delete, a status away from Approved, another student, or dates that no longer cover it): "Attendance already records Leave for Emily Parker on 21 Dec 2026. Change that attendance first." (the first such date). It runs after the request's and the students' row locks, the same student locks as the attendance save, so neither can slip past the other.
- **BR-T6** **Attendance %** = (P + L + 0.5 × F) ÷ (the days with a record, not counting Holiday or Leave) × 100, rounded half up to 2 decimals ("95.38%"); "—" when there is no such day. Daily attendance only (OQ-39). One pure function (`attendancePercent` in `features/attendance/rules.ts`) serves the report's Short View, the student's page and Student Details. **Leave** (decided Dec 2026, OQ-22): a day of approved leave is neither attended nor missed, so it is left out like Holiday (P2 A1 LV2 → 66.67%); Student Details' Total leaves it out too.
- **BR-T7** Earlier pages keep what attendance uses (BR-G3, Dec 2026): a class or section with daily or subject attendance, or a subject with subject attendance, can't be deleted ("This class is used in attendance and can't be deleted."); Subject Assign can't drop a subject with subject attendance in the session ("English has subject attendance in One (A) and can't be removed."); a student with attendance can't be deleted ("This student has records and can't be deleted. Set the student Inactive instead."). Attendance has no delete in the UI.

### 7.6 Examinations and results
- **BR-E1** Marks Grade bands:
  - percent_from ≤ percent_upto, both whole numbers between 0 and 100, both ends included (80–100 covers 80 and 100);
  - **Active** bands must not overlap; sharing an end counts as an overlap (70–80 and 80–100). Inactive bands are ignored. Checked on the server inside the save transaction (serializable), so two admins can't save overlapping bands at once;
  - the active bands should cover 0–100 (a warning is shown if there are gaps: "Active grades don't cover: 33–34, 90.");
  - point from 0.00 to 5.00, at most two decimals; names unique ignoring case.
- **BR-E2** Exam Assign: total_mark > 0 and equal to the sum of its parts. Each part has a name and a mark > 0. Unique per session + exam type + class-section + subject.
  - **Built (Dec 2026):** session-scoped (the working session, like Subject Assign); admin only.
    - The Add page makes one assign per exam type × section × subject chosen (OQ-15), all or none: if any combination exists already, nothing is saved and the banner names every one; a save that races another is caught by `uq_exam_assign` (P2002) and named the same way.
    - Each subject's parts are copied to every exam type × section chosen with it. A part has a title (1–50 characters, once per assign ignoring case and spaces) and a mark > 0 with at most 2 decimals; 1–10 parts per subject.
    - total_mark is the sum of the parts, at most 1000, computed on the server with Prisma `Decimal` (never floats, never sent by the client): 33.5 + 66.5 = 100.00.
    - The exam types must be active, the sections linked to the class in an active Class Setup, and each subject in this session's active Subject Assign of every chosen section ("English is not in the Subject Assign of One (B).").
    - An edit replaces the parts and recomputes the total in one transaction; a delete takes the parts and the assign in one transaction.
  - **Guards on earlier records (BR-G3)**, each after the exam routine's:
    - An exam type with exam routines or exam assigns can't be deleted: "This exam type is used by exam routines or exam assigns and can't be deleted."
    - A subject, class or section with exam assigns (in any session) can't be deleted: "This subject is used in exam assigns and can't be deleted." (same pattern).
    - Class Setup can't untick a section exam assigns use for the class ("Section B is used in exam assigns for this class and can't be removed."), move to another class ("This class is used in exam assigns, so its setup can't move to another class."), nor be deleted ("This class setup is used in exam assigns and can't be deleted.").
    - Subject Assign can't drop a subject with exam assigns of its class-section, nor be deleted while it has any: "English has exam assigns in One (A). Delete them first."
    - The foreign keys (`onDelete: Restrict`) refuse these too; the checks run first and again after a refusal (P2003), so the message says why.
- **BR-E3** Marks Register:
  - Needs an Exam Assign for the chosen combination.
  - Each part mark is between 0 and that part's maximum, with up to 2 decimals.
  - **Absent** students have no part marks; they count as 0 and **fail** that subject (confirm OQ-16).
  - One register per Exam Assign.
  - **Built (Dec 2026):** a student's row is **complete** (every part has a mark), **Absent** (no part marks, obtained_total 0) or **blank** (not entered: no row is saved). A partly filled row is an error; a blank input is never saved as 0; at least one row must be entered. The server checks that the assign is in the working session, that every student is the grid's (active enrollment + active student, or already in the register) and every part the assign's, and computes obtained_total itself (Decimal). Once an assign has a register its mark distribution is locked and it can't be deleted (A-22). Two editors: a save from an outdated copy is refused ("Reload"), never silently overwritten. Rules: `features/examination/marks-register/rules.ts`.
- **BR-E4** **Subject result:** percentage = obtained ÷ total_mark × 100. The grade and point come from the active Marks Grade band containing that percentage. Bands are whole numbers but a percentage need not be (79.5): the grade is the **active band with the highest Percent From ≤ the percentage** (79.5 → A, 32.99 → F); a percentage below every active band has no grade (`gradeForPercent()` in `features/examination/marks-grades/rules.ts`). The subject is **passed** if the percentage ≥ **Average Pass Marks Percentage** (Exam Settings, default 33; `getExamPassMark()`).
  - **Built (Dec 2026, decided with the Marks Register):** the results use `buildMarksheet()` in `features/examination/results/rules.ts`, computed on every load and never stored. The grade and point are the active band where Percent From ≤ **floor(percentage)** ≤ Percent Upto (79.5 → 79 → A). With bands that leave no gaps (the seeded 7 cover 0–100) this is the same grade as above; in a gap it gives no grade ("-", point 0.00) where `gradeForPercent()` would give the band below. `gradeForPercent()` is kept but not used by results. Passed = percentage ≥ the pass mark, compared exactly (Decimal). A failed or absent subject shows grade **F**, point 0.00.
- **BR-E5** **Overall result for an exam** (confirm OQ-16):
  - total = sum of obtained marks;
  - GPA = average point of the subjects, to 2 decimals, capped at the top grade point;
  - result = **Fail** if any subject is failed or absent (GPA then shown as 0.00 / F), otherwise **Pass**;
  - how the optional subject affects GPA is OQ-16.
  - **Built (Dec 2026, OQ-16 defaults):** GPA = the average point, rounded half up to 2 decimals, capped at the highest active point; any failed or absent subject → Result **Fail** and GPA 0.00; optional subjects count like the others. The result exists only when every Exam Assign of the exam type for the class-section has the student's entry ("complete"); before that the marksheet is "not published" (S-09) or "Incomplete" (A-55), with the totals of the subjects entered so far.
- **BR-E6** Merit List ranking: GPA (high to low), then total marks (high to low). Equal values share a rank (confirm OQ-16).
- **BR-E7** Average Pass Marks Percentage is between 0 and 100, with at most two decimals (saved as text in `setting` key `exam_pass_mark`, e.g. "33" or "33.5"; 33 when the row is missing). Changing it changes results on screen from then on; nothing is stored per student.

### 7.7 Homework
- **BR-H1** Class, Section, Subject, Homework Type, Marks, Status, Date and Submission Date are required. The subject must be an active subject of the class-section's active Subject Assign in the session. A quiz has 1–50 questions, and its marks are the sum of theirs.
- **BR-H2** Submission Date is on or after Date. Marks are DECIMAL(6,2) with at most 2 decimals: a homework's and a question's are > 0 and at most 1000; an evaluated mark is 0 to its maximum (the homework's marks, or the question's mark).
- **BR-H3** A homework is for the students with an Active enrollment in its class-section and session whose student status is Active. Students see only Active homework of their own class-section in the current session; any other is not found.
- **BR-H4** Deadline: a homework takes submissions until the end of its Submission Date in school time (`todayAtSchool()`; `isOpen` = today ≤ the Submission Date). Each student submits exactly once (`uq_submission_student` is the last word). A Documents homework needs a file, a quiz an answer to every question; the answers and options must be the homework's.
- **BR-H5** Marking (`autoMark`, `evaluatedTotal`): choice answers are marked on submit. Single Choice and True / False get the full mark for the correct option; Multiple Choice only for exactly the correct set (partly right is 0). Descriptive and File Submission answers, and Documents submissions, are marked by a teacher. A quiz's evaluated marks are the sum of its answers' marks once every answer is marked, and empty before (set on submit when the quiz has only choice questions). Students see the correct options only after the Submission Date. Re-evaluating is allowed.
- **BR-H6** Locks: a question used in any homework keeps everything but its status and can't be deleted. A homework with at least one submission keeps its class, section, subject, type, marks and questions, and can't be deleted; its dates, description, document and status can still change. Earlier pages keep what homework uses (BR-G3): a class, section or subject with homework can't be deleted; Class Setup can't drop a class-section pair with homework, move to another class or be deleted while its class has homework; Subject Assign can't drop a subject with homework in the session ("English has homework in Three (A). Delete it first.").
- **BR-H7** Files: homework documents and submission and answer files are pdf, doc, docx, jpg or png, checked by their content, at most **5 MB** each and 20 MB per save (BR-G5). A homework document is served to admins, teachers and the students the Active homework is for; submission and answer files to admins, teachers and the student who submitted them.

### 7.8 Leave
- **BR-L1** End Date ≥ Start Date. Days = calendar days including both ends (the design shows "06 Dec – 08 Dec (3 Days)"). **Built (Dec 2026):** at most **60 days** ("A leave request can be at most 60 days"); Days are counted on the server, never taken from the form.
- **BR-L2** The leave type's role must match the requester (Student types for students). **Built:** a request uses an Active Student type, or keeps the inactive one it already has ("This leave type is not available. Choose another.").
- **BR-L3** A requester cannot have two Pending or Approved requests with overlapping dates (touching days overlap; a Rejected request doesn't count). **Built:** checked inside the save's transaction after `SELECT … FOR UPDATE` on the student's row (and the request's row first on edit), so two saves at once can't both pass.
- **BR-L4** Students create requests as **PENDING** only. They can edit or delete a request only while it is PENDING (checked inside the save: "This request was already reviewed, so it can't be changed."). Admin can approve, reject or set any status (as designed; OQ-22). **Built:** Approved By and its time are set to the admin whenever the status becomes Approved or Rejected (a save that keeps the decision keeps who made it) and cleared when it goes back to Pending.
- **BR-L5** The attachment is optional (BR-G5 limits). **Built:** PDF, JPG or PNG, checked by content, at most 5 MB; served only to admins and the requesting student (teachers and other students get 403); stored under a random name and removed from the disk after the request's delete or replacement commits. Each request stores its session (the admin's working session, the student's current session); the Request Log, the Leave tab and the "Leaves" count use it. A student with leave requests can't be deleted ("This student has records and can't be deleted. Set the student Inactive instead.").

### 7.9 Fees
- **BR-F1** Fees Master: unique per session + group + type; the same pair may exist in another session (nothing is copied to the next session). Due Date is required (any real date). Amount > 0, at most 99,999,999.99, at most 2 decimals ("1e3", "-5" and "12.345" are refused). **Built (Dec 2026):** amounts are read as whole cents (no float) and saved as DECIMAL; the server always saves the fine fields from the fine type, whatever was sent:
  - Fine Type **None** → percentage and fine amount are 0.
  - **Percentage** → the percentage (1–100, at most 2 decimals) and fine amount = amount × percentage ÷ 100, rounded half up to the cent with integer maths (45.00 × 2.5% = 1.125 → 1.13); a changed amount works it out again.
  - **Fixed** → percentage 0 and the fine amount (> 0, the amount's limits).
- **BR-F2** A fine applies only **after** the due date (from the next day) while the fee is not fully paid (OQ-14 answered). **Built (Dec 2026):** the fine is never stored: it is worked out whenever a fee is shown, from its fees master, when today in school time (Asia/Dhaka) is after the due date and the student fee is not PAID (a part-paid fee still gets it). Fixed → the master's fine amount; Percentage → the student fee's own amount × the master's percentage ÷ 100, rounded half up to the cent with integer maths (as BR-F1); None → 0.
  - **With payments (Dec 2026, Fees part 4):** a payment saves the fine of its Payment Date: none on or before the due date; after it, the fees master's fine at that moment (Fixed → fine_amount; Percentage → percentFine(the student fee's amount, the percentage); None → 0). An unpaid fee shows today's fine; a paid fee shows the fine saved on its payment (with the payment's amount, discount and tax), so later Fees Master changes never alter it.
- **BR-F3** Payable = Amount + Tax + Fine − Discount, and never below 0 (Tax: OQ-13). **Built (Dec 2026):** the tables show Payable ($) = Amount + Tax − Discount (never below 0) and today's fine in its own Fine ($) column; Due = Payable + Fine − Paid, never below 0. The Fees Overview: Total Fees = Σ Amount, Total Paid = Σ Paid, Total Due = Σ Due, Total Discount = Σ Discount, Total Fine = Σ Fine. Tax and Discount are 0 for now (OQ-13; discounts 10.1).
  - **Totals with payments (Dec 2026, Fees part 4),** the same on A-59, Student Details ▸ Fees (and its Due Fees card) and S-04: Total Fees = Σ amount; Total Discount = Σ discount; Total Fine = the saved fines of active payments + today's fines of unpaid fees; Total Paid = Σ total_paid of active payments; Total Due = Σ (Payable + today's fine) of unpaid fees. So **Total Fees − Total Discount + Σ Tax + Total Fine = Total Paid + Total Due** (unit- and integration-tested over paid, unpaid and reverted mixes).
- **BR-F4** Status:
  - **PAID** when payments ≥ payable;
  - **PARTIAL** when 0 < payments < payable;
  - otherwise **UNPAID** (confirm OQ-12).
  - **Built (Dec 2026):** the rule is `feeStatus()` (`features/fees/student-fees/rules.ts`); the status is stored on `student_fee`, UNPAID when assigned.
  - **Full payment only for now (Dec 2026, OQ-12):** one payment pays one fee in full, so Fees Collect sets PAID (paid_amount = the payment's total paid) and Revert sets UNPAID again (paid_amount 0); PARTIAL stays unused.
  - **Revert and payment history:** payments are never deleted. Revert marks one (reverted_at, reverted_by), and the fee can be paid again with a new payment. Fees Assign refuses to remove a fee with any payment row, active or reverted, or to delete an assign that has one (A-56/A-57).
- **BR-F5** Due Fees report lists student fees that are UNPAID or PARTIAL, for the chosen class-section (and fees type), in the working session.
  - **Built (Dec 2026, A-60):** the working session's student fees (by their fees assign) whose status isn't PAID and whose fees master's due date is **before today** in school time (a fee due today isn't listed yet; a fee whose payment was reverted is UNPAID again, so it is listed). Filters, all optional and combined: Class, Section (a class alone = all its sections; matched on the fee's fees assign, never the enrollment) and Fees Type (the types with a fees master in the working session). Amount = Payable (BR-F3); Fine = today's fine (`fineOf`, BR-F2); Grand Total Due = Σ Payable + Σ Fine, in whole cents. Sorted by class (the dropdown's order), section, student name, due date.
- **BR-F7** Fees Collection report (A-61, built Dec 2026) lists the **active** payments (`fee_payment.reverted_at` IS NULL) whose payment date is From–To, **both ends included**, from any session.
  - Filters: Class and Section, matched on the paid fee's fees assign; Date From and To, both required, default the 1st of this month to today (school time). To can't be before From or after today, and the range is at most 366 days (both ends counted).
  - Amount = the payment's amount − discount + tax; Fine and Total are the **saved** values (`fine`, `total_paid`), so a later Fees Master change never alters the report. Grand Total Collected = Σ total_paid; the "By payment method" table counts the payments and adds their total_paid per method (Cash, Online Payment, Cheque; 0 for none). All in whole cents. Sorted by payment date, newest first, then student name.
- **BR-F6** A fees group flagged **Online Admission Fees** is used only for Admission Fees (A-36). It is not assigned to enrolled students. **Enforced (Dec 2026):** Fees Assign (A-57) does not offer such a group, and the server refuses it: "This fees group is for online admission and can't be assigned to students."

### 7.10 Online admission
- **BR-O1** All required P-03 fields must be present and valid (4.2), with the same Zod schema in the form and the action. The server checks again what the form offered: the session is one that is offered (the current one or later, active), the class and section are linked in an active Class Setup and both are active, the shift is active, the date of birth is before today (school time), and the files' bytes (BR-G5).
- **BR-O2** The application number is generated by the server, unique, in the format `ADM-{year}-{4-digit sequence}` with the year in school time (Asia/Dhaka), and the sequence restarts each year. It comes from `online_admission_counter` in the save's transaction (retried once on a unique clash), so **a number is never reused**, even after a delete.
- **BR-O3** A filled honeypot gets the success answer and nothing is saved. **At most 5 saved applications per IP per hour**; the 6th gets "Too many applications from this connection. Please try again later." The IP is the first `x-forwarded-for` value, else `x-real-ip`, else "unknown", and only its **HMAC-SHA256 (keyed with `BETTER_AUTH_SECRET`)** is stored. Every accepted submission is stored. No email is sent (OQ-8). Form data and the IP are never logged.

---

## 8. Non-functional requirements

### 8.1 Security
- **Authentication:** Better Auth with database sessions. The password hash is Better Auth's default (scrypt). There is no client-side token storage.
- **Authorization:** server-side role and record-scope checks on every page, server action and route handler (2.3, 3.6).
- **Input validation:** a shared validation schema for every form, run on the server. Values like role, student ID or session ID are never taken from the client when the server already knows them.
- **Database access** only through parameterised queries or the ORM. No raw string-built SQL.
- **Cross-site attacks:** Next.js server actions with same-origin checks; SameSite=Lax cookies; React output escaping. User HTML is never rendered without sanitising.
- **Rate limits:** login, forgot password and the public admission form (3.2, 4.2).
- **File uploads:**
  - type and size checks;
  - random storage names;
  - files served only through an authorised route (public files: only website content and admission images the admin chooses to show);
  - no execution of uploaded files.
- **Secrets** live in environment variables only and are never committed. Separate settings for development and production.
- **Security headers:** HSTS in production, `X-Content-Type-Options: nosniff`, a frame-ancestors restriction, and a basic Content-Security-Policy.
- **Personal data:** student and guardian details are personal data. They are visible only to the roles in 2.2. Exports are admin and teacher only.
- **Audit:** `created_by` / `updated_by` on school activity records. Logins, failed logins, password resets, role changes and leave decisions are logged on the server.

### 8.2 Performance
- Target scale: up to 5,000 students, 300 staff, 10 sessions of history.
- List pages: server-side pagination (default 10 rows). Response time ≤ 500 ms at the 95th percentile for list queries at target scale.
- Dashboard: first content within 2 s on a normal broadband connection. Chart queries are aggregated in SQL, not in JavaScript.
- Indexes on every foreign key and on common filters: (session, class, section), (student, date), admission_no, username, email, application_no.
- Marks and attendance grids save a whole class in **one request and one transaction**.

### 8.3 Responsive design and accessibility
- The designs are desktop. The layout MUST also work from **360 px wide phones** up to large desktops.
- **Below 1024 px** the sidebar collapses to an overlay opened by the hamburger. Wide tables scroll sideways inside their card. Form columns stack to one column.
- **Student pages are mobile-first**, because students use phones.
- **Printable pages** (routines, marksheet, reports):
  - The print layout hides the sidebar, top bar and buttons and fits A4 portrait. Wide routines may use A4 landscape.
  - "Pdf Download" produces the same layout.
- **Accessibility:** every input has a label; keyboard navigation works for menus, dropdowns, dialogs and the timetable (with a non-drag alternative for moving a card); visible focus; colour contrast meets WCAG 2.1 AA; status is shown by text, not colour alone.
- The look follows the HTML designs (`docs/design/screens/`): the orange primary colour of the design system, rounded cards and primary Submit buttons. Screens built from a screenshot alone keep its layout, labels and order, and draw its purple in the primary colour.

### 8.4 Error handling and feedback
- **Field errors** appear under the field. A form-level summary appears at the top for errors from the server.
- **Toasts** show the outcome of every create, update and delete.
- **Empty states** use the designed "No Data Available" block. Report pages show "Select filters and press Search" before the first search.
- **Loading:** skeletons for tables and cards; spinners on buttons.
- **401 / 403 / 404 / 500** go to the pages in 4.6. Error messages never show stack traces or SQL.
- **Destructive actions** need confirmation. Unsaved changes in large forms (Student Create, Create Staff, the marks and attendance grids) trigger a "Leave without saving?" prompt.
- **Conflicts:** when two people edit the same record, the last save wins. Grids (attendance, marks) re-read data before saving and warn if someone else changed it in the meantime.

### 8.5 Reliability and operations
- Environments: local development, staging, production.
- Database schema changes go through migrations that are kept in the repository. Seed scripts provide the first admin, the default Marks Grade scale, exam types, settings and demo content for the public site.
- Daily database backups, kept for 14 days (hosting decision).
- Server logs include a request ID. Unexpected errors are logged with their context.
- Time zone: one school time zone setting (confirm OQ-32). "Today" in attendance and events uses this time zone.

### 8.6 Quality
- TypeScript strict mode. Lint and format checks run in CI.
- **Tests:**
  - unit tests for the business rules in Section 7 (results calculation, fees, leave days, clash checks);
  - integration tests for authorization (each role against each area);
  - end-to-end tests for login, taking attendance, entering marks, a student viewing their marksheet, and the leave request → approval flow.

---

## 9. Development phases (build order)

Each phase builds on the previous one and ends with working, tested screens. "Blocked by" lists the open questions that must be answered before the affected part of that phase starts; the rest of the phase can go ahead.

| Phase | Scope | Screens | Done when | Blocked by |
|---|---|---|---|---|
| **0. Foundation** | Next.js App Router + TypeScript project; MySQL; ORM and migrations; lint, format, test setup; environment config; design tokens; dashboard shell (4.1) and public layout; shared components (table with server pagination, form fields, cascading Class → Section select, date/time/month pickers, file drop zone, dialogs, toasts, empty state, print layout) | Shells only | App runs locally and on staging; shells render with the right sidebars | OQ-36 (ORM, file storage) |
| **1. Authentication and access** | Better Auth (role, username, sessions in MySQL); first admin seed; staff and student login; logout; route protection; 403/404/error pages; profile and change password; forgot/reset password | P-04, P-05, X-01–X-05, A-51, A-52, T-16, S-11 | Each role logs in and lands on its (empty) dashboard; automated tests prove every role is blocked from other areas | OQ-1, OQ-24, OQ-25 |
| **2. Core data and school setup** | Academic session + settings (session selector; sessions seeded until OQ-26); simple two-panel setup screens | A-02–A-08, A-12, A-13, A-18, A-33, A-40, A-43, A-44, A-49, A-50 | Admin can fully set up classes, sections, shifts, class setup, subjects, slots, rooms, exam types, categories, leave types, fee groups/types, departments, designations | OQ-17, OQ-22 (Role field), OQ-26, OQ-27 |
| **3. People and accounts** | Staff (teacher accounts, OQ-23); Guardian records; Students + student accounts + enrollment; teacher student list; Subject Assign; Optional Subject Assign; student Subject page; Export | A-47, A-48, A-53, A-54, T-17, A-31, A-32, A-55, T-02, T-18 (built), A-09, A-10, A-11, S-02 | Admin creates a teacher and a student; both can log in; the student sees their subjects and teachers | OQ-7, OQ-23, OQ-28 |
| **4. Routines** | Class routine add + weekly timetable with drag-and-drop and clash checks; exam routine list/add; printable student routines with Print / PDF | A-14, A-15, T-04, T-05, A-16, A-17, T-06, T-07, S-03, S-05 | A full week's routine and an exam routine can be built; the student prints both | OQ-3, OQ-18, OQ-19 |
| **5. Attendance** | Daily and subject attendance entry with statistics; reports (Short/Details view); student attendance page | A-37, A-38, A-39, T-03, T-15, S-10, the A-55/T-18 Attendance tab (built Dec 2026) | A teacher takes attendance for a class; admin and student see it in reports | OQ-2, OQ-20, OQ-21, OQ-39 (answered for attendance) |
| **6. Examinations and results** | Marks Grade; Exam Assign with mark distribution; Exam Settings; Marks Register (admin + teacher); Marksheet (teacher + student); Merit List | A-19–A-25, T-08, T-09, T-12, T-13, S-09 | Marks entered for a class produce correct marksheets and a merit list (unit-tested against Section 7.6) | OQ-15, OQ-16, OQ-20 |
| **7. Homework and question bank** | Homework (admin, teacher, student submit, teacher marks); Question Group, Question List, Question Create | A-26, A-27, T-10, T-11, S-06, A-28, A-29, A-30, Submissions (built Dec 2026) | Teacher posts homework with a document; the student sees and downloads it, submits once, and sees the marks | OQ-10, OQ-11 (answered) |
| **8. Leave** | Student leave requests; admin request log with approve/reject; admin add; link to attendance | S-07, S-08, A-40, A-41, A-42, the A-55/T-18 Leave tab (built Dec 2026; student leave only) | Student applies → admin approves → student sees APPROVED; attendance pre-fills Leave | OQ-6 (teacher leave), OQ-22 (answered Dec 2026) |
| **9. Fees** | Fees Master; fee assignment and collection (minimal, once OQ-12 is answered); student Fees page; Due Fees report; Admission Fees | A-43–A-46, A-56–A-59 (Fees Collect), S-04, the A-55/T-18 Fees tab, the admin reports A-60 Due Fees and A-61 Fees Collection (built Dec 2026); T-14, A-36 | Fees assigned to a class show correctly as payable / due; Due Fees lists unpaid students | OQ-9, OQ-12, OQ-13, OQ-14 |
| **10. Public website and online admission** | Public layout; Home; About; Online Admission form; admin application list, View and Change status; static site content in `content.ts` (texts, stats, events, blog, gallery, teachers) | P-01, P-02, P-03, A-35 | A visitor submits an application and it appears in the admin list | OQ-8 (partly answered), OQ-30 (answered), OQ-33 (partly answered) |
| **11. Dashboards and calendar** | All dashboard widgets and charts; Academic Calendar (events + exam dates); Upcoming Events | A-01, T-01, S-01 | Every widget shows correct numbers for the working session | OQ-4, OQ-29, OQ-35, OQ-40 |
| **12. Promotion, polish and launch** | Promote Students; dark mode; full responsive and accessibility pass; performance indexes and load test; security review; backups; handover docs | A-34 (+ all) | Launch checklist in Section 8 passes on staging | OQ-32, OQ-37 |

---

## 10. Out of scope and open questions

### 10.1 Out of scope for this release
These items appear in the template menus or icons but have **no design**. They are not built. Their menu items are hidden. Each can be added later as a separate scope decision (OQ-34).

| Item | Where it appears | Note |
|---|---|---|
| Guardian login and guardian dashboard | "Student · Guardian" link on login | The guardian stays as a data record (OQ-7) |
| Live Class | All three sidebars | |
| Library, Id Cards, Certificates | Admin "Campus"; student Library | |
| Communication, Chat, Forums, Memories, Notice Board | Admin, teacher and student sidebars | |
| Notifications bell and messages icon | Every top bar | OQ-31 |
| Accounts (income and expense) | Admin Finance; teacher Report ▸ Accounts | The Income and Expense widget shows the empty state (OQ-40) |
| Fees Discount Setup, Special Discount, Discount Report | Admin Fees menu | `discount_amount` exists on `student_fee` for later use |
| Online payment gateway | Student Fees "Action" (OQ-13) | |
| Staff Roles and permission editor | Admin Staff Manage ▸ Roles | Roles are fixed: Admin, Teacher, Student |
| Inactive Students page, Online Admission ▸ Setting | Admin Student Info, Online Admission | OQ-28, OQ-8 |
| Reports without a design: Progress Card, Accounts, Class Routine, Exam Routine, Homework, Exam | Teacher Report ▸ (and Admin Report ▸) | OQ-20. Fees Collection is designed and built for admins (A-61, Dec 2026), and so is the admin's Due Fees (A-60) |
| Website Setup, Gallery management, Subscribers, Contact Message | Admin and teacher Website menus | Public content is static in `content.ts` (OQ-30) |
| Public News, Events, Notices, Contact Us pages; footer policy pages; newsletter subscribe; theme toggle; language choice | Public nav, top bar and footer | Shown as unavailable (OQ-30) |
| Language, App Settings, Settings screens; multi-language content | Admin System menu; language selector | English only (OQ-32) |
| Bulk Update, bulk Import, bulk checkbox actions | Student List, Class Routine, Student Create, Create Staff | OQ-28 |
| Demo login buttons, "Components" menu | Login page, admin sidebar | Template leftovers |
| Mobile apps, SMS/email notifications (except password reset), multi-school | — | |

### 10.2 Open questions
Each question lists what it affects and, where there is one, the default used until it is answered.

**Roles, logins and access**
- **OQ-1 Login pages.** The design has **one shared "Admin or Teacher Login"** plus a student login link. You originally said each role has its own login. Keep one staff login + one student login, or build three separate pages?
  - *Affects:* P-04, P-05, 3.2.
  - **Answered (Phase 1):** one staff login at `/admin/login` (admins and teachers) and one student login at `/login`. Each accepts only its own roles, checked on the server.
- **OQ-2 Teacher data scope.** Should teachers see and work only with the class-sections and subjects assigned to them in Subject Assign?
  - *Affects:* T-02–T-17, 2.2.
  - *Default:* as designed, all classes.
  - *So far:* T-17 shows teachers every guardian, and T-02 / T-18 every student of the current session. The scope sits in one helper per table, `teacherGuardianScope()` and `teacherStudentScope()` in `permissions.ts`, with `canViewFile` for their photos. Teachers manage and mark every homework (`teacherHomeworkScope()`), and see every homework file.
- **OQ-3 Teacher routine rights.** The design lets teachers add, bulk update, drag-and-drop and delete class routines, and add exam routines. Keep that, or make routines read-only for teachers?
  - *Affects:* T-04–T-07.
  - **Answered for the class routine (Dec 2026):** teachers have the same rights as admins (add, edit, delete, drag), on every class for now (OQ-2). The scope sits in `teacherRoutineScope()` in `permissions.ts`.
  - **Answered for the exam routine (Dec 2026):** the same. Teachers add, edit, view, download and delete exam routines on every class (`teacherExamRoutineScope()`).
- **OQ-4 Teacher dashboard.** Teachers see school-wide totals and Fee Collection. Keep, or limit to their own classes and hide fees?
  - *Affects:* T-01.
- **OQ-5 Teacher Website menus.** The teacher sidebar has Website Setup and Gallery. Should teachers manage website content?
  - *Default:* hidden (out of scope).
- **OQ-6 Teacher leave.** Teachers have leave types but no Leave menu. Should teachers apply for leave from their dashboard (like S-07/S-08)?
  - *Default:* admin enters teacher leave in A-42.
  - **Dec 2026:** the Leave module was built for student leave only (OQ-22): A-42's Role is fixed to Student and teachers are blocked from every leave page and action. Teacher leave (and `leave_request`'s requester role and staff columns) waits for this answer.
- **OQ-7 Guardian.** Confirm there is no guardian login in this release. Student Create requires selecting an existing guardian, but the Guardian screen is not designed.
  - Which fields does a guardian have (the admission form suggests guardian + father + mother details)?
  - Can one guardian have several students?
  - **Answered (Dec 2026, with A-53/A-54):** no guardian login and no user row: the design's Account Information card is left out. The fields are those of `Guardian Create.png`: the guardian's name, mobile, profession, email, address, relation, position, place of work and photo; the father's name, mobile, profession, nationality, ID and photo; the mother's name, mobile, profession, ID and photo (6.2 `guardian`). One guardian can have many students (`student.guardian_id`); each mobile number belongs to one guardian.
- **OQ-23 Staff accounts.**
  - Create Staff has no username or password section; how should a staff password be set? (*Default:* add Default/Custom Password, as in Student Create.)
  - What do the shield and gear icons on the Staff list do?
  - Which roles can Create Staff choose: only Admin and Teacher, or also non-teaching roles without a login (the dashboard counts "Other Staff")?
  - **Answered (Dec 2026, with A-47/A-48):** every staff member is a **Teacher**: Roles offers Teacher only and the server always saves role "teacher"; admins come only from the seed. Each staff member has **one login**: their `user` row (role teacher) with a credential `account`; the `staff` table holds one row per teacher user. They sign in at `/admin/login` and land on `/teacher/dashboard`. The password is set as in Student Create: Default Password (123456, changed at first login) or Custom Password (3.5). The email lives only on `user.email`; the staff record is the source of the name, phone and date of birth, written to the user on every save, so T-16 shows them read-only. Teachers made by the seed have no staff row but are listed; Edit Staff fills in their details and creates the row.
  - *Still open:* the shield and gear icons on the Staff list (shown disabled, "Not available"); non-teaching staff without a login.
- **OQ-24 Student login.**
  - Is the login identifier the username only, or also email / admission no?
  - Can students reset their own password, or only through the admin?
  - Keep the default password "123456" (then force a change at first login), or generate one?
  - **Answered (Phase 1):** students sign in with **email**. They may also **register themselves** at `/register` (P-06), always as role student, choosing their own password (3.5 policy). There is no self-service reset: the student login page says "Ask your class teacher or the school office to reset it".
  - **Answered (Dec 2026, with A-32):** students sign in with their **email or username**. An admin-created student gets a username (the Admission No when left empty) and either the designed default password "123456", which must be changed at first login, or a custom password under the 3.5 policy.
  - *Still open:* the admin's password reset from Student Edit (3.5) is not built yet.
- **OQ-25 Email.** Which email provider (SMTP) should password-reset emails use?
- **OQ-38 Super Admin.** Is "Super Admin" just the Admin role, or is a separate higher level needed (for example to manage other admins)?
  - *Default:* the same as Admin.

**Admission**
- **OQ-8 Online admission workflow.** None of the following is in the designs:
  - an application status (Pending / Approved / Rejected);
  - approve / reject buttons;
  - "convert to student";
  - a public "track my application" page (mentioned in a news post);
  - email to the applicant;
  - admission fee payment.

  Which of these are needed?
  - *Partly answered:* an application is **Pending, Approved or Rejected**, and the admin changes it with **Change status** (A-35), which records who and when. **Approving doesn't create a student.** Still open: convert to student, email to the applicant, a tracking page, and the admission fee (A-36).
- **OQ-9 Admission Fees.** The form has no Amount field, but the table shows Amount. Is the amount taken from Fees Master for that group, or entered here? The page and card titles in the design are also mismatched.
  - *Note (Dec 2026):* the Fees Master design lists the admission groups too, so Fees Master (A-46) accepts any active group, the Online Admission Fees ones included; whether Admission Fees takes its amount from such a fees master is still open.

**Academics and routines**
- **OQ-17 Class Setup.** The add form hides a field behind the open dropdown (assumed Sections, multi-select). Is Class Setup fixed for all years, or per session?
  - **First half answered (Dec 2026):** the hidden field is **Section**, one checkbox per section (`Class Setup Add 2.png`).
  - Built **without a session**: one setup per class for all years. Per session would be a later, additive change.
- **OQ-18 Routine rows.**
  - The per-row inputs of Class and Exam Routine add forms are not visible. Confirm: Subject, Teacher, Time slot, Room (exam: Subject, Time slot, Room).
  - Must the routine teacher be the teacher from Subject Assign?
  - **Answered for the class routine (Dec 2026):** rows are Subject, Teacher, Time, Room. The teacher is always the Subject Assign teacher of the subject and can't be edited (BR-R3).
  - **Answered for the exam routine (Dec 2026):** rows are Subject, Time, Room, with no teacher (BR-R4).
- **OQ-19 Admin routine views.** Admin has only the add forms. Should admin use the same weekly timetable (T-04) and exam routine list (T-06)?
  - *Default:* yes.
  - **Answered (Dec 2026):** yes. A-14 is built as T-04, and A-16 as T-06 (with View, PDF, Edit and Delete): one page for both roles each.
- **OQ-26 Sessions.** There is no screen to create or close an academic session.
  - Where should that live?
  - What fields does a session have (start and end dates)?
  - Who sets the "current" session?
  - *Built so far (Dec 2026):* the `academic_session` table (name, is_current, status). The seed adds "2026" as current only when no session is current (the demo seed also adds "2025"). The admin top-bar dropdown switches the working session; the choice is kept per browser in an httpOnly cookie, checked on the server. Teachers see the current session read-only. There is still no screen to add, close or make current a session; the "Manage academic sessions" link is left out until there is. Since A-34 (Dec 2026), a promotion into the next session adds that session's row when it has none (Active, never current), so the switcher lists it with the "Upcoming" tag; making it current is still open.
- **OQ-27 Departments for students.** History / Science / Business are used for both staff departments and student "departments". Should students have a separate "Group / Stream" list?
  - *Built so far (Dec 2026):* students use the same A-49 department list for now (`student.department_id`, required on Student Create / Edit). A separate Group / Stream list is still open; it would be a new table and a new student column, added alongside.
- **OQ-37 Promotion.** How are roll numbers set in the new class? Are failed students excluded, or held back, automatically?
  - **Answered (Dec 2026, A-34):** each roll is prefilled with the student's current roll and can be changed; it must be unique among the ticked students and free in the target class-section, or nothing is saved. Failed students are not excluded or held back automatically: the list shows the Final Exam's result (Pass / Fail / Pending) for information, and the admin decides whom to tick (a student held back is promoted with NEXT into the same class-section, or left out).

**Examinations**
- **OQ-15 Exam Assign.** The section control and the mark distribution inputs are not visible.
  - Can one assign cover several sections at once?
  - What are the distribution part names (Written, MCQ, Practical, …)? Are they free text or a fixed list?
  - **Answered (Dec 2026):** one save covers several exam types and sections (section checkboxes): one assign per exam type × section × subject. Each subject gets **one** mark distribution (rows of Title + Marks), copied to every exam type × section chosen with it. Titles are free text (the first row defaults to "Written"), at most 50 characters, once per subject ignoring case and spaces; marks > 0 with at most 2 decimals; the total (their sum, computed on the server) is at most 1000. Session-scoped like Subject Assign; admin only (teachers read assigns later, in Marks Register). BR-E2.
- **OQ-16 Result rules.** Confirm:
  - GPA = average subject point;
  - any failed or absent subject → overall Fail / F;
  - how the optional subject counts (for example only points above 2.00 are added);
  - merit list order and tie-break;
  - whether results must be "published" before students can see their marksheet.
  - **Defaults built (Dec 2026, with the Marks Register):** GPA = average subject point, rounded half up, capped at the top point; any failed or absent subject → Fail, GPA 0.00, the subject's grade F; optional subjects count the same as the others; there is **no publish step**: a student sees the marksheet once every subject of that exam has their marks (or Absent), "Result not published yet" before; once an Exam Assign has marks its distribution is locked and it can't be deleted. Merit list order and tie-break stay open (T-13).
- **OQ-20 Report outputs.** No result layout is designed for Marksheet, Merit List, Due Fees or the Attendance reports (Short View / Details View). The admin "Report" menu is also not designed.
  - Approve the expected content in 4.4.
  - Should admin use the same report screens?
  - **Answered for attendance (Dec 2026, `Daily Attendance Report 2.png`, `Student Dashboard/Attendance 2.png`):** Details View = one row per student for a date (status, date, note) under summary boxes; Short View = a month grid of students × days with a letter per day and a % column. Admin and teacher use the same report page (A-39 = T-15); the student's page (S-10) shows their own row or days. All print and download as PDF. Marksheet, Merit List and Due Fees stay open.
  - **Answered for the admin's Due Fees and Fees Collection (Dec 2026, `Due Fees 2.png`, `Fees Collection 2.png`):** the admin's **Report** menu is Reports ▸ Report ▸ Due Fees, Fees Collection (the design's other items stay out). Each is a Filtering card, then a printable sheet (school header, title, meta line, table, summary) with Print Now and Pdf Download, admin only, no pagination (A-60, A-61; BR-F5, BR-F7). The teacher's Due Fees (T-14), Marksheet and Merit List stay open.

**Attendance**
- **OQ-21 Attendance entry.** The student grid after Search is not designed.
  - Confirm: radio buttons per student, a "mark all present" button, an optional note.
  - How many past days can a teacher edit?
  - Is Department a required or an optional filter?
  - Should teachers also have Subject Attendance and the Daily Attendance Report?
  - **Answered (Dec 2026):** a radio choice per student (Present, Late, Absent, Half Day) and an optional note (at most 255 characters); rows start as Present, so there is no separate "mark all present" button (a Holiday checkbox marks the whole class-section, BR-T1). Department is an optional filter. Teachers have exactly the admin's rights, including any past date, and also Subject Attendance and the Daily Attendance Report. No future dates.
- **OQ-39 Subject vs daily attendance.** Are both needed? Should subject attendance roll up into daily attendance?
  - **Answered (Dec 2026):** both are kept, and they are separate. Subject attendance never changes daily attendance; the reports, the student's page, Student Details and the percentage (BR-T6) use daily attendance only.

**Homework and question bank**
- **OQ-10 Homework.**
  - What are the Homework Type options?
  - The student page has Status and Action columns: do students submit homework online (file upload / text)? Do teachers grade submissions?
  - **Answered (Dec 2026):** Homework Type is **Documents** (the student uploads one file) or **Quiz** (questions from the question bank). Students submit online, exactly once, until the end of the Submission Date in school time. Teachers mark the submissions on the Submissions page (BR-H4, BR-H5), with the admins' rights on every homework page and every class (OQ-2: `teacherHomeworkScope()`).
- **OQ-11 Question bank.**
  - How are questions used: online tests for students, printed tests, or attached to homework?
  - What answer formats do Multiple Choice, True/False and Descriptive use?
  - Do teachers manage questions?
  - **Answered (Dec 2026):** questions are used only in Quiz homework. Answer formats: Single Choice (2–6 options, one correct), Multiple Choice (2–6, at least one correct), True / False, Descriptive (text, marked by hand) and a fifth type, File Submission (a file, marked by hand). Teachers manage Question Group and Question List exactly like admins.

**Leave**
- **OQ-22 Leave rules.**
  - Add the Role field to the Leave Type form (the table shows it)?
  - Should admin set the status directly when adding a request (as designed)?
  - Should an approved student leave automatically mark attendance as "Leave"?
  - **Answered (Dec 2026):** no Role field: every leave type is saved with role Student (the column stays for teacher leave). The admin sets the status directly in Add and Edit, as designed. Approved leave **pre-selects** Leave in the attendance grids and never writes attendance itself (BR-T5); Leave can be saved only for a student on approved leave, and the attendance guard keeps approved leave under saved Leave attendance. Leave days are left out of the attendance percentage, like Holiday (BR-T6). Student leave only; teachers have no leave pages.

**Fees**
- **OQ-12 Fee assignment and collection.** Fees Assign and Fees Collect are in the admin menu but not designed, and the student Fees page, the Due Fees report and the dashboard fee charts all depend on them.
  - How are fees assigned (per class, per student)?
  - How are payments recorded (cash at office, partial payments, receipts)?
  - *Answered for assignment (Dec 2026):* an admin assigns a fees group's fees masters to a class-section in a session (optional Gender and Student Category filters), ticking the fees and the students (A-56/A-57); each student gets one `student_fee` per fees master, UNPAID.
  - *Answered for collection (Dec 2026, Fees part 4):* an admin records payments at the office (A-58/A-59): **full payments only** (one payment pays one fee in full; PARTIAL unused), by Cash, Online Payment (with its Transaction ID) or Cheque (with its Cheque No), with the fine of the payment date saved on the payment (BR-F2). **Revert** marks a payment and never deletes it. Receipts are not built yet (a later part), and partial payments stay open.
- **OQ-13 Payment and tax.**
  - Does the student Fees "Action" column mean pay online? If so, which payment gateway?
  - Where does "Tax" come from?
  - *For now (Dec 2026):* tax is 0: `student_fee.tax_amount` exists with default 0 and nothing sets it, and each payment copies it (`fee_payment.tax` = 0). There is no online payment by students: S-04 is view only, without the Action column. "Online Payment" in Fees Collect (A-59) is a method the admin records with its Transaction ID, not a payment gateway.
- **OQ-14 Fines.** What Fine Types exist besides None (Percentage, Fixed?), and when does a fine start (the day after the due date)?
  - *Answered (Dec 2026):* the Fine Types are **None, Percentage and Fixed** (BR-F1), and a fine starts the day after the due date while the fee is unpaid (BR-F2).

**Content, events and notifications**
- **OQ-29 Events.** Events appear on the admin, teacher and student dashboards and on the public site, but there is no screen to create them. Where should events be managed?
  - *Default:* seeded only.
- **OQ-30 Public website content.** Website Setup, Gallery, News, Notices, Contact Us, the policy pages, the newsletter and "Our Featured Teachers" are not designed.
  - Is seeded content acceptable for this release?
  - Are the home page stats static numbers or live counts?
  - *Answered:* the content is **static, in one file, `src/features/website/content.ts`** (texts, slides, stats, events, blog posts, gallery items, teachers, contact details, social links). Stats are fixed numbers. Pages without a design are shown as unavailable links; Featured Teachers shows 8 neutral placeholders.
- **OQ-31 Notifications and messages.** The bell, the messages icon and the unlabeled student icon have no screens. Are notifications needed, and for which events (leave decided, new homework, new notice)?
- **OQ-40 Dashboard widgets without data.** Income and Expense needs an Accounts module (out of scope). Confirm the "Fees By Type / Category Wise Collection" definition.
- **OQ-35 Student dashboard counts.** Confirm: Week Class = periods per week, Subject = number of subjects, Teacher = number of distinct teachers, Event = number of upcoming events.

**Localization, brand and technical**
- **OQ-32 Localization.**
  - Currency is **$**, while phone numbers are +880 / +62, the address is in Dhaka, and the week starts Saturday. Which country, currency, time zone and date format?
  - Are "Arabic Name" and "CPR Number" needed?
  - Are multi-language and dark mode required?
- **OQ-33 Brand.** The designs use "NESTSCHOOL", "Radar School", "School Management System" and an onesttech email. What is the school name, logo, address and contact details for the site and printouts?
  - *So far:* printouts (S-03) take the name, logo and address from `SCHOOL_INFO` in `src/lib/school.ts`: "Sunrise School", the Sunrise wordmark (which already spells the name, so the name shows twice) and no address. One place to change once this is answered.
  - *Partly answered:* the public website takes the name and logo from `SCHOOL_INFO` too. Its contact details (address, phone, email, office hours) are **placeholders** copied from the footer of `docs/design/screens/home.html`, in `CONTACT` in `content.ts`, to be replaced.
- **OQ-34 Scope of undesigned menus.** Which items in 10.1, if any, should be added to this release? Each one needs a design or written requirements first.
- **OQ-36 Technical choices.**
  - **ORM:** Prisma or Drizzle (both work with Better Auth and MySQL).
  - **File storage:** local disk or S3-compatible.
  - **Hosting target.**
- **OQ-28 List and form details.**
  - **Bulk and import:** what do Bulk Update (student list, class routine), + Import (student, staff) and the row checkboxes do?
  - **Exports:** what format, CSV, Excel or PDF?
  - **Optional Subject Assign:** how does it save?
  - **Inactive Students:** what does this page show?
  - **Student details:** is there a student profile/detail page?
  - **Edit pages:** confirm they reuse the add forms.
  - **Partly answered (Dec 2026), for A-02 Class, A-03 Section, A-04 Shift and A-33 Student Category:** edit loads the row into the left form (Edit X, Cancel / Update), and the row checkboxes of Class and Section delete the ticked rows ("Delete Selected (n)"). See A-02. The other bulk actions, imports, exports and edit pages stay open.

### 10.3 Known design errors to correct during the build (not questions)
- **Typos:** "Sponken" → "Spoken", "Residance" → "Residence", "Eregular" → "Irregular". The student page title "homework" → "Homework".
- **Create Staff (A-48):** the label "Genders" → "Gender" (one value is chosen). "Roles", "Designations" and "Departments" stay as designed.
- **Student Details (A-55):** the Fees table's serial header "Si" → "SL"; the Attendance card's 12 decimals ("87.692307692308%") → 2; dates such as "2026-10-03" and "2018-04-04" → "03 Oct 2026" (BR-G6); the Guardian tab's Mother "Email" shows the mother's name, and the guardian record keeps no father or mother email, so both rows are left out.
- **Class Routine modal (T-04):** the Period Edit design shows Teacher and Room No twice; each is shown once.
- **Fees Master:** the Fees Type placeholder says "Select Section".
- **Admission Fees:** the card says "Add Online Admission" and the table says "Fees Master".
- **Public admission form:**
  - the Mother Phone placeholder says "Enter Guardian Phone";
  - a second "Guardian Image" sits where "Mother Image" belongs;
  - the First / Last Name inputs look collapsed.
- **About page:** the Mission block shows the vision text.
- **Student dashboard sample data:** the Event card says 6 while the list shows 5, and the Subject and Teacher counts show 0 for an enrolled student. The live data will fix both.

