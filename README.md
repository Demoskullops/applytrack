# ApplyTrack – job application tracker for Germany

ApplyTrack is a web application for people who apply for jobs in Germany. Instead of juggling
spreadsheets and e-mails, every application lives on a **Kanban board** with its status,
follow-up date, documents (Lebenslauf, Anschreiben, Zeugnisse), contact person and notes.
A dashboard shows how the job search is going and which follow-ups are due.

> **Demo data only.** All companies and people in the database are fictional. The app does not
> call any external service, so no API keys or registrations are needed.

## Features

- Kanban board with five statuses: Wishlist, Applied, Interview, Offer, Rejected
- Create, edit and delete applications (company, position, city, source, salary, dates, link, contact, notes)
- Move cards by drag and drop (desktop) or with the arrow buttons (touch screens)
- Documents checklist per application (Lebenslauf, Anschreiben, Zeugnisse)
- Search by company, position or city; filter by source (StepStone, LinkedIn, Indeed.de, XING, Arbeitsagentur, …)
- Follow-up reminders: *overdue* and *due within 7 days*
- Dashboard: number of applications, interviews, offers, response rate, average days to the first answer, applications per source
- Status history is stored for every application
- Responsive layout (phone, tablet, desktop), German date format

## Requirements

- Node.js 22 LTS and npm (tested with Node 22) 
- No database server needed: SQLite is used as a local file

## Installation and run

```bash
git clone <repository-url>
cd applytrack
npm install
npm start
```

Open <http://localhost:3000> in a browser. On the first start the demo data is inserted
automatically (`npm run seed` does the same manually; it does nothing if data already exists).

Optional environment variables: `PORT` (default `3000`) and `DB_FILE` (path of the SQLite file,
default `data/applytrack.db`). To start again with fresh demo data, stop the server and delete `data/applytrack.db`.

## Tests

```bash
npm test
```

Runs 47 automated tests with Jest and Supertest: 26 unit tests (validation, statistics and
follow-up logic) and 21 integration tests for the REST API (using an in-memory database).

## Technology and design decisions

| Layer | Choice | Why |
|---|---|---|
| Frontend | HTML5, CSS3 (Grid/Flexbox), vanilla JavaScript | Meets the brief, no build step, easy to read and review |
| Backend | Node.js + Express | Small REST API that returns JSON; same language as the frontend |
| Database | SQLite (`better-sqlite3`) | File-based, zero setup, transactions for consistent updates |
| Tests | Jest + Supertest | Fast unit and HTTP-level integration tests |

Other decisions:

- **Logic outside the routes.** Validation (`server/validate.js`) and statistics (`server/stats.js`) are pure functions, so they are easy to test and reuse.
- **Backend does the work.** The frontend only calls the REST API with `fetch`; validation, follow-up state and statistics are computed on the server.
- **Status history.** Every status change is written to its own table; the "average days to response" metric is derived from it.
- **Security basics.** Parameterised SQL only, user text rendered with `textContent` (no `innerHTML`), request bodies are size-limited, every field is validated (allowed lists, date format, http(s) links, length limits).
- **Touch-friendly.** Drag and drop is a progressive enhancement; arrow buttons do the same on phones.

## REST API

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/applications?q=&source=&status=` | List and filter applications |
| POST | `/api/applications` | Create an application (`company` and `position` are required) |
| GET | `/api/applications/:id` | One application including its status history |
| PUT | `/api/applications/:id` | Update fields (partial updates allowed) |
| PATCH | `/api/applications/:id/status` | Move to another status, body `{ "status": "interview" }` |
| DELETE | `/api/applications/:id` | Delete an application |
| GET | `/api/stats` | Dashboard numbers and follow-up list |
| GET | `/api/meta` | Allowed statuses and sources |

## Project structure

```
applytrack/
├── server/
│   ├── index.js      entry point (opens DB, seeds, starts server)
│   ├── app.js        Express app and REST routes
│   ├── validate.js   input validation
│   ├── stats.js      statistics and follow-up logic
│   ├── db.js         SQLite schema and connection
│   └── seed.js       fictional demo data
├── public/           frontend (index.html, css/styles.css, js/app.js)
└── tests/            Jest tests (validate, stats, api)

```

## Limitations

This is a university project: there is a single user and no login. 
A production version would need user accounts, e-mail reminders and file uploads for documents.
The search section may appear cluttered if there are too many listings.
If the date is overdue, there is no action to make the user aware of it.
There are no language options other than English.
