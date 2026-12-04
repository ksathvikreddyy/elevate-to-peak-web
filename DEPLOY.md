# Deploying Elevate to PEAK to the Ubuntu server

Target: one Ubuntu machine at **10.188.10.151**, reachable by everyone in the org. It runs the following:

| Part | What runs | Where it comes from |
|---|---|---|
| Supabase | the self-hosted Supabase Docker stack (Postgres, Auth, REST, Storage, Realtime, Studio) | your existing Supabase setup process |
| Database schema | migrations applied with the Supabase CLI | the `elevate-to-peak-db` repo |
| Web app | one container: nginx serving the built app and forwarding the Supabase API | Docker Hub image built from this repo |

```
Browser ──http://10.188.10.151──► elevate-to-peak-web (nginx, port 80)
                                    ├─ /, /dashboard, /assets/…            → the app (static files)
                                    └─ /auth/v1, /rest/v1, /storage/v1,
                                       /realtime/v1, /functions/v1        → api-gw:8000 (Supabase gateway)
                                                                              on Docker network supabase_default
```

The app and the API share one address, so there's no cross-origin setup. Only port **80** needs to be open to
users. Supabase's own ports (8000 gateway and Studio, 5432 Postgres) stay on the server's localhost.

Do the setup in this order: **1. Supabase → 2. Database → 3. Web app.**

---

## 1. Supabase (one time)

