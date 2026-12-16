# Online Student Missing Marks Tracking System

A web application for Maseno University students to report missing academic marks and follow claims through an auditable university review process.

> This application facilitates and tracks authorized corrections; it does not connect to or modify Maseno University's official academic records.

## Technology

- **Frontend:** React, Vite, React Router, Axios, Lucide React
- **API:** Node.js, Express, JWT, bcrypt, Multer
- **Database:** MongoDB Atlas and Mongoose
- **Deployment target:** Vercel

## Current features

- Responsive public landing page and student sign-in / registration screens.
- Student registration and JWT login, protected dashboard and sign-out.
- Student claim submission, evidence file upload, duplicate-claim check and claim reference generation.
- Role-filtered claim lists, workflow status history, notifications, automatic dashboard refresh and role-specific dashboard summaries.
- Staff endpoints for assignment, review, status decisions, reporting, departments and audit history.
- Password hashing, role checks, rate-limited authentication, Helmet, input limits and private API routes.

## Project layout

```text
frontend/      React client, routes, pages, styles and API client
backend/       Express API, Mongoose models and middleware
vercel.json    Vercel function/static deployment routing
```

## Requirements

- Node.js 20 or newer and npm.
- A MongoDB Atlas cluster (or a MongoDB instance reachable from the API).
- For production evidence storage, a cloud file store such as Cloudinary. Vercel's local filesystem is ephemeral and must not be used for persistent evidence.

## Run locally

1. Copy `backend/.env.example` to `backend/.env` and set `MONGODB_URI` and a randomly generated `JWT_SECRET` of at least 32 characters.
2. Copy `frontend/.env.example` to `frontend/.env`.
3. Install dependencies from the project root:

   ```sh
   npm install
   npm install --prefix backend
   npm install --prefix frontend
   ```

4. Configure `ADMIN_NAME`, `ADMIN_EMAIL`, and a unique `ADMIN_PASSWORD` of at least 16 characters, then create the initial administrator once:

   ```sh
   npm run create-admin --prefix backend
   ```

5. Start both apps with `npm run dev`. The Vite client runs at `http://localhost:5173`; the API runs at `http://localhost:5000`.
6. Sign in as the initial administrator and add the university departments before students register. Create staff accounts by registering a student account and changing its role from the protected user management view.

The backend requires a reachable MongoDB URI to persist data. Never commit `.env` files.

## API overview

All API routes use the `/api` prefix. Authenticated requests send `Authorization: Bearer <token>`.

| Area | Routes |
|---|---|
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me` |
| Users | `GET /users`, `PUT /users/:id` |
| Claims | `POST /claims`, `GET /claims`, `GET /claims/:id`, `PATCH /claims/:id/status`, `POST /claims/:id/assign`, `POST /claims/:id/comments` |
| Notifications | `GET /notifications`, `PATCH /notifications/:id/read` |
| Reports | `GET /reports/overview`, `GET /reports/claims` |
| Administration | `GET /admin/dashboard`, `POST /admin/departments`, `POST /admin/course-units`, `GET /admin/audit-logs` |

Roles are `student`, `lecturer`, `hod`, `registry`, and `admin`. Student registration creates student accounts only; staff roles must be provisioned by an administrator.

Claim lists refresh automatically while the dashboard is open. Status transitions are restricted by role and current workflow stage; assignment and review actions are recorded in the claim timeline and audit log.

## Database collections

`User`, `Department`, `CourseUnit`, `MissingMarkClaim`, `Notification`, and `AuditLog` are defined in `backend/models.js`. Claim timeline entries capture the previous and new status, responsible user, time, and comments. Passwords are hashed before persistence and excluded from normal queries.

## Build and checks

```sh
npm run build --prefix frontend
node --check backend/server.js
node --check backend/models.js
```

## Vercel deployment

1. Push the repository to GitHub and import it in Vercel.
2. For a single project, use the included root `vercel.json` (static frontend plus Node API function). For separate Vercel projects, set the frontend root to `frontend` and the API root to `backend`; the backend includes its own routing config.
3. Add `MONGODB_URI`, a strong `JWT_SECRET`, `CLIENT_URL`, and `NODE_ENV=production` in Vercel project environment variables.
4. Configure the frontend's `VITE_API_URL` to the deployed API base URL (for a single-domain deployment, `/api`).
5. Configure a persistent cloud storage provider before accepting evidence uploads in production. Do not rely on the API function's local `uploads/` directory.
6. Deploy, create/provision a staff account safely, and verify registration, sign-in, a test claim, role permissions, and persistence against MongoDB.

Vercel builds functions from the backend and static assets from the frontend. A deployment needs valid MongoDB, JWT, CORS, and persistent upload configuration. Do not put credentials in source control.

## GitHub

To publish this folder, create a private or public repository named `online-student-missing-marks-tracking-system`, then run:

```sh
git init
git add .
git commit -m "Build missing marks tracking portal"
git branch -M main
git remote add origin https://github.com/<your-account>/online-student-missing-marks-tracking-system.git
git push -u origin main
```

Review staged files before pushing and keep `.env` files, secrets, and real student records out of Git.
