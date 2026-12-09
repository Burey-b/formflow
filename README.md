# FormFlow

FormFlow is a three-tier form builder: a React single-page app, a Flask JSON API,
and PostgreSQL. It is containerized with Docker Compose, shipped through Docker Hub
with immutable commit tags, and deployed to an Azure Ubuntu VM by GitHub Actions
over SSH.

**Live URL:** `http://<vm-public-ip>/` (Azure portal → VM → Public IP, `az vm show -d ... --query publicIps`, or `curl -s https://ifconfig.me` from the VM)
**Health check:** `http://<vm-public-ip>/api/health`
**Public form example:** `http://<vm-public-ip>/f/<slug>`
**CI/CD:** [Build, Push, and Deploy](https://github.com/Burey-b/formflow/actions)
**Images:** [formflow-backend](https://hub.docker.com/r/burey8/formflow-backend/tags) · [formflow-frontend](https://hub.docker.com/r/burey8/formflow-frontend/tags)

---

## Contents

1. [Architecture](#1-architecture)
2. [Repository layout](#2-repository-layout)
3. [Prerequisites](#3-prerequisites)
4. [Run locally with Docker](#4-run-locally-with-docker)
5. [Run locally without Docker (optional)](#5-run-locally-without-docker-optional)
6. [How the pipeline works](#6-how-the-pipeline-works)
7. [Rebuild from zero](#7-rebuild-from-zero)
8. [Rollback](#8-rollback)
9. [Teardown and rebuild checklist](#9-teardown-and-rebuild-checklist)
10. [Operations](#10-operations)
11. [Troubleshooting](#11-troubleshooting)
12. [Security notes](#12-security-notes)
13. [Evidence](#13-evidence)
14. [API reference](#14-api-reference)
15. [Stack](#15-stack)

---

## 1. Architecture

```
                    Internet
                       │
                 only TCP 80
                       │
              ┌────────▼────────┐
              │    frontend     │   Nginx + compiled React (port 80)
              │   (container)   │   serves / and proxies /api/
              └────────┬────────┘
                       │ private Docker network
              ┌────────▼────────┐
              │     backend     │   Flask + gunicorn (port 5000, not published)
              │   (container)   │   auth, validation, business logic
              └────────┬────────┘
                       │ private Docker network
              ┌────────▼────────┐
              │       db        │   PostgreSQL 16 (port 5432, not published)
              │   (container)   │   named volume: postgres_data
              └─────────────────┘
```

| Tier | Runs | Owns data? | Port | Public? |
|---|---|---|---|---|
| Frontend | Nginx serving the Vite build; reverse-proxies `/api/*` | No | 80 | Yes |
| Backend | Flask API under gunicorn; only holder of DB credentials | No | 5000 | No |
| Database | PostgreSQL 16 + named volume | Yes | 5432 | No |

Rules enforced by the compose files:

- Only the frontend publishes a host port (`80:80`).
- `backend` and `db` are reachable only on the Compose network.
- The browser never talks to the backend or the database directly.
- Production images are referenced by immutable `sha-<commit>` tags, never `latest`.

---

## 2. Repository layout

```
backend/
  app/
    __init__.py          app factory, /api/health, db.create_all()
    config.py            DATABASE_URL normalization (sqlite fallback)
    extensions.py        SQLAlchemy + Migrate
    models/              User, Form, FormField, Submission, SubmissionAnswer
    routes/              auth, forms, public, submissions
    utils/auth.py        bearer-token auth helpers
  tests/test_smoke.py    end-to-end API smoke test (runs in CI)
  Dockerfile             python:3.12-slim, gunicorn, non-root user
  requirements.txt
frontend/
  src/                   React pages + api.js helper
  nginx.conf             SPA fallback + /api proxy to backend:5000
  Dockerfile             multi-stage node build → nginx
deploy/
  docker-compose.prod.yml   VM stack (pull-only images)
  .env.example              VM environment template
  release.txt               last verified production release (VM copy is authoritative)
docker-compose.yml       local stack (build + run)
.env.example             local environment template
.github/workflows/deploy.yml   test → build/push → SSH deploy → health checks
docs/
  phase0-design-worksheet.md
  incident-report.md
  evidence/rollback-drill.txt
  screenshots/
```

---

## 3. Prerequisites

| Tool | Version used | Notes |
|---|---|---|
| Docker Desktop / Engine | 29.x | includes Compose v2 (`docker compose`) |
| Git | any recent | |
| Node.js | 20+ | only for non-Docker frontend dev |
| Python | 3.12 | only for non-Docker backend dev and tests |
| Azure CLI | 2.9x | can be run in Cloud Shell instead of locally |
| Docker Hub account | `burey8` | replace with your own username everywhere |
| GitHub repository | `Burey-b/formflow` | replace with your fork |

You also need an Azure subscription (the VM is paid while it exists) and a Docker
Hub access token with **Read & Write** scope (Account settings → Security → New
access token).

---

## 4. Run locally with Docker

```bash
git clone https://github.com/Burey-b/formflow.git
cd formflow
cp .env.example .env
```

Edit `.env` and set:

```dotenv
SECRET_KEY=$(openssl rand -hex 32)          # no "$" characters
POSTGRES_PASSWORD=<strong-password>
DOCKERHUB_USERNAME=burey8
IMAGE_TAG=sha-localdev
```

> **Do not put `$` in `SECRET_KEY`.** Compose interpolates `.env` values and will
> silently truncate the key (this caused a real incident — see the incident report).

Build and start:

```bash
docker compose up -d --build
docker compose ps
curl -s http://localhost/api/health
```

Expected health output:

```json
{"database":"connected","service":"formflow-backend","status":"ok"}
```

Open `http://localhost/`, register an account, create a form, publish it, and open
the generated `/f/<slug>` link in a private window to submit a response.

Useful commands:

```bash
docker compose logs -f backend      # follow backend logs
docker compose down                 # stop (keeps the database volume)
docker compose down -v              # stop and DELETE local database data
```

> Changing `POSTGRES_USER`/`POSTGRES_PASSWORD` after the volume exists does **not**
> change the database role. Postgres reads them only on first initialization.
> Either keep the credentials stable or recreate the volume with `down -v`.

---

## 5. Run locally without Docker (optional)

Backend (SQLite fallback, no PostgreSQL needed):

```bash
cd backend
python -m venv .venv
.venv/Scripts/activate            # Git Bash on Windows
# source .venv/bin/activate       # macOS/Linux
pip install -r requirements.txt
mkdir -p instance
export DATABASE_URL=sqlite:///instance/formflow.db
export SECRET_KEY=dev-secret
python run.py                     # http://localhost:5000
```

Frontend (Vite proxies `/api` to `localhost:5000`):

```bash
cd frontend
npm ci
npm run dev                       # http://localhost:5173
```

Run the backend test suite:

```bash
cd backend
pytest -q
```

---

## 6. How the pipeline works

Workflow: `.github/workflows/deploy.yml`, triggered by a push to `main` or manually
(`workflow_dispatch`). Documentation-only changes (`docs/**`, `*.md`, and
`deploy/release.txt`) are ignored so they do not redeploy production.

```
test ──► build-and-push ──► deploy
 │            │                │
 │            │                └─ SSH to VM, update IMAGE_TAG, pull, up -d, prune, curl localhost/api/health
 │            └─ docker/build-push-action for backend + frontend, tag sha-<7-char commit>
 └─ pytest smoke test against SQLite
```

1. **test** installs `backend/requirements.txt` and runs `pytest -q`.
2. **build-and-push** logs in to Docker Hub and pushes:
   - `burey8/formflow-backend:sha-<commit>`
   - `burey8/formflow-frontend:sha-<commit>`
3. **deploy** SSHes to the VM and runs, inside `~/formflow`:
   ```bash
   sed -i "s/^IMAGE_TAG=.*/IMAGE_TAG=sha-<commit>/" .env
   cat > release.txt <<EOF ... EOF
   docker compose -f docker-compose.prod.yml pull
   docker compose -f docker-compose.prod.yml up -d
   docker image prune -f
   curl -f http://localhost/api/health
   ```
4. **Verify public health endpoint** curls `http://$VM_HOST/api/health` from the
   GitHub runner, proving the app is reachable from the internet.

The VM never builds images. It only pulls immutable tags.

---

## 7. Rebuild from zero

Use this section after deleting the VM (see [Teardown](#9-teardown-and-rebuild-checklist)).
Everything here can be done from a laptop or Azure Cloud Shell.

### 7.1 Push the code and images

```bash
git clone https://github.com/Burey-b/formflow.git
cd formflow
git log --oneline -1
```

Normally you let GitHub Actions build and push on the next push. To build manually:

```bash
SHA=$(git rev-parse --short=7 HEAD)
docker login -u burey8
docker build -t burey8/formflow-backend:sha-$SHA  ./backend
docker build -t burey8/formflow-frontend:sha-$SHA ./frontend
docker push burey8/formflow-backend:sha-$SHA
docker push burey8/formflow-frontend:sha-$SHA
```

Verify the tags really exist before deploying:

```bash
curl -s "https://hub.docker.com/v2/repositories/burey8/formflow-backend/tags?page_size=5"
curl -s "https://hub.docker.com/v2/repositories/burey8/formflow-frontend/tags?page_size=5"
```

### 7.2 Create the VM

In Azure Cloud Shell (or with a logged-in `az`):

```bash
az group create --name rg-formflow --location <region>

# Check availability first if a size fails with NotAvailableForSubscription
az vm list-skus --location <region> --size Standard_B2s --output table

az vm create \
  --resource-group rg-formflow \
  --name formflowvm \
  --image Ubuntu2204 \
  --size Standard_B2s \
  --admin-username azureuser \
  --generate-ssh-keys

az vm show -d --resource-group rg-formflow --name formflowvm \
  --query publicIps --output tsv
```

If `Standard_B2s` is unavailable, try `Standard_B2ats_v2`, `Standard_B1ms`, or a
different region.

Save the private key locally (Cloud Shell: `~/.ssh/id_rsa`; portal download:
`formflowvm_key.pem`). On Windows use the Git Bash path and lock it down:

```bash
chmod 600 /c/Users/<you>/Downloads/formflowvm_key.pem
ssh -i /c/Users/<you>/Downloads/formflowvm_key.pem azureuser@<vm-public-ip>
```

### 7.3 Open the ports

```bash
az vm open-port --resource-group rg-formflow --name formflowvm --port 80 --priority 1001
az vm open-port --resource-group rg-formflow --name formflowvm --port 22 --priority 1002
```

Or edit the NSG in the portal. Find its name with:

```bash
az network nsg list --resource-group rg-formflow --output table
```

> Port 22 must be reachable from GitHub-hosted runners for CI deploys, so its source
> is `Internet`. This is a deliberate trade-off and is discussed in
> [Security notes](#12-security-notes). Port 80 is the only application port exposed;
> 5000 and 5432 are never opened.

### 7.4 Prepare the host

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
newgrp docker            # or log out and back in
docker version && docker compose version
docker ps                # must work WITHOUT sudo
```

### 7.5 Create the deployment directory

```bash
mkdir -p ~/formflow
git clone --depth 1 https://github.com/Burey-b/formflow.git /tmp/formflow-src
cp /tmp/formflow-src/deploy/docker-compose.prod.yml ~/formflow/
cd ~/formflow
```

Alternatively copy it from your laptop:

```bash
scp -i <key> deploy/docker-compose.prod.yml azureuser@<vm-public-ip>:~/formflow/
```

Create the environment file. Generate the two secrets first:

```bash
openssl rand -hex 32   # POSTGRES_PASSWORD
openssl rand -hex 32   # SECRET_KEY
```

```bash
cat > ~/formflow/.env <<'EOF'
POSTGRES_USER=formflow
POSTGRES_PASSWORD=<paste-password>
POSTGRES_DB=formflow
SECRET_KEY=<paste-secret>
DOCKERHUB_USERNAME=burey8
IMAGE_TAG=sha-<commit>
EOF
chmod 600 ~/formflow/.env
```

Verify Compose resolves real images (not placeholders):

```bash
cd ~/formflow
docker compose -f docker-compose.prod.yml config | grep image
```

Expected:

```
image: burey8/formflow-backend:sha-<commit>
image: burey8/formflow-frontend:sha-<commit>
```

Start the stack:

```bash
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
docker compose -f docker-compose.prod.yml ps
curl -s http://localhost/api/health
```

Confirm only 22 and 80 are listening:

```bash
sudo ss -tlnp | grep -E ':(22|80|5000|5432)\b'
```

### 7.6 Configure GitHub secrets

Repository → **Settings → Secrets and variables → Actions → Repository secrets**.
These must be **repository** secrets, not environment-only secrets, because the
build job runs without an environment.

| Secret | Value |
|---|---|
| `DOCKERHUB_USERNAME` | `burey8` |
| `DOCKERHUB_TOKEN` | Docker Hub access token with Read & Write |
| `VM_HOST` | bare public IP, no `http://` or trailing slash |
| `VM_USER` | `azureuser` |
| `VM_SSH_KEY` | the **entire** private key, including the BEGIN/END lines |

Docker Hub token: Account settings → Security → New access token → Read & Write.

> `VM_HOST` changes every time the VM is recreated. Update it before deploying.

### 7.7 Deploy

Push any code change to `main`, or run **Actions → Build, Push, and Deploy → Run
workflow**. A successful run has four green jobs/steps:

- Backend smoke tests
- Build and push images
- Deploy to VM
- Verify public health endpoint

### 7.8 Verify

On the VM:

```bash
cd ~/formflow
grep IMAGE_TAG .env
cat release.txt
docker compose -f docker-compose.prod.yml ps
curl -s http://localhost/api/health
```

From the laptop:

```bash
curl -s http://<vm-public-ip>/api/health
```

Then open `http://<vm-public-ip>/` and complete a form submission end to end.

If the local health check works but the public URL does not, port 80 is not open in
the NSG.

---

## 8. Rollback

Production references an immutable tag, so a rollback is a tag change plus a pull.

```bash
ssh -i <key> azureuser@<vm-public-ip>
cd ~/formflow

# 1. See what is running now
grep IMAGE_TAG .env
docker compose -f docker-compose.prod.yml ps

# 2. Point at the previous known-good tag
sed -i 's/^IMAGE_TAG=.*/IMAGE_TAG=sha-<previous-tag>/' .env

# 3. Pull that exact image and recreate the stack
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d

# 4. Verify
docker compose -f docker-compose.prod.yml ps          # image tags must match
curl -s http://localhost/api/health

# 5. Roll forward again
sed -i 's/^IMAGE_TAG=.*/IMAGE_TAG=sha-<current-tag>/' .env
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

Finally, update `release.txt` to describe the tag that is actually running, and
check `http://<vm-public-ip>/api/health` from the public internet.

**CI alternative:** re-run an older successful workflow run. It rebuilds that commit
and deploys `sha-<that-commit>` through the normal path.

A real rollback drill was executed on 2026-12-09 (`sha-9d61853` → `sha-317103f` →
`sha-9d61853`, including image-ID comparison); the captured output is in
[`docs/evidence/rollback-drill.txt`](docs/evidence/rollback-drill.txt).

---

## 9. Teardown and rebuild checklist

> Deleting the resource group deletes the VM, its disk, and the PostgreSQL data.
> Take a backup first if the data matters.

Back up the database:

```bash
cd ~/formflow
docker compose -f docker-compose.prod.yml exec -T db \
  pg_dump -U formflow formflow > backup-$(date +%F).sql
```

Copy `backup-*.sql` somewhere safe, then delete everything:

```bash
az group delete --name rg-formflow --yes --no-wait
```

What you must recreate later:

- [ ] Resource group, VM, NSG rules (80 → Internet, 22 → Internet or admin IP)
- [ ] SSH key (or reuse the saved `.pem`)
- [ ] Docker + `docker` group on the VM
- [ ] `~/formflow/docker-compose.prod.yml`
- [ ] `~/formflow/.env` with new `POSTGRES_PASSWORD` and `SECRET_KEY`
- [ ] `VM_HOST` secret updated to the new public IP
- [ ] `IMAGE_TAG` matching a tag that exists on Docker Hub
- [ ] Restore data with `psql` if a backup exists

Then repeat [7.2](#72-create-the-vm) onward. The images and the GitHub repository
survive; only the VM is ephemeral.

---

## 10. Operations

```bash
cd ~/formflow

docker compose -f docker-compose.prod.yml ps                 # status
docker compose -f docker-compose.prod.yml logs -f backend    # logs
docker compose -f docker-compose.prod.yml restart backend    # restart one tier
docker compose -f docker-compose.prod.yml pull               # fetch pinned tag
docker compose -f docker-compose.prod.yml up -d              # apply
docker compose -f docker-compose.prod.yml images             # image IDs
```

Health endpoint:

```bash
curl -s http://localhost/api/health
curl -s http://<vm-public-ip>/api/health
```

Disk cleanup (old image tags accumulate after deploys):

```bash
docker image prune -f
docker system df
```

---

## 11. Troubleshooting

| Symptom | Cause | Fix |
|---|---|---|
| CI: `dial tcp <ip>:22: i/o timeout` | NSG blocks 22 for the runner, wrong IP, or VM stopped | Allow 22 from Internet (or use a self-hosted runner), check `VM_HOST`, start the VM |
| CI: `Permission denied (publickey)` | Wrong key, wrong user, or malformed secret | Paste the full private key into `VM_SSH_KEY`, set `VM_USER=azureuser` |
| CI: `Username and password required` at Docker login | `DOCKERHUB_USERNAME`/`DOCKERHUB_TOKEN` missing or stored as environment secrets | Add them as **repository** secrets |
| CI: `unauthorized: incorrect username or password` | Expired/read-only Docker Hub token | Create a new Read & Write token |
| VM: `pull access denied for yourdockerhubusername` | `.env` still has template values | Set the real username and an existing tag; run `docker compose config \| grep image` |
| VM: `permission denied ... /var/run/docker.sock` | User not in `docker` group in this shell | `sudo usermod -aG docker $USER`, then log out/in |
| Backend restarts: `password authentication failed for user ...` | Volume initialized with different Postgres credentials | Keep credentials stable or `docker compose down -v` and recreate |
| Compose: `The "xT4" variable is not set` | `$` inside `.env` value | Regenerate with `openssl rand -hex 32`; avoid `$` or escape as `$$` |
| Frontend container never starts | It waits for `backend: service_healthy` | Fix the backend first: `docker compose logs backend` |
| Public URL fails, `localhost/api/health` works | Port 80 not open in the NSG | `az vm open-port ... --port 80` |
| 500 when editing a form's fields | Old bug: deleting fields that submissions reference | Fixed: the API returns 409; delete submissions first or create a new form |
| `frontend` tag missing on Docker Hub | Build job never ran or failed | Check Actions logs; tags are `sha-<7-char commit>` |

Quick triage order:

1. `ssh` works? → 2. `docker ps` works without sudo? → 3. images exist on Hub?
→ 4. `docker compose config` resolves the right tags? → 5. `curl localhost/api/health`
→ 6. public `curl` → 7. CI secrets.

---

## 12. Security notes

- **Only port 80 is public.** Backend 5000 and PostgreSQL 5432 are never published
  to the host; they communicate on the private Compose network.
- **SSH is key-only, but port 22 is open to `Internet`.** This is required because
  GitHub-hosted runners use changing IP addresses. Trade-offs: no password auth,
  a non-default admin username, and the VM is deleted when not in use. A production
  setup should use Azure Bastion, Just-in-Time access, or a self-hosted runner with
  a restricted NSG. This deviation from the Phase 0 worksheet is documented in
  `docs/incident-report.md`.
- **Secrets never enter Git or images.** `.env` is gitignored; only `.env.example`
  is committed. GitHub Actions secrets hold the Docker Hub token and SSH key at rest.
- **Containers run as non-root where possible** — the backend image creates and
  switches to `appuser`.
- **Passwords are hashed** with Werkzeug; auth uses signed bearer tokens
  (`itsdangerous`), not stored sessions.
- **The app is HTTP, not HTTPS.** The capstone exposes port 80 only; adding TLS
  would require a domain name and a certificate (e.g. Caddy or Let's Encrypt).
- **Tokens live in `localStorage`** on the client. Acceptable for this project;
  a hardened app would consider http-only cookies plus CSRF protection.

---

## 13. Evidence

| Evidence | Location |
|---|---|
| Successful CI/CD run (tests → build → deploy → public health) | [GitHub Actions run 48308405625](https://github.com/Burey-b/formflow/actions/runs/48308405625) |
| CI job/step summary | [`docs/evidence/ci-run.txt`](docs/evidence/ci-run.txt) |
| Immutable image tags | [backend](https://hub.docker.com/r/burey8/formflow-backend/tags) · [frontend](https://hub.docker.com/r/burey8/formflow-frontend/tags) |
| Registry tag snapshot | [`docs/evidence/dockerhub-tags.txt`](docs/evidence/dockerhub-tags.txt) |
| Running containers, ports, release record | [`docs/evidence/deployed-state.txt`](docs/evidence/deployed-state.txt) |
| Public health + root page | [`docs/evidence/public-health.txt`](docs/evidence/public-health.txt) |
| Production end-to-end smoke test | [`docs/evidence/production-smoke.txt`](docs/evidence/production-smoke.txt) |
| Release record written by CI | `~/formflow/release.txt` on the VM (snapshot in `deploy/release.txt`) |
| Tested rollback output | [`docs/evidence/rollback-drill.txt`](docs/evidence/rollback-drill.txt) |
| Incident log with root causes and prevention | [`docs/incident-report.md`](docs/incident-report.md) |
| Browser screenshots | [`docs/screenshots/`](docs/screenshots/) |

Capture a fresh evidence bundle:

```bash
curl -s http://<vm-public-ip>/api/health | tee docs/evidence/health.txt
ssh -i <key> azureuser@<vm-public-ip> \
  'cd ~/formflow && cat release.txt && docker compose -f docker-compose.prod.yml ps' \
  | tee docs/evidence/deployed-state.txt
```

---

## 14. API reference

All authenticated routes expect `Authorization: Bearer <token>`.
Errors are JSON: `{"error": "..."}`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | – | Create an account, returns user + token |
| POST | `/api/auth/login` | – | Log in, returns user + token |
| GET | `/api/auth/me` | yes | Current user |
| POST | `/api/auth/logout` | yes | No-op (client drops the token) |
| GET | `/api/forms` | yes | List the user's forms |
| POST | `/api/forms` | yes | Create a form with fields |
| GET | `/api/forms/<id>` | yes | Form + fields |
| PUT | `/api/forms/<id>` | yes | Update metadata; fields only before submissions exist (409 otherwise) |
| DELETE | `/api/forms/<id>` | yes | Delete form, fields, submissions, answers |
| POST | `/api/forms/<id>/publish` | yes | Make the public link live |
| GET | `/api/forms/<id>/submissions` | yes | Submissions for the owner |
| GET | `/api/submissions/<id>` | yes | One submission with answers |
| DELETE | `/api/submissions/<id>` | yes | Delete one submission |
| GET | `/api/public/forms/<slug>` | – | Published form for respondents |
| POST | `/api/public/forms/<slug>/submit` | – | Submit answers (validates required fields) |
| GET | `/api/health` | – | Liveness + database connectivity |

---

## 15. Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, Tailwind CSS 4, React Router 7, Nginx 1.27 |
| Backend | Python 3.12, Flask 3.1, SQLAlchemy 2, gunicorn 27, pytest |
| Database | PostgreSQL 16 (named Docker volume) |
| Containers | Docker, Docker Compose v2 |
| Registry | Docker Hub, immutable `sha-<commit>` tags |
| CI/CD | GitHub Actions, `docker/build-push-action`, `appleboy/ssh-action` |
| Hosting | Azure Ubuntu 22.04 VM, NSG, Nginx front door |