Requirements: Ubuntu with `sudo`, at least 4 GB RAM (8 GB recommended), 2+ CPU cores and 40 GB+ disk. The server
also needs outbound internet to reach GitHub and Docker Hub. This uses Supabase's official self-hosting kit, the
same one as the local install
([docs](https://supabase.com/docs/guides/self-hosting/docker)).

**1. Install.** The script installs Docker if it's missing, downloads the kit into `./supabase-project`, generates
**all secrets and keys** and pulls the images:

```bash
cd /opt
curl -fsSL https://supabase.link/setup.sh -o supabase-setup.sh   # inspect it if you like, then:
sudo sh supabase-setup.sh
```

Answer the URL prompts like this. Users reach Supabase through the web container on port 80, so the URLs have no
`:8000`:

| Prompt | Answer |
|---|---|
| `SUPABASE_PUBLIC_URL` | `http://10.188.10.151` |
| `API_EXTERNAL_URL` | `http://10.188.10.151/auth/v1` |
| `SITE_URL` | `http://10.188.10.151` |
| `PROXY_DOMAIN` | leave empty (no HTTPS proxy yet) |

If the script added you to the `docker` group, log out and back in.

**2. Configure.** In `/opt/supabase-project`:

```bash
cd /opt/supabase-project
sudo sed -i 's/^ENABLE_EMAIL_AUTOCONFIRM=.*/ENABLE_EMAIL_AUTOCONFIRM=true/' .env   # no mail server yet

# Keep the gateway (8000) and Postgres pooler (5432/6543) on localhost only (not part of Supabase's kit)
sudo tee docker-compose.local.yml > /dev/null <<'EOF'
# Users reach Supabase through the web container on port 80.
services:
  api-gw:
    ports: !override
      - "127.0.0.1:${API_GW_HTTP_PORT:-${KONG_HTTP_PORT:-8000}}:8000/tcp"
  supavisor:
    ports: !override
      - "127.0.0.1:${POSTGRES_PORT}:5432"
      - "127.0.0.1:${POOLER_PROXY_PORT_TRANSACTION}:6543"
EOF
sudo sh run.sh config add local
grep -E '^(DISABLE_SIGNUP|ENABLE_EMAIL_SIGNUP|ENABLE_EMAIL_AUTOCONFIRM|COMPOSE_FILE)=' .env
```

Expected: `DISABLE_SIGNUP=false`, `ENABLE_EMAIL_SIGNUP=true` (anyone can register, APP-CONTEXT §6),
`ENABLE_EMAIL_AUTOCONFIRM=true`, and `COMPOSE_FILE=docker-compose.yml:docker-compose.local.yml`.

**3. Start and check.**

```bash
sudo sh run.sh start          # waits until all services are healthy
sudo sh run.sh status
sudo ss -tlnp | grep -E ':(8000|5432|6543)\b'   # every line must show 127.0.0.1, not 0.0.0.0
sudo sh run.sh secrets        # ANON_KEY (needed for the web app), Studio login, Postgres password
docker network ls | grep supabase_default                                   # the web container joins this network
curl -s http://127.0.0.1:8000/auth/v1/health -H "apikey: <ANON_KEY>"        # GoTrue JSON = Supabase is up
```

The services restart automatically after a reboot: Docker starts on boot and the containers use `restart: unless-stopped`.

**Keep it private.** Only the web container (port 80) should face users. Docker-published ports bypass `ufw`, which
is why the `local` override binds 8000 and 5432 to `127.0.0.1`. Open Studio from your laptop through an SSH tunnel:
`ssh -L 8000:127.0.0.1:8000 <user>@10.188.10.151`, then browse to <http://localhost:8000> and sign in with the
dashboard login from `run.sh secrets`.

**Later:**
* `sudo sh run.sh logs [service]` shows logs.
* `sh update.sh` (see the kit's README) upgrades Supabase. Back up first.
* After changing `.env`, run `sudo sh run.sh recreate` (or `recreate <service>` for one service).
## 2. Database (one time, then on every schema change)

On the server, install the Supabase CLI (`.deb` from <https://github.com/supabase/cli/releases>) and clone
`elevate-to-peak-db`. Then follow its README:

```bash
cd elevate-to-peak-db
set -a; . <(sudo grep -E '^(POSTGRES_PASSWORD|POOLER_TENANT_ID)=' /opt/supabase-project/.env); set +a
export PGSSLMODE=disable
export DB_URL="postgresql://postgres.${POOLER_TENANT_ID}:${POSTGRES_PASSWORD}@localhost:5432/postgres"
supabase db push --remote="$DB_URL" --dry-run
supabase db push --remote="$DB_URL"
```

**Existing data (once, into an empty database):** generate the SQL on a developer machine with
`node scripts/legacy-to-sql.mjs <legacy db.json>` (see the db README) and copy `.local/legacy-data.sql` to the
server. Load it, then delete the copy:

```bash
docker exec -i supabase-db psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres --single-transaction -f - < legacy-data.sql
rm legacy-data.sql
```

## 3. Web app

### Build and push the image (developer machine, every release)

You need Docker and a login to the work Docker Hub account. Use a private repository: the image has no
secrets, but it is internal software.

```bash
docker login
VERSION=$(date +%Y.%m.%d)-$(git rev-parse --short HEAD)
docker build -t <dockerhub-user>/elevate-to-peak-web:$VERSION -t <dockerhub-user>/elevate-to-peak-web:latest .
docker push <dockerhub-user>/elevate-to-peak-web:$VERSION
docker push <dockerhub-user>/elevate-to-peak-web:latest
```

The image doesn't contain the Supabase URL or key. They are read when the container starts (`config.js`), so
the same image runs anywhere. Build for the server's platform (`linux/amd64`). On an ARM laptop add
`--platform linux/amd64`.

### Run it on the server (first time)

```bash
sudo mkdir -p /opt/elevate-to-peak && cd /opt/elevate-to-peak
# copy deploy/docker-compose.yml and deploy/.env.example from this repo, then:
cp .env.example .env
nano .env        # WEB_IMAGE=<dockerhub-user>/elevate-to-peak-web, SUPABASE_ANON_KEY=<ANON_KEY from the Supabase .env>
docker login     # only if the Docker Hub repository is private
docker compose pull
docker compose up -d
```

Check it:

```bash
docker compose ps                                   # STATUS healthy
curl -s http://10.188.10.151/healthz                # ok
curl -s http://10.188.10.151/auth/v1/health -H "apikey: <ANON_KEY>"   # GoTrue JSON = API forwarding works
```

Then open <http://10.188.10.151>, register, and you land on the dashboard.

### Update to a new release

```bash
cd /opt/elevate-to-peak
docker compose pull && docker compose up -d        # WEB_TAG=latest
```

If the release also changes the database, run `git pull` and `supabase db push` in `elevate-to-peak-db` **before**
updating the web app.

**Rollback:** set `WEB_TAG=<previous version>` in `.env`, then run `docker compose up -d`. Database migrations don't
roll back automatically. Write a new migration that reverses the change.

### Settings (`deploy/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `WEB_IMAGE` | (required) | Docker Hub repository, e.g. `<user>/elevate-to-peak-web` |
| `WEB_TAG` | `latest` | Image tag to run |
| `WEB_PORT` | `80` | Port users open on the server |
| `SUPABASE_ANON_KEY` | (required) | `ANON_KEY` from the Supabase `.env`. **Never** the service-role key. |
| `SUPABASE_URL` | empty | Empty = same address as the app (recommended). Set it only if Supabase lives elsewhere. |
| `SUPABASE_UPSTREAM` | `http://api-gw:8000` | Supabase gateway inside the Docker network |
| `SUPABASE_NETWORK` | `supabase_default` | Supabase's Docker network (`docker network ls`) |

## Operations

* **Restarts:** the web container uses `restart: unless-stopped`. It starts even when Supabase is down and connects
  once Supabase is back.
* **Logs:** `docker compose logs -f web` (nginx access/error log). Use the Supabase containers' logs for API errors.
* **Backups:** back up Postgres daily (`docker exec supabase-db pg_dump -U supabase_admin -Fc postgres > peak-$(date +%F).dump`)
  and the Storage volume (`/opt/supabase-project/volumes/storage`). Keep copies off the server.
* **HTTPS:** the address is a plain IP, so traffic (including passwords) is unencrypted on the network. When
  possible, add a certificate. With an internal CA or self-signed certificate, add a `listen 443 ssl` server to
  `docker/nginx/default.conf.template`, publish port 443, then update `SITE_URL`, `API_EXTERNAL_URL` and
  `SUPABASE_PUBLIC_URL` to `https://`.
* **Firewall:** allow 80 (and 443 later) from the org network. Keep 8000 and 5432 closed to the network.

## Troubleshooting

| Symptom | Check |
|---|---|
| Page loads, but sign-in shows "Failed to fetch" or 502 | Supabase is not running, or the web container is not on its network: `docker compose ps` in the Supabase folder; `docker network inspect supabase_default` should list `elevate-to-peak-web` |
| `network supabase_default declared as external, but could not be found` | Start Supabase first, or set `SUPABASE_NETWORK` to the name shown by `docker network ls` |
| 401 on every request after sign-in | `SUPABASE_ANON_KEY` doesn't match the Supabase `JWT_SECRET` (keys were regenerated): copy the current `ANON_KEY` and run `docker compose up -d` |
| Attachment upload fails above ~1 MB | Something in front of the server limits upload size. The container allows 25 MB. |
| Live updates don't arrive | A proxy in between blocks WebSockets on `/realtime/v1/` |
