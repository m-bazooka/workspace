# WorkSpace — Project Requirements

Status: Draft v1 (kickoff). Owner: Alex (engineer responsible). Last updated: 2026-12-02.

## 1. Product summary

WorkSpace is a multi-tenant project management SaaS. Organizations sign up, invite their team, organize work into projects, and track tasks with assignees, priorities, statuses, and deadlines. A dashboard gives each person a view of their own work and of the organization's progress.

It is a simplified combination of Jira (structured tasks), Linear (speed and clean UI), and Asana (projects and collaboration).

## 2. Target users

| User | Need |
|------|------|
| Small and mid-sized teams (5–200 people) | One place to plan and track project work |
| Team leads and project managers | See progress, overdue work, and who is doing what |
| Individual contributors | Know what to work on today and update it quickly |
| Organization administrators | Control who has access to what |

## 3. Business objectives

1. A team can go from sign-up to tracking real work in under 10 minutes.
2. Data from one organization is never visible to another organization.
3. Users always know what is assigned to them and what is overdue.
4. The system is reliable, secure, and cheap enough to run for small teams.

Educational objective: every layer (SQL, API, UI, tests, CI/CD, AWS) is built and understood by the engineer, not only generated.

## 4. Tenancy model

```
User ──(member of, with role)──> Organization ──> Projects ──> Tasks ──> Subtasks / Comments
```

- The **organization** is the tenant boundary. All business data belongs to exactly one organization.
- One user can belong to several organizations and switches between them.
- **Workspaces** (a grouping between Organization and Project) are deferred to post-MVP. See ADR-0004.

## 5. Roles and permissions

Two levels of roles:

- **Organization role** (`owner`, `admin`, `member`). Stored on the organization membership.
- **Project role** (`manager`, `member`). Stored on the project membership.

Organization owners and admins can see and manage every project in their organization without being project members. Organization members only see projects they belong to.

| Action | Org owner | Org admin | Project manager | Project member | Not a project member |
|--------|:-:|:-:|:-:|:-:|:-:|
| Rename / delete organization | ✅ | ❌ | ❌ | ❌ | ❌ |
| Transfer or grant ownership | ✅ | ❌ | ❌ | ❌ | ❌ |
| Invite / remove org members, change org roles (except owner) | ✅ | ✅ | ❌ | ❌ | ❌ |
| Create a project | ✅ | ✅ | ✅ (any org member can create; creator becomes manager) | — | — |
| Edit project, manage project members, archive | ✅ | ✅ | ✅ | ❌ | ❌ |
| Delete project (permanent) | ✅ | ✅ | ❌ | ❌ | ❌ |
| View project and its tasks | ✅ | ✅ | ✅ | ✅ | ❌ |
| Create / edit / assign tasks | ✅ | ✅ | ✅ | ✅ | ❌ |
| Delete a task | ✅ | ✅ | ✅ | Only tasks they created | ❌ |
| Comment on tasks | ✅ | ✅ | ✅ | ✅ | ❌ |
| Edit / delete a comment | Author only (admins/owners may delete) | | | | |

Rules that are not obvious from the table:

- An organization always has at least one owner. The last owner cannot leave or be demoted.
- A task can only be assigned to a member of the task's project (or an org owner/admin).
- "Can any org member create a project?" is a product decision. Default: yes. It can become an org setting later.

## 6. MVP scope

The MVP is the smallest product a real team could use daily.

| Area | MVP requirement |
|------|-----------------|
| Accounts | Register, log in, log out, view and edit own profile (name), change password |
| Password recovery | Request reset link by email, set new password with one-time expiring token |
| Organizations | Create organization, list my organizations, switch active organization, rename |
| Members | Invite by email (invite link), accept invitation, list members, change role, remove member |
| Projects | Create, edit, archive/unarchive, delete; description, status, start/due date; project members |
| Tasks | Create, edit, delete; title, description, status, priority, assignee, due date |
| Subtasks | One level of subtasks under a task |
| Task lists | Filter (status, priority, assignee, due), sort, paginate, search by title |
| Comments | Add, edit, delete comments on tasks |
| Activity | Activity history per task and per organization (who did what, when) |
| Dashboard | Active projects, tasks completed (last 7 days), overdue tasks, member count, my tasks (today / upcoming), project progress, recent activity |

## 7. Future enhancements (post-MVP, prioritized)

1. In-app notifications (assigned to you, mentioned, comment on your task)
2. Task attachments (S3 with presigned URLs)
3. Email notifications and user notification preferences
4. Workspaces (group projects inside an organization)
5. Full-text search across tasks and comments
6. Kanban board view with drag-and-drop ordering
7. Labels/tags, task dependencies
8. Real-time updates (WebSockets or Server-Sent Events)
9. Audit export, SSO (OIDC/SAML), two-factor authentication
10. Postgres Row-Level Security as a second isolation layer (ADR-0004)

