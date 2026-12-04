# Welcome to Himachal Trip 🏔️

A production-ready, full-stack collaborative trip planning and packing checklist web application built for group winter expeditions across **Manali, Sissu, Jispa, Sethan, and Kasol**.

Designed with an **authentication-free member access system**: travelers do **not** register, set passwords, or use Google Sign-In. Instead, the Super Admin creates trip members, generates unique high-entropy private access links, and shares them directly via WhatsApp or clipboard.

---

## Tech Stack

- **Frontend:** Next.js 15 (App Router), React 19, TypeScript
- **Styling & UI:** Tailwind CSS v4, Radix UI / shadcn-style components, Lucide React, Sonner toasts
- **Backend:** Next.js Route Handlers & Server Components
- **Database & ORM:** PostgreSQL + Prisma ORM (`@prisma/client`)
- **Security & Validation:** Cryptographic 256-bit random tokens (`crypto.randomBytes`), SHA-256 token hashing, HMAC-SHA256 signed `HttpOnly` cookies, constant-time admin key verification, Zod validation, rate limiting
- **Real-Time Collaboration:** Server-Sent Events (`/api/realtime`) with automatic periodic polling fallback
- **Testing:** Vitest

---

## Access & Security Architecture

### 1. Passwordless Member Access (`/access/[token]`)
- Members never register or manage passwords.
- When the Super Admin adds a traveler (e.g. `Rahul`, `Aman`, `Priya`), the server generates a 256-bit random token, stores **only its SHA-256 hash** (`accessTokenHash`) in PostgreSQL, and returns the private link once so the Super Admin can **Copy** or **Share via WhatsApp**.
- Opening `/access/<token>` validates the token hash on the server, sets a signed `HttpOnly` session cookie (`himachal_member_session`) bound to the member ID and `tokenIssuedAt` timestamp, and redirects cleanly to `/checklist`.
- **Strict Individual Ownership:** `POST /api/checklist/toggle` derives `memberId` strictly from the verified server-side session cookie—never trusting a `memberId` supplied by the frontend—and rejects attempts to alter another member's column with `403 Forbidden`.
- **Instant Revocation & Regeneration:** Revoking or regenerating a member's link updates PostgreSQL immediately, invalidating both old links and any active browser session cookies on the very next request.

### 2. Separate Super Admin Access (`/admin-login`)
- Super Admins authenticate via `/admin-login` using the server-side `ADMIN_ACCESS_KEY` environment variable (verified with SHA-256 + `crypto.timingSafeEqual` and rate-limited).
- No administrative credentials are ever placed in frontend code.
- Super Admins can create/manage members, generate/copy/WhatsApp-share/regenerate/revoke private access links, manage categories & products, configure member permissions, and monitor live group progress.

---

## Environment Variables

Copy `.env.example` to `.env` for local development (never commit `.env` to GitHub):

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string |
| `AUTH_SECRET` | Yes | Random 32+ character HMAC signing secret (`openssl rand -base64 32`) |
| `ADMIN_ACCESS_KEY` | Yes | Strong secret key for `/admin-login` (never prefix with `NEXT_PUBLIC_`) |
| `APP_URL` | Yes (Prod) | Public HTTPS URL of your deployment (e.g. `https://welcome-to-himachal-trip.onrender.com`) |

---

## Local Setup & Database Migrations

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure `.env`:**
   ```bash
   cp .env.example .env
   ```
   Set `DATABASE_URL`, `AUTH_SECRET`, `ADMIN_ACCESS_KEY`, and `APP_URL`.

3. **Generate Prisma Client & Apply Migrations:**
   ```bash
   npx prisma generate
   npx prisma migrate deploy
   ```

4. **Seed Default Trip & Starter Categories:**
   ```bash
   npm run db:seed
   ```

5. **Run Development Server:**
   ```bash
   npm run dev
   ```
   - Open `http://localhost:3000/admin-login` and enter your `ADMIN_ACCESS_KEY`.
   - Go to **Members & Links** (`/members`) to add travelers and copy/share their private WhatsApp links.

---

## Verification & Testing

```bash
npm run typecheck   # TypeScript strict check
npm run lint        # ESLint check
npm test            # Vitest unit & integration test suite
npm run build       # Prisma generate + production Next.js build
```

---

## Deploying to GitHub & Render

### Option A: Render Blueprint (`render.yaml`)
1. Push this repository to GitHub (`.env` is excluded via `.gitignore`).
2. In Render, click **New → Blueprint** and connect your GitHub repository.
3. Render provisions **PostgreSQL (`himachal-trip-db`)** and **Web Service (`welcome-to-himachal-trip`)**.
4. In Render's Environment tab, set:
   - `ADMIN_ACCESS_KEY` (strong secret key for `/admin-login`)
   - `APP_URL` (your `https://<service>.onrender.com` URL)
5. Open the Render Shell once after the first deploy to initialize the default trip and starter checklist categories:
   ```bash
   npm run db:seed
   ```
6. Visit `https://<service>.onrender.com/admin-login`, enter `ADMIN_ACCESS_KEY`, create your trip members, and share each member's private link via WhatsApp!
