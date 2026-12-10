# Deploying Quorum

Two static sites and one Supabase project.

## 1. Supabase

```bash
supabase link --project-ref <your-project-ref>
supabase db push
supabase functions deploy identify --no-verify-jwt
supabase functions deploy moderate-question --no-verify-jwt
supabase functions deploy suggest-answer
```

Set the function secrets:

```bash
supabase secrets set IP_HASH_SALT="$(openssl rand -hex 32)"
supabase secrets set OPENAI_API_KEY="sk-..."
supabase secrets set OPENAI_MODEL="gpt-4o-mini"
```

Then in the dashboard: **Authentication → Providers → Anonymous sign-ins: on**.
The audience never creates an account, so without this nobody can vote.

## 2. The app → Cloudflare Pages

```bash
npm run build
npx wrangler pages deploy dist --project-name quorum
```

Set the build-time variables in the Pages project (**Settings → Environment
variables**), or export them before `npm run build`:

| variable | value |
|---|---|
| `VITE_SUPABASE_URL` | `https://<ref>.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | the project's anon key |

`public/_redirects` already contains `/* /index.html 200`, which is what makes
`/j/ABC123` resolve on a hard refresh instead of 404ing.

### Connecting a repo instead

| setting | value |
|---|---|
| build command | `npm run build` |
| output directory | `dist` |
| node version | 20 or newer |

## 3. The marketing page → Cloudflare Pages

`docs/index.html` is standalone — one file, no build:

```bash
npx wrangler pages deploy docs --project-name quorum-site
```

## Checks after deploying

1. `/` loads and the aurora backdrop renders.
2. `/host` signs in and creates an event.
3. `/j/<code>` on a phone on mobile data (not the venue wifi) gets a session,
   shows a masked network label, and votes.
4. A second vote from the same phone returns the first choice instead of
   double-counting.
5. A question posted from the phone appears on the host's desk with a score
   within a second or two.

## Notes

- Keep `dedupe_mode` at `device` for anything with an audience in one room —
  a venue usually shares a single NAT address. `ip` mode is there when the
  ballot matters more than reach.
- `IP_HASH_SALT` must stay stable. Change it and every device is a stranger
  again, which silently resets every "already voted" guard.
