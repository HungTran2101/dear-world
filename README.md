<p align="center">
  <img src="public/favicon/cover-image.png" alt="A hand-drawn world covered in little notes, beneath clouds and sunshine" width="100%" />
</p>

<h1 align="center">Dear World</h1>

<p align="center"><a href="https://dearworld.space">dearworld.space</a></p>

<p align="center">
  <em>A quiet map of human thoughts.</em>
</p>

<p align="center">
  A memory of a street. A feeling carried far from home.<br />
  A few words left somewhere they belong.
</p>

<p align="center">
  <a href="#a-little-of-you-left-somewhere">The experience</a> &nbsp;·&nbsp;
  <a href="#a-quiet-corner-of-the-world">The spirit</a> &nbsp;·&nbsp;
  <a href="#beneath-the-map">The craft</a> &nbsp;·&nbsp;
  <a href="contexts/roadmap.md">The road ahead</a>
</p>

---

## A little of you, left somewhere

Dear World is a world of moments: an anonymous map where people leave small thoughts tied to places around the world. Wander through words left by others, or choose a place that means something to you and leave a moment of your own.

| 🌍 Wander | 📍 Leave a thought | 🌦 Pause a little |
| :--- | :--- | :--- |
| Move across the map and discover words scattered around the world. | Choose a place, write a few honest lines, and let them find their place on the map. | Open a moment and sit with its words and the weather around it. |

> “I used to take this road home. Today, the rain brought it all back.”
>
> *Posted in a gentle drizzle.*

Public moments carry words, a place, and a little weather. Names and exact timestamps stay out of the public view.

## A quiet corner of the world

A small observation, a memory, words you never said. Joy, longing, grief, and hard days all belong here. There is room for more than one kind of feeling.

- **Anonymous to the world.** Browse freely. Sign in and verify your email to leave thoughts and revisit your own moments; your name and email are never shown publicly.
- **Space to simply be.** No likes, comments, followers, feeds, or popularity counts.
- **Atmosphere in the details.** Weather lends each thought a little context; gentle motion helps it settle into the map.
- **Words left with care.** Thoughts are public. Keep personal details private, speak from your own experience, and leave room for the person who finds them.

## Beneath the map

The experience begins with a 2D map. English and Vietnamese copy, soft transitions, and a small writing flow keep the focus on the moment.

