# Running TennisAI on your own server

This replaces the Vercel + Render + Neon setup with three containers on one
machine. Everything — site, API, database — answers on a single hostname, so
the browser only ever makes same-origin requests and CORS stops being a thing
that can break.

```
        internet
           |
      :80  :443            Caddy   (HTTPS, Let's Encrypt, serves the SPA)
           |                 |
           |            /api |
           |                 v
           |                api    (Express + Prisma)          not published
           |                 |
           |                 v
           +---------------- db     (PostgreSQL, volume: pgdata) not published
                              api also mounts volume: uploads (profile photos)
```

Only 80 and 443 are reachable from outside. The API and the database have no
published ports at all; they talk over the compose network.

## First install

On the server, as root:

```bash
git clone https://github.com/SOMAXOrlov/tennisai-central.git /opt/tennisai
cd /opt/tennisai && bash deploy/hetzner/setup.sh
```

`setup.sh` installs Docker if missing, opens 80/443 in ufw, writes a `.env`
with freshly generated secrets, and builds and starts everything. It is safe to
re-run — an existing `.env` is never overwritten.

If a **Hetzner Cloud Firewall** is attached to the server, 80 and 443 have to be
allowed there as well. That lives in the console, not on the machine, so no
script can do it for you.

## The hostname

`SITE_ADDRESS` in `.env` decides both the certificate and the URL. Out of the
box `setup.sh` fills in `<your-ip-with-dashes>.sslip.io`, a free wildcard-DNS
name that resolves straight back to this server. It is genuine HTTPS and needs
no DNS setup at all.

To move to a real domain later: point an A record at the server's IP, change
`SITE_ADDRESS`, then `docker compose up -d`. Caddy fetches the new certificate
by itself. Takes about a minute.

## Updating

```bash
cd /opt/tennisai && bash deploy/hetzner/update.sh
```

Pulls, rebuilds, restarts. Database and `.env` are outside git and untouched.

### Automatic, from GitHub (since 2026-09-21)

Every merge to `main` that passes CI runs `.github/workflows/deploy.yml`, which
connects over SSH and runs `deploy-from-ci.sh`: backup, then `update.sh`, then a
check that no migration is left half-applied. It is the same sequence as by
hand, and it fails loudly for the same reasons. One-off setup, as root on the
server, then paste the private key into the `DEPLOY_SSH_KEY` repository secret
(also `DEPLOY_HOST`, and `DEPLOY_USER` if not root):

```bash
ssh-keygen -t ed25519 -N "" -C github-deploy -f /root/.ssh/github-deploy
printf 'command="/opt/tennisai/deploy/hetzner/deploy-from-ci.sh",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty %s\n' "$(cat /root/.ssh/github-deploy.pub)" >> /root/.ssh/authorized_keys
cat /root/.ssh/github-deploy
```

The key can run that one script and nothing else. To deploy without a merge,
use "Run workflow" on the Deploy action. To stop automatic deploys, delete the
`DEPLOY_SSH_KEY` secret — the workflow then fails at its first step and touches
nothing.

## Backups

The database now shares a disk with the app, so nothing else holds a copy.
`backup.sh` writes **two** files to `/opt/tennisai/backups` and keeps the last
14 of each: a compressed database dump, and an `uploads_*.tar.gz` of the
`uploads` volume — profile photos live on disk, not in Postgres, so the dump
alone would restore accounts with missing pictures. Install it as a nightly job:

```bash
( crontab -l 2>/dev/null; echo "17 3 * * * bash /opt/tennisai/deploy/hetzner/backup.sh >> /var/log/tennisai-backup.log 2>&1" ) | crontab -
```

