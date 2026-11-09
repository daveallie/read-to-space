# Deploying to Vercel

Read to Space is a Next.js app deployed on Vercel, using Hardcover OAuth for login.

## 1. Deploy

```bash
vercel link
vercel deploy --prod
```

Use the stable project domain (Vercel dashboard -> Domains, e.g. `https://<project>.vercel.app`), not the per-deployment URL that `vercel deploy --prod` prints. Below it is called `<APP_URL>` (no trailing slash). `APP_URL` and the Hardcover redirect URL must both use this domain, because the OAuth redirect and the logout Origin check are exact-match.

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
| `NEXT_PUBLIC_CONTACT_EMAIL` | Address shown in the footer for DMCA/takedown requests. **Required**: Production builds (`VERCEL_ENV=production`) fail without it |

Never set `HARDCOVER_DEV_TOKEN` in Vercel. It is only honoured when `NODE_ENV=development` anyway.

## 4. Redeploy

```bash
vercel deploy --prod
```

Environment variable changes only apply to new deployments.

## Notes

- Logout requires the request `Origin` to equal `APP_URL`'s origin, so `APP_URL` must match the deployed domain exactly. If you add a custom domain, update `APP_URL` and the Hardcover redirect URL, then redeploy.
- Login cannot be tested on Vercel preview URLs: the Hardcover redirect URL is a single fixed domain.
- `NEXT_PUBLIC_CONTACT_EMAIL` is inlined at build time, so changing it needs a redeploy.
- Known limitation: the single-flight token refresh (each rotating refresh token is spent once) is per server instance. If two tabs refresh at the same moment and hit different Vercel instances, both spend the same refresh token, Hardcover revokes the chain, and the user has to log in again. This is rare and only costs a re-login.

## Local development

See [Running locally](../README.md#running-locally) in the README.

## Production smoke test

- [ ] Open `<APP_URL>`, log in with Hardcover, and confirm your real stacks render.
- [ ] Reload: the cached stack appears instantly.
- [ ] Log out: you return to the landing page.
- [ ] Run `curl -sI "<APP_URL>/api/cover?u=https%3A%2F%2Fevil.example%2Fa.jpg"` and expect `400`.
