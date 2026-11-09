# Deploying to Vercel

Read to Space is a Next.js app deployed on Vercel, using Hardcover OAuth for login.

## 1. Deploy

```bash
vercel link
vercel deploy --prod
```

Note the production `*.vercel.app` URL. Below it is called `<APP_URL>` (no trailing slash).

## 2. Register the Hardcover app

At https://hardcover.app/account/developer-apps create a new app:

- Type: **Web app (server-side)**. It is a confidential client and gets a client secret. The type cannot be changed later.
- Redirect URL: `<APP_URL>/api/auth/callback`. If Hardcover allows several, also add `http://localhost:3000/api/auth/callback` for local OAuth.
- Scopes: `read:me`, `read:library`, `read:catalog`.

The app authenticates to the token endpoint with HTTP Basic client auth; no extra setup is needed.

Copy the client ID and secret.

## 3. Set Production environment variables in Vercel

| Variable | Value |
| --- | --- |
| `HARDCOVER_CLIENT_ID` | From the Hardcover app |
| `HARDCOVER_CLIENT_SECRET` | From the Hardcover app |
| `SESSION_SECRET` | `openssl rand -base64 48` (at least 32 characters) |
| `APP_URL` | Exactly the deployed origin, e.g. `https://<project>.vercel.app`, no trailing slash |
| `NEXT_PUBLIC_CONTACT_EMAIL` | Address shown in the footer for DMCA/takedown requests |

Never set `HARDCOVER_DEV_TOKEN` in Vercel. It is only honoured when `NODE_ENV=development` anyway.

## 4. Redeploy

```bash
vercel deploy --prod
```

Environment variable changes only apply to new deployments.

## Notes

- Logout requires the request `Origin` to equal `APP_URL`'s origin, so `APP_URL` must match the deployed domain exactly. If you add a custom domain, update `APP_URL` and the Hardcover redirect URL, then redeploy.
- Login cannot be tested on Vercel preview URLs: the Hardcover redirect URL is a single fixed domain.

## Local development

Copy `.env.example` to `.env.local` and run `npm run dev`.

- `/demo` works without any secrets.
- `/stack` needs either the OAuth variables or `HARDCOVER_DEV_TOKEN` (development only).

## Production smoke test

- [ ] Open `<APP_URL>`, log in with Hardcover, and confirm your real stacks render.
- [ ] Reload: the cached stack appears instantly.
- [ ] Log out: you return to the landing page.
- [ ] Run `curl -sI "<APP_URL>/api/cover?u=https%3A%2F%2Fevil.example%2Fa.jpg"` and expect `400`.
