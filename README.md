# AI SmartCloud

React + Express + MongoDB Atlas + private Supabase Storage + optional Gemini.

## Requirements
Node.js 20 or newer, npm, MongoDB Atlas, Supabase. AI key optional.

## Local setup (PowerShell)
1. Extract ZIP and open its folder in VS Code.
2. Create `server/.env` by copying `server/.env.example`. Fill in MongoDB URI, JWT secret, Supabase URL, server-side secret and bucket.
3. Create a private Supabase Storage bucket named `files`. Use server credentials only in server/.env, never in client.
4. Create `client/.env` by copying `client/.env.example`.
5. Terminal 1:
   cd server
   npm install
   npm run dev
6. Terminal 2:
   cd client
   npm install
   npm run dev
7. Open http://localhost:5173. Register a new account.

## MongoDB Atlas
Create a database user and network access rule for your development IP. URL-encode special characters in the database password. For deployment, configure access for your backend host. Do not expose your database publicly unnecessarily.

## Deployment
Push to GitHub without .env files. Deploy server as Node web service (root: server, build: npm install, start: npm start). Deploy client as static site (root: client, build: npm install && npm run build, output: dist). Set server CLIENT_URL to deployed frontend URL and client VITE_API_URL to deployed backend URL (without trailing slash). Configure all server secrets in host environment settings. Rebuild frontend after changing VITE_API_URL.

## Limitations
Starter/portfolio application, not production-hardened. Files limited to 5 MB; AI to 1 MB and first 16,000 extracted characters; scanned PDFs unsupported; share links are bearer links with no expiry until revoked. AI is optional. API quotas and hosting availability depend on providers. No automated test suite or lockfiles included.