Both files stay on the same disk as the database, so `backup.sh` ends by
calling [`offsite.sh`](./offsite.sh), which pushes the newest 14 of each to a
Hetzner Storage Box (or any rsync-over-SSH target) and verifies the copy. It
is a logged no-op until root creates `/etc/tennisai/offsite.env`; the four
lines it needs, and the one-time Storage Box setup, are in
[`RESTORE.md`, "Off-site copy"](./RESTORE.md#off-site-copy).

Restoring is **not** a one-liner: the dump recreates every table but drops
none, so piping it into the live database as it stands fails half-way with
duplicate-key errors. The procedure — stop the API, wipe the schema, restore
with `ON_ERROR_STOP`, verify, start the API — is in [`RESTORE.md`](./RESTORE.md),
together with the drill that proved the dumps restore
([`restore-drill.sh`](./restore-drill.sh), safe to re-run: it never writes to
the live database).

Uptime monitoring of the running site: [`monitoring/README.md`](./monitoring/README.md).

## Email

Nothing is sent until a transport is configured, and there are two:

**Gmail** — needs 2-Step Verification on the Google account first, then an app
password from `myaccount.google.com/apppasswords`:

```
GMAIL_USER=you@gmail.com
GMAIL_APP_PASSWORD=the-16-characters
```

**Any SMTP provider** (Resend, Brevo, Mailgun, Postmark) — for when the Gmail
account cannot have 2-Step Verification switched on:

```
SMTP_HOST=smtp.resend.com
SMTP_PORT=587
SMTP_USER=resend
SMTP_PASSWORD=the-api-key
MAIL_FROM=no-reply@your-domain      # must be authorised by the provider
```

Set `REQUIRE_EMAIL_VERIFICATION=true` in the **same edit**, then
`docker compose up -d`. The API checks the credentials at boot and logs whether
they authenticated — `docker compose logs api | grep Mail`.

Until a transport exists, and **only while `REQUIRE_EMAIL_VERIFICATION=true`**,
the server is honest rather than broken: **signup is refused** with 503 (instead
of creating accounts nobody can ever log into), and password reset says it is
unavailable instead of promising a link. `/api/health` reports `mailTransport`
and `signupOpen` so this is visible without SSH.

Turn verification **off** with no transport and that protection goes with it:
signup stays open, `/api/health` still says `signupOpen: true`, and no account
email of any kind is sent — no verification, no welcome, and no guardian
approval link, so under-age signup is refused (and says so) until there is one. An
account created locked before that gets its approval link at its next sign-in
once mail works. The API warns about this at boot
(`docker compose logs api | grep Mail` shows the transport; the warning is just
above it). Configure a transport **first**, confirm `"emailEnabled":true` on
`/api/health`, and only then set `REQUIRE_EMAIL_VERIFICATION=true` — doing it in
the other order closes signup with a 503 in the gap.

### Resetting one person's password without email

```bash
cd /opt/tennisai/deploy/hetzner
docker compose exec api npm run reset-link -- someone@example.com
```

Prints a single-use link. Give it to them directly — anyone holding it can set
that account's password, which is why it is a shell command and not an endpoint.

## The tournament calendar

Two feeds, refreshed once a day.

**UTR** is pulled by the API itself at 04:00 UTC (`FEED_REFRESH_HOUR_UTC`). It
needs nothing configured: UTR's event search answers plain HTTPS with no browser
and no credentials.

**ITF Juniors** (and later ATP/WTA) sit behind bot protection and only render in
a real browser, so they are collected by a GitHub Actions job and posted to
`/api/feed/tournaments`. Chromium never runs on this server.

To switch that on, two things:

```bash
# 1. read the token setup.sh generated
grep FEED_PUSH_TOKEN /opt/tennisai/deploy/hetzner/.env
```

2. Add it to the repository's **Settings → Secrets and variables → Actions**:

| Secret | Value |
| --- | --- |
| `TENNISAI_API_URL` | `https://46-225-83-85.sslip.io/api` |
| `TENNISAI_FEED_TOKEN` | the `FEED_PUSH_TOKEN` above |

Leave `FEED_PUSH_TOKEN` blank and the ingest endpoint is switched off entirely,
which is the right default for a server nobody is posting to.

Check what the feeds last did — no SSH required:

```bash
curl -s https://46-225-83-85.sslip.io/api/health | jq .calendar
```

A source that has stopped is otherwise invisible: the app keeps showing last
week's tournaments and looks perfectly healthy.

## Everyday commands

```bash
cd /opt/tennisai/deploy/hetzner
docker compose ps                 # what's running
docker compose logs -f api        # API log
docker compose logs -f web        # Caddy / certificate log
docker compose restart api        # restart just the API
curl -s localhost/api/health      # is it alive
```

## Note on this machine

This server also runs the NOOMA Telegram bot. TennisAI is a separate compose
project on its own network and shares nothing with it, but they do share one
CPU, 4 GB of RAM and one disk — a full disk or a reboot affects both.
