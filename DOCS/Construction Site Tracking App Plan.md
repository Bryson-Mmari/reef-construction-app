# Construction Site Tracking App Plan

## 1. Overview

A mobile and web platform for construction companies to manage projects from the first plan to final handover. An engineer creates projects with budgets, assigns daily tasks to workers and contractors, and tracks which stage each house, road or building has reached. Workers submit progress reports with photos, videos and notes, and every photo is verified by the location where it was taken, so old or faraway photos cannot be passed off as current work.

The platform is built for many construction companies at once, each with its own private data, and each company can have many clients.

## 2. Users and Roles

- **Company owner**: manages the company account, staff, branding and subscription.
- **Engineer (admin)**: creates projects, sets budgets, assigns tasks, approves reports and documents.
- **Supervisor**: manages a site day to day and reviews worker reports.
- **Accountant**: records expenses, quotations, invoices and payments.
- **Worker or contractor**: receives tasks and submits progress reports.
- **Client (person or company)**: read-only view of their own projects, progress and photos.

Each company can configure which roles can do what.

## 3. Project Lifecycle

Every project moves through four phases.

1. **Planning and documents**: blueprints, measurements, quotations, budgets and contracts are prepared and stored.
2. **Deal and signing**: a quotation or contract moves from draft, to sent, to signed. A signed copy is stored, or a signature is captured in the app. Construction can start only after the project is marked as signed.
3. **Construction**: work progresses stage by stage, from the foundation (msingi) up to the roof and finishing, for example foundation, walls, roofing, finishing. Each stage has tasks.
4. **Handover**: final checks, final report and client sign-off.

Projects can be personal or for a company, and can be of different types such as house, road or commercial building.

## 4. Main Features

### Version one

- Login with roles.
- Company and client profiles.
- Create projects with type, site location, budget and dates.
- Document library with categories, version numbers and dates, so the current blueprint is always clear.
- Quotation and contract approval flow.
- Stages and tasks with assignee, due date and status.
- Progress reports with notes and photos, verified by location.
- Engineer dashboard showing each project's stage and progress percentage.
- Read-only client view.
- Offline saving of reports with upload when the connection returns.
- Swahili and English language support.

### Later versions

- Video reports.
- Detailed expense tracking and budget versus actual spending.
- Material and inventory tracking.
- Equipment and worker attendance on site.
- Incident and safety reports.
- Change requests when scope or price changes.
- Payment milestones tied to completed stages, with invoicing.
- Exportable PDF reports with company logo.
- Push notifications.
- Audit log of who changed what.
- Subscription plans and limits for selling to companies.

## 5. Data Plan

Every record belongs to a company, and no company can ever see another company's data.

- **Company**: name, logo, settings, plan.
- **User**: name, contact, role, company.
- **Client**: person or company, linked to the construction company.
- **Project**: name, type, client, site location, budget, dates, phase.
- **Document**: project, category, version, file link, date, status.
- **Stage**: project, name, order, status.
- **Task**: stage, assignee, due date, status.
- **Progress report**: task, notes, media, capture location, capture time, upload time, verification result.
- **Expense**: project, amount, category, date.

## 6. Location Verification

The goal is to make sure every photo really comes from the site.

1. **Capture only inside the app**: use the in-app camera and block gallery uploads.
2. **Stamp every photo**: save GPS coordinates and the phone's timestamp at the moment of capture, and let the server record its own receive time.
3. **Server check**: compare the photo's coordinates to the project site and flag anything outside a set distance, for example 200 metres.
4. **Fake location detection**: detect or flag phones that have mock location turned on.
5. **Offline safety**: when reports are saved offline, keep the original capture time and location when uploading later.

## 7. Technology Stack

- **Mobile app**: Flutter, with a GraphQL client library and SQLite on the phone for offline storage and sync.
- **Web dashboard**: Nuxt with Vue and Tailwind, using the same GraphQL API.
- **Backend**: Node.js with Express and Apollo Server, written in TypeScript.
- **API style**: GraphQL for the whole project. Company and role checks are enforced in one place on the server.
- **Database**: PostgreSQL with the PostGIS extension for location checks. Prisma as the layer between code and database.
- **File storage**: cloud storage such as Amazon S3 or Cloudflare R2 for photos, videos and blueprints. The database stores only the file links. Uploads use normal upload endpoints or direct-to-storage links, and GraphQL stores the references.

## 8. Multi-Company Design

One system serves many construction companies, which is called multi-tenancy. Every record carries a company identifier, and the server filters every request by the user's company. PostgreSQL row-level security can add a second layer of protection. This foundation is built from day one, because adding it later is much harder.

## 9. Suggested Build Order

1. Set up the backend, database, companies, users and roles.
2. Projects, clients and the document library.
3. Quotation and contract approval flow.
4. Stages and tasks.
5. Flutter app with in-app camera, location stamping and offline saving.
6. Server-side location verification.
7. Engineer dashboard on the web.
8. Client read-only view.
9. Testing on a real site with your friend, then improvements.

## 10. Open Questions

- How many companies and users are expected at launch?
- Will the app be sold by subscription, or used first by your friend's company only?
- What distance from the site should count as valid for a photo?
- Which documents must carry a signature, and is an in-app signature enough legally?

## 11. Brand Colours

The app uses the colours people already link with construction: safety amber, charcoal and clean white, with green and red for status. This look is easy to read in bright sunlight on a site and feels familiar to builders.

| Role | Colour | Hex code | Where it is used |
| --- | --- | --- | --- |
| Primary | Safety amber | #FFB400 | Main buttons, highlights, active tabs |
| Secondary | Charcoal | #2B2B2B | Headers, side menu, app bar |
| Background | Off-white | #F5F5F2 | Screen backgrounds |
| Surface | White | #FFFFFF | Cards and forms |
| Text | Dark grey | #1F1F1F | Main text on light backgrounds |
| Success | Green | #2E9E4F | Completed stages and approved reports |
| Warning | Orange | #F57C00 | Tasks close to their due date |
| Danger | Red | #D32F2F | Delayed tasks, rejected photos, location flags |

Use amber for actions and charcoal for structure. Keep green and red only for status, so they always carry the same meaning across the mobile app and the web dashboard.