Zoom out to see the Earth against a quiet star field, with satellite imagery from [EOX::Maps](https://maps.eox.at/). Zoom back in to return to the map and keep exploring.

<details>
<summary><strong>A look at the tools</strong></summary>

| Part | Built with |
| :--- | :--- |
| Application | Next.js · React · TypeScript |
| Map | MapLibre GL |
| Data | PostgreSQL · Prisma |
| Local state | Zustand |
| Motion | Framer Motion · GSAP |
| Languages | next-intl · English & Vietnamese |

</details>

<details>
<summary><strong>Notes from the project</strong></summary>

- [Product & philosophy](contexts/project.md) — the experience and the ideas behind it.
- [Architecture](contexts/architecture.md) — how the map, data, and application fit together.
- [Roadmap](contexts/roadmap.md) — the planned phases of the project.

</details>

## Still unfolding

Dear World is in early development, with map exploration, thought submission, and weather atmosphere at its heart. Personal history opens from the toolbar, with search, pagination and deletion for thoughts owned by your signed-in account. Submitted thoughts cannot be edited. Future messages remain disabled: the old anonymous-identity APIs, services, cookie bootstrap and limiter have been removed. Stored messages use nullable client-account ownership, preserving existing anonymous messages as unclaimed, while the new flow remains unimplemented. The roadmap also makes room for subtle realtime arrivals and a secondary globe view as the project grows.

---

<p align="center">
  <em>Small thoughts. Big world.</em><br />
  <sub>Leave a little of yourself somewhere.</sub>
</p>

## Development setup

Copy `.env.example` to the appropriate `.env.development` configuration and set the
database URL, independent CMS/client auth secrets, Resend API key, Turnstile keys,
and application origin. Apply the schema with `pnpm db:push`, then run
`pnpm prisma:generate`. Schema files are the development source of truth; migration
files and reset flows are not used. Set `CMS_INITIAL_ADMIN_PASSWORD` to the desired
password before running `pnpm cms:seed` to create or update the system admin. Run
`pnpm dev` to start the app and open the URL printed by
Next.js in your default browser. Set `DEV_OPEN=0` to skip opening the browser.

To reuse an existing tab, set `DEV_BROWSER_DEBUG_PORT` to the local debugging port
of a running Chrome or Edge instance. The script checks that browser for a tab on
the same origin before opening one. The default browser launcher does not inspect
existing tabs.

The production site is https://dearworld.space. Set
`NEXT_PUBLIC_APP_URL=https://dearworld.space` in the hosting environment so auth
redirects, verification links and social images use the correct origin.

Schedule `pnpm client-users:cleanup` hourly on the host and use the same `TZ` across
server instances. See [client authentication](contexts/client-auth.md) and
[CMS contracts](contexts/cms.md) for setup, ownership and moderation details.

## Docker and pre-production

On Windows, start Docker Desktop in Linux containers mode and check that
`docker version` shows a Linux server. Copy `.env.docker.example` to `.env.docker`.
Set `DATABASE_URL` to the full direct connection URL from the Neon `pre-production`
branch. Turn off Connection pooling in the Connect dialog and keep the TLS
parameters. Compose passes the URL to `app` and `tools` at runtime, and `tools`
uses the direct connection for `db:push`. Generate distinct values for both auth secrets.
`node -p "require('node:crypto').randomBytes(32).toString('hex')"` generates one per run.

### Build and run locally

```sh
docker compose --env-file .env.docker build app tools
docker compose --env-file .env.docker run --rm tools pnpm db:push
docker compose --env-file .env.docker up -d --wait --no-build proxy
node scripts/smoke-container.mjs
```

Open `http://localhost:3000`. The local proxy forwards the client IP used by the
public and CMS sign-in limits. Stop the stack with
`docker compose --env-file .env.docker down` or check startup errors with
`docker compose --env-file .env.docker logs app proxy`.

### Publish and pull from GHCR

The [Dear World GHCR package](https://github.com/HungTran2101/dear-world/pkgs/container/dear-world)
is public. Anyone can pull an image without signing in.

Before the first push, set the repository Actions variable
`NEXT_PUBLIC_TURNSTILE_SITE_KEY` to the public site key of an invisible Turnstile
widget that allows `localhost`. Set `NEXT_PUBLIC_CARTO_BASEMAP_API_KEY` if the test
map needs a CARTO key. Next.js embeds these values and `NEXT_PUBLIC_APP_URL` at
build time. This workflow builds with `http://localhost:3000` as the app URL.
The database, auth secrets, Turnstile secret and Resend key are supplied when
running the stack.

Set the GitHub Actions repository secret `PRE_PRODUCTION_DATABASE_URL` to the
pooled connection URL for the Neon `pre-production` branch. The smoke test passes
it to the container at runtime. Use the direct URL in `.env.docker` with the
`tools` command above to apply schema changes before pushing a build that needs them.

PRs targeting `pre-production` run lint and type checks. On a push to
`pre-production`, including a merge, the workflow runs those checks, then builds
and smoke tests the `amd64` and `arm64` images in parallel on native runners. Each
image is smoke tested once by digest against the configured Neon branch with its
existing schema, then copied to GHCR using the built-in `GITHUB_TOKEN`. These
digests can be pulled from the public package as soon as they are uploaded.

After both builds pass, the workflow creates
`ghcr.io/hungtran2101/dear-world:sha-<commit>` from the tested manifests. The
final jobs check that the tag resolves to the expected digest and pull it
anonymously on both architectures. The run summary shows the image reference by
digest and the verification results.

Set `DEAR_WORLD_IMAGE` in `.env.docker` to the verified
`ghcr.io/hungtran2101/dear-world@sha256:<digest>` reference from the workflow
summary, then run:

```sh
docker pull "ghcr.io/hungtran2101/dear-world@sha256:<digest>"
docker compose --env-file .env.docker up -d --wait --no-build proxy
```

After starting the published image, query the public thought API through the
running app. Use the deployed origin when checking a remote host.

```sh
curl --fail --silent --show-error --max-time 15 \
  'http://localhost:3000/api/submissions?west=0&south=0&east=1&north=1'
```

Expect HTTP 200 with a JSON array. An empty array is valid for this viewport.

### Verify sign-in and email

Set `TURNSTILE_SECRET_KEY` to the secret for the same localhost widget and
`RESEND_API_KEY` to a sending key authorized for `dearworld.space`. Start the stack
with those values and open `http://localhost:3000` in Chrome or Edge. Register
with a test inbox you control, verify that the email shows the logo and banner,
open its localhost verification link in the same browser, then sign out and back
in. Check that the account remains verified after reload.

Set `CMS_INITIAL_ADMIN_PASSWORD` to the desired password for the system admin in
the Neon `pre-production` database. Build the tools image with
`docker compose --env-file .env.docker build tools`, then create the account or
update its password with `docker compose --env-file .env.docker run --rm tools pnpm cms:seed`.
Sign in as `admin` at `/cms/login` and confirm the CMS opens with its own session.
The VPS deployment will use a build configured for its own origin and widget.

## Thought moderation jobs

Sign in to OpenAI Platform, select an API project and choose **Create new secret
key**. A restricted key needs **Model capabilities → Request** for moderation.
The moderation endpoint is free and subject to the project's rate limits.
[API keys](https://platform.openai.com/api-keys) · [API permissions](https://developers.openai.com/api/docs/guides/rbac) · [Omni model limits](https://developers.openai.com/api/docs/models/omni-moderation-latest)

Create a separate Groq API key for `openai/gpt-oss-safeguard-20b`.
[Groq API keys](https://console.groq.com/keys) · [Groq rate limits](https://console.groq.com/docs/rate-limits)

For a local test, add these settings to `.env.development.local` at the repo root
and fill in the keys on your machine.

```dotenv
OPENAI_API_KEY=
OPENAI_MODERATION_ENABLED=1
OPENAI_MODERATION_LOG_LOCAL=1
GROQ_API_KEY=
GROQ_MODERATION_ENABLED=1
GROQ_MODERATION_LOG_LOCAL=1
```

Submit test thoughts through the app. On your development database, run
`pnpm submissions:moderate`, then `pnpm submissions:moderate:safeguard`. After a
successful Omni response, inspect `omni-res-test.local.md` at the repo root for
the response JSON and update count. Safeguard writes Groq JSON responses and
their HTTP status to `oss-res-test.local.md`, including JSON error responses.
Both logs are development-only and ignored by Git.

When upgrading, stop the previous hourly Omni schedule, apply the schema with
`pnpm db:push`, and run `pnpm prisma:generate`. Configure both jobs from the repo
root on the host with overlapping runs disabled for each job.

| Command | Cron |
| --- | --- |
| `pnpm submissions:moderate` | `*/30 * * * *` |
| `pnpm submissions:moderate:safeguard` | `*/5 * * * *` |

Set `NODE_ENV=production`, `DATABASE_URL`, and the matching API key and enable
flag for each host job. Set `OPENAI_MODERATION_LOG_LOCAL=0` and
`GROQ_MODERATION_LOG_LOCAL=0` on the host.

Each job sends at most one request per run, oldest eligible thoughts first.
Omni caps its JSON payload at 8,000 UTF-8 bytes in `lib/omniModeration.ts`.
Safeguard sends up to three thoughts, with an
estimated input budget of 1,200 tokens and a 512-token completion cap. Overflow
waits for the next run. A thought that exceeds the Safeguard budget on its own
stays available for CMS review while the job checks later thoughts. With a
completed JSON response, Safeguard applies usable verdicts by ID and leaves
thoughts with missing, invalid, or duplicate results queued for the next run. If
Safeguard is disabled, Omni-cleared thoughts remain queued at `layer_2_checked`.