## 8. Functional requirements (MVP)

Identifiers are referenced by tests and pull requests.

**Authentication (AUTH)**
- AUTH-1 A visitor can register with email, display name, and password (min 12 chars, max 128).
- AUTH-2 Email addresses are unique case-insensitively.
- AUTH-3 A user can log in with email and password; failure messages do not reveal whether the email exists.
- AUTH-4 A user can log out; the session is invalidated server-side immediately.
- AUTH-5 A user can request a password reset; the response is identical whether or not the email exists.
- AUTH-6 A reset token is single-use and expires after 30 minutes. Resetting the password ends all other sessions.
- AUTH-7 Repeated failed logins are rate-limited.

**Organizations and members (ORG)**
- ORG-1 Any authenticated user can create an organization and becomes its owner.
- ORG-2 Owners/admins can invite an email address with a role; the invitation expires after 7 days.
- ORG-3 An invited user who accepts the invitation becomes a member with the invited role.
- ORG-4 Owners/admins can change roles and remove members, subject to the last-owner rule.
- ORG-5 A user only sees organizations they belong to.

**Projects (PRJ)**
- PRJ-1 Project names are unique within an organization (case-insensitive).
- PRJ-2 Project status is one of: `planned`, `active`, `on_hold`, `completed`.
- PRJ-3 Due date cannot be before start date.
- PRJ-4 Archived projects are read-only and hidden from default lists.
- PRJ-5 Project progress = completed top-level tasks ÷ all top-level tasks (computed, not stored).

**Tasks (TSK)**
- TSK-1 Task status is one of: `todo`, `in_progress`, `in_review`, `done`.
- TSK-2 Task priority is one of: `low`, `medium`, `high`, `urgent`.
- TSK-3 A subtask belongs to the same project as its parent; subtasks cannot have subtasks.
- TSK-4 A task is overdue when `due_date < today` and status is not `done`.
- TSK-5 Concurrent edits are detected: saving a stale version returns a conflict instead of silently overwriting.
- TSK-6 Task lists support filtering, sorting, pagination (max 100 per page), and title search.

**Collaboration (COL)**
- COL-1 Members with project access can comment on tasks.
- COL-2 Only the author can edit a comment; author or org owner/admin can delete it.
- COL-3 Creating, updating, assigning, completing, and deleting tasks and projects records an activity event in the same database transaction as the change.

## 9. Non-functional requirements

| Category | Requirement |
|----------|-------------|
| Security | OWASP Top 10 considered per feature. Passwords hashed with Argon2id. All SQL parameterized. Tenant isolation tested on every tenant-scoped endpoint. |
| Privacy | No real personal data in development, test, or staging. Synthetic seed data only. |
| Performance | p95 API latency under 300 ms for list endpoints with 10,000 tasks per organization (measured, not assumed). Initial page load under 2.5 s Largest Contentful Paint on a mid-range laptop. |
| Availability | Target 99.5% for the MVP (single region, Multi-AZ database in production). |
| Data safety | Automated daily database backups, 7-day retention minimum; a restore is rehearsed before production launch. |
| Accessibility | WCAG 2.2 AA: keyboard navigation, visible focus, labelled controls, color contrast. |
| Responsiveness | Usable from 360 px (phone) to wide desktop. |
| Maintainability | TypeScript strict mode, linting and formatting enforced in CI, tests for every feature. |
| Observability | Structured JSON logs with request IDs, health checks, basic metrics and alarms. |
| Browser support | Last 2 versions of Chrome, Edge, Firefox, Safari. |

## 10. Main user journeys

1. **Onboarding**: register → create organization → create first project → create first task.
2. **Join a team**: receive invite link → register or log in → accept → land in the organization's dashboard.
3. **Daily work**: log in → dashboard shows my tasks for today and overdue → open task → change status → comment.
4. **Plan a project**: create project → add members → create tasks with assignees and due dates → watch progress.
5. **Administer**: open Members → invite, change roles, remove someone who left.
6. **Recover access**: forgot password → email link → set new password → log in.

## 11. Main screens

| Screen | Purpose |
|--------|---------|
| Sign up / Log in / Forgot password / Reset password | Authentication |
| Create organization / Accept invitation | Onboarding |
| Dashboard (Overview) | KPIs, my tasks, project progress, recent activity |
| My tasks | All tasks assigned to me across projects |
| Projects list | Active and archived projects with progress |
| Project detail | Task table with filters, project info, members |
| Task detail (side panel/drawer) | Edit fields, subtasks, comments, activity |
| Members | Org members, roles, invitations |
| Profile / Organization settings | Account and org settings |

Inbox, Calendar, and Reports from the inspiration screenshot are post-MVP.
