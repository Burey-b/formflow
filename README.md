# FormFlow — Dockerized 3-Tier App with Full CI/CD

Capstone submission for the **Cloud & DevOps Bootcamp — Dockerized 3-Tier App with Full CI/CD**
(compulsory group project).

FormFlow is a form builder SaaS: users create forms, publish them, and collect responses
through a public link. The app is split into three tiers, containerized with Docker,
shipped through Docker Hub with immutable commit tags, and deployed to an Azure Ubuntu VM
by GitHub Actions over SSH.

| | |
|---|---|
| **Live application** | <http://172.171.240.102/> (port 80 only) |
| **Health endpoint** | <http://172.171.240.102/api/health> |
| **Public form example** | `http://172.171.240.102/f/<slug>` |
| **Repository** | <https://github.com/Burey-b/formflow> |
| **CI/CD** | [Build, Push, and Deploy](https://github.com/Burey-b/formflow/actions) — last green deploy: [run 48308405625](https://github.com/Burey-b/formflow/actions/runs/48308405625) |
| **Images** | [formflow-backend](https://hub.docker.com/r/burey8/formflow-backend/tags) · [formflow-frontend](https://hub.docker.com/r/burey8/formflow-frontend/tags) |
| **Live version** | `sha-9d61853` (see `deploy/release.txt` and `~/formflow/release.txt` on the VM) |

> The VM is deleted after grading to stop Azure billing. The repository, Docker Hub
> images, and pipeline survive; **[DEPLOYMENT.md](DEPLOYMENT.md) §7** rebuilds the whole
> environment from zero in about 15 minutes.

---

## Deliverables checklist

The brief requires four specific deliverables. Each is listed below with where it lives
and how it can be verified.

| # | Deliverable (from the brief) | Where | Status |
|---|---|---|---|
| 1 | **Dockerfiles, `docker-compose.yml`, GitHub Actions workflow** | [`backend/Dockerfile`](backend/Dockerfile), [`frontend/Dockerfile`](frontend/Dockerfile), [`docker-compose.yml`](docker-compose.yml), [`deploy/docker-compose.prod.yml`](deploy/docker-compose.prod.yml), [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) | ✅ Complete |
| 2 | **Completed worksheet** — tier boundaries, tagging strategy, secrets plan | [`docs/phase0-design-worksheet.md`](docs/phase0-design-worksheet.md) | ✅ Complete (divergences noted) |
| 3 | **Screenshots/logs of a successful deploy and of a completed rollback** | [Screenshots](#3-screenshots--logs) · [`docs/evidence/`](docs/evidence/) | ✅ Complete |
| 4 | **Incident report** — 5-part format | [`docs/incident-report.md`](docs/incident-report.md) | ✅ Complete |

Supporting documentation:

- [`DEPLOYMENT.md`](DEPLOYMENT.md) — full rebuild manual, operations, troubleshooting, teardown.
- [`docs/evidence/`](docs/evidence/) — CI, registry, deployed-state, health, smoke-test, and rollback logs.

---

## 1. Dockerfiles, Compose files, and pipeline

### 1.1 Images

| Image | Dockerfile | Base | Notes |
|---|---|---|---|
| `burey8/formflow-frontend` | [`frontend/Dockerfile`](frontend/Dockerfile) | `node:20-alpine` → `nginx:1.27-alpine` | Multi-stage: Vite build, then Nginx serves the SPA and proxies `/api/` |
| `burey8/formflow-backend` | [`backend/Dockerfile`](backend/Dockerfile) | `python:3.12-slim` | gunicorn, non-root `appuser`, DB wait on startup |
| `postgres:16-alpine` | — | official | Stateful tier, named volume `postgres_data` |

### 1.2 Compose

| File | Purpose |
|---|---|
| [`docker-compose.yml`](docker-compose.yml) | Local development stack: builds images from source, publishes only `80:80` |
| [`deploy/docker-compose.prod.yml`](deploy/docker-compose.prod.yml) | Production stack on the VM: pull-only pinned images, no `build:` |

Separation of duties enforced by the compose files:

- Only the frontend publishes a host port (`80:80`). **Ports 5000 and 5432 are never published.**
- `backend` and `db` communicate only on the private Compose network.
- The frontend Nginx config ([`frontend/nginx.conf`](frontend/nginx.conf)) serves the SPA
  with history fallback and reverse-proxies `/api/` to `backend:5000`.

### 1.3 Pipeline

[`.github/workflows/deploy.yml`](.github/workflows/deploy.yml) runs on every push to
`main` (docs-only changes such as `docs/**`, `**/*.md`, and `deploy/release.txt` are
ignored) and can be started manually with `workflow_dispatch`.

```
test ──► build-and-push ──► deploy ──► verify public health
 │            │                │
 │            │                └─ SSH: write IMAGE_TAG, pull, up -d, prune, curl localhost/api/health
 │            └─ docker/build-push-action for backend + frontend, tag sha-<7-char commit>
 └─ pytest smoke test against SQLite (gate: build cannot start if tests fail)
```

| Job | What it does | Gate |
|---|---|---|
| **test** | Installs `backend/requirements.txt`, runs `pytest -q` | Must pass before build |
| **build-and-push** | Logs in to Docker Hub; pushes `sha-<commit>` tags for both images | Must push both images |
| **deploy** | SSH to the VM, updates `~/formflow/.env`, pulls the pinned tag, recreates the stack, prunes old images, writes `release.txt`, curls local health | Must return HTTP 200 |
| **verify** | Curls `http://$VM_HOST/api/health` from the GitHub runner | Proves public reachability |

The VM **never builds images**. It only pulls immutable `sha-<commit>` tags, which is what
makes a rollback a one-line change instead of a rebuild.

**Last verified run:** [48308405625](https://github.com/Burey-b/formflow/actions/runs/48308405625)
— all jobs green; step-by-step log in [`docs/evidence/ci-run.txt`](docs/evidence/ci-run.txt).

---

## 2. Completed Phase 0 worksheet

Full document: [`docs/phase0-design-worksheet.md`](docs/phase0-design-worksheet.md).

### 2.1 Tier boundaries

| Tier | Contains | Public? | Why separate |
|---|---|---|---|
| **Frontend** | Nginx + compiled React (Vite) build; reverse-proxies `/api/*` | Yes, port 80 | Only public entry point; holds no DB credentials; releasable independently |
| **Backend** | Flask API under gunicorn; auth, validation, business rules, DB access | No, 5000 internal | Stateless application layer; sole holder of DB credentials |
| **Database** | PostgreSQL 16 + named volume | No, 5432 internal | Stateful; needs a volume and backups; independent lifecycle |

The browser never talks to the backend or the database directly.

### 2.2 Versioning and tagging strategy

- Every image is tagged with the short Git commit: `burey8/formflow-{frontend,backend}:sha-<7-char-commit>`.
- **`latest` is never pushed and never deployed.** Tags are immutable and never reused.
- The live version is recorded in `~/formflow/release.txt` on the VM and snapshotted to
  [`deploy/release.txt`](deploy/release.txt): image tags, full commit SHA, timestamp,
  workflow run URL, and who deployed.
- "What is running right now" is answerable three ways: `release.txt`,
  `docker compose ps`, and the running image IDs.

Example release record:

```text
deployed_at=2026-12-09T13:06:22Z
commit_sha=9d6185338818d665385081da262396bb80e6e8f8
image_tag=sha-9d61853
frontend_image=burey8/formflow-frontend:sha-9d61853
backend_image=burey8/formflow-backend:sha-9d61853
deployed_by=github-actions
workflow_run=https://github.com/Burey-b/formflow/actions/runs/48308405625
```

### 2.3 Secrets plan

| Secret | Lives in | Committed? |
|---|---|---|
| `POSTGRES_PASSWORD` | local `.env`, VM `~/formflow/.env` | ❌ |
| `SECRET_KEY` | local `.env`, VM `~/formflow/.env` | ❌ |
| `DOCKERHUB_TOKEN` | GitHub Actions **repository** secret | ❌ |
| `VM_SSH_KEY` | GitHub Actions **repository** secret | ❌ |
| `VM_HOST`, `VM_USER` | GitHub Actions **repository** secrets | ❌ |
| `DOCKERHUB_USERNAME` | GitHub Actions **repository** secret | ❌ |
| Placeholders | [`.env.example`](.env.example), [`deploy/.env.example`](deploy/.env.example) | ✅ (placeholders only) |

No secret is hardcoded in a Dockerfile, Compose file, image, or committed to Git.
`.env` is gitignored; the CI log never prints secret values.

### 2.4 Build divergences from the worksheet

The brief asks for a one-line note wherever the build differs from the design. Two
divergences, both deliberate:

1. **SSH source is `Internet`, not the administrator's IP.** GitHub-hosted runners have
   changing IP addresses, so a fixed admin-IP rule makes CI deploys impossible. Key-only
   authentication is enforced and the VM is destroyed after grading. See Incident 6 in the
   incident report and [Security notes](#security-notes) below.
2. **`/api/health` reports `status`, `service`, and `database`, but not a version string.**
   The exact deployed version is exposed via `release.txt` and the container image tags
   instead. This is sufficient to answer the client's "what version is running" requirement
   without baking build metadata into the app image.

---

## 3. Screenshots / logs

All screenshots live in [`docs/screenshots/`](docs/screenshots/). Logs live in
[`docs/evidence/`](docs/evidence/).

### 3.1 Successful deployment

**Pipeline — tests, build, push, deploy, public health all green**

![Successful GitHub Actions run](docs/screenshots/pre-succ-cicd.png)

![GitHub Actions jobs green](docs/screenshots/pre-succ-gitaction.png)

**Docker Hub — immutable `sha-*` tags (no `latest`)**

![Docker Hub tags](docs/screenshots/per-push-dochub.png)

**VM — pull the pinned tag, start the stack, verify containers**

![docker compose pull](docs/screenshots/per-docker-compose-pull.png)

![docker compose up -d](docs/screenshots/per-vm-docker-compose-up-d.png)

![docker compose ps](docs/screenshots/per-dock-com-ps.png)

**Network — NSG rules, public IP, port 80 only**

![NSG rules for 80 and 22](docs/screenshots/pre-nsg.png)

![VM public IP](docs/screenshots/per-pubip.png)

**The running application**

![Public health endpoint](docs/screenshots/per-web-health.png)

![FormFlow frontend](docs/screenshots/per-frontend.png)

**Local verification before deploying**

![Local compose stack test](docs/screenshots/per-local-tes.png)

**Repository and secrets setup**

![Repository layout](docs/screenshots/per-doc-repo.png)

![Five repository secrets](docs/screenshots/per-github-5secret.png)

### 3.2 Completed rollback

The rollback was performed on the live VM and screenshotted while rolled back, then
rolled forward again.

| Step | Screenshot |
|---|---|
| Before / during the rollback to `sha-317103f` | [`per-rollback.png`](docs/screenshots/per-rollback.png) |
| Full drill output with image IDs and timestamps | [`per-rollbackdrill.png`](docs/screenshots/per-rollbackdrill.png) |
| Production restored to `sha-9d61853` | [`per-rollresotred.png`](docs/screenshots/per-rollresotred.png) |

Machine-readable transcript: [`docs/evidence/rollback-drill.txt`](docs/evidence/rollback-drill.txt).
It records the tag before, the pull/recreate, health checks, the new image IDs, and the
roll-forward — `sha-9d61853 → sha-317103f → sha-9d61853`.

### 3.3 Log evidence

| File | Contents |
|---|---|
| [`docs/evidence/ci-run.txt`](docs/evidence/ci-run.txt) | Every job and step of the successful run, with conclusions |
| [`docs/evidence/dockerhub-tags.txt`](docs/evidence/dockerhub-tags.txt) | Registry tags for both images |
| [`docs/evidence/deployed-state.txt`](docs/evidence/deployed-state.txt) | `release.txt`, `compose ps`, health, listening ports |
| [`docs/evidence/public-health.txt`](docs/evidence/public-health.txt) | Public `curl` of `/api/health` and `/` |
| [`docs/evidence/production-smoke.txt`](docs/evidence/production-smoke.txt) | Live end-to-end API test (register → create → publish → submit → 400 → 409 → delete) |
| [`docs/evidence/rollback-drill.txt`](docs/evidence/rollback-drill.txt) | Rollback transcript with image-ID comparison |

---

## 4. Incident report

Full report: [`docs/incident-report.md`](docs/incident-report.md). Each incident follows
the required structure: **symptom → investigation trail → root cause → fix with
before/after proof → design reflection**.

| # | Incident | Severity |
|---|---|---|
| 1 | Azure VM size unavailable in the chosen region | Low |
| 2 | SSH key not found / `Permission denied (publickey)` | Medium |
| 3 | `pull access denied for yourdockerhubusername` (placeholder `.env`) | Medium |
| 4 | Docker Hub repositories created with zero tags | Medium |
| 5 | Backend crash-loop after changing `POSTGRES_USER` on an existing volume | High |
| 6 | GitHub Actions deploy times out on port 22 (NSG restricted to admin IP) | High |
| 7 | `SECRET_KEY` silently truncated by Compose `$` interpolation | Medium |
| 8 | `permission denied ... /var/run/docker.sock` on the VM | Medium |
| 9 | Docker Hub secrets missing from the repository → CI login failure | Critical |

The report also documents code defects found during hardening, including the PostgreSQL
foreign-key failure when editing a form's fields after submissions existed — now guarded
with an HTTP **409** and covered by `backend/tests/test_smoke.py`.

---

## Architecture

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

| Tier | Technology | Port | Public |
|---|---|---|---|
| Frontend | React 19, Vite, Tailwind CSS 4, Nginx 1.27 | 80 | Yes |
| Backend | Python 3.12, Flask 3.1, SQLAlchemy 2, gunicorn 27 | 5000 | No |
| Database | PostgreSQL 16 + named Docker volume | 5432 | No |

---

## Rollback procedure (tested)

Rollback is a tag change plus a pull — never a rebuild:

```bash
ssh -i <key> azureuser@<vm-public-ip>
cd ~/formflow

grep IMAGE_TAG .env                                  # confirm the current tag
sed -i 's/^IMAGE_TAG=.*/IMAGE_TAG=sha-<previous>/' .env
docker compose -f docker-compose.prod.yml pull       # fetch the exact old image
docker compose -f docker-compose.prod.yml up -d      # recreate only what changed
curl -s http://localhost/api/health                  # must return 200
docker compose -f docker-compose.prod.yml ps         # image tags must match
```

The full procedure, including roll-forward and the CI alternative (re-run an older
successful workflow), is in [DEPLOYMENT.md §8](DEPLOYMENT.md#8-rollback).

---

## Run locally

```bash
git clone https://github.com/Burey-b/formflow.git
cd formflow
cp .env.example .env          # set SECRET_KEY, POSTGRES_PASSWORD, IMAGE_TAG=sha-localdev
docker compose up -d --build
curl -s http://localhost/api/health
```

Expected:

```json
{"database":"connected","service":"formflow-backend","status":"ok"}
```

Then open <http://localhost/>, register, create a form, publish it, and submit through the
generated `/f/<slug>` link.

Backend tests:

```bash
cd backend
pytest -q        # 1 passed
```

> **Never put `$` in `SECRET_KEY`.** Compose interpolates `.env` values and will truncate
> the key (Incident 7). Generate one with `openssl rand -hex 32`.

More detail: [DEPLOYMENT.md §4–5](DEPLOYMENT.md#4-run-locally-with-docker).

---

## Security notes

- **Only port 80 is public.** Backend 5000 and PostgreSQL 5432 are never published to the host.
- **SSH is key-only, but port 22 is open to `Internet`** because GitHub-hosted runners need
  it. A hardened production setup would use Azure Bastion, Just-in-Time access, or a
  self-hosted runner with a restricted NSG. This is the documented divergence from the
  worksheet (Incident 6).
- **Secrets never enter Git or images.** `.env` is gitignored; GitHub Actions holds the
  Docker Hub token and SSH key at rest.
- **The backend runs as a non-root user** (`appuser`) inside its container.
- **Passwords are hashed** with Werkzeug; auth uses signed bearer tokens (`itsdangerous`).
- **The app is HTTP, not HTTPS**, because only port 80 is exposed and no domain/certificate
  was provisioned. TLS would be the next step (Caddy or Let's Encrypt).
- **Tokens are stored in `localStorage`** on the client — acceptable for this project, but a
  hardened app would use http-only cookies with CSRF protection.

---

## Reproduce / rebuild / teardown

The complete step-by-step rebuild manual is **[DEPLOYMENT.md](DEPLOYMENT.md)**:

- §7 — create the VM, open ports, install Docker, configure `.env`, set GitHub secrets, deploy
- §8 — tested rollback and roll-forward
- §9 — teardown and rebuild checklist
- §10 — day-2 operations
- §11 — troubleshooting table (every incident in the report maps to a row)

Teardown (stops billing, preserves the repo and images):

```bash
az group delete --name rg-formflow --yes --no-wait
```

---

## Repository layout

```
backend/          Flask API, models, routes, tests, Dockerfile
frontend/         React + Vite + Tailwind, nginx.conf, Dockerfile
deploy/           production compose file, VM env template, release record
docs/             worksheet, incident report, evidence, screenshots
.github/          GitHub Actions workflow
docker-compose.yml
.env.example
DEPLOYMENT.md     full operations and rebuild manual
```

---

## API reference

All authenticated routes expect `Authorization: Bearer <token>`. Errors are JSON:
`{"error": "..."}`.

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

## Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 8, Tailwind CSS 4, React Router 7, Nginx 1.27 |
| Backend | Python 3.12, Flask 3.1, SQLAlchemy 2, gunicorn 27, pytest |
| Database | PostgreSQL 16 (named Docker volume) |
| Containers | Docker, Docker Compose v2 |
| Registry | Docker Hub, immutable `sha-<commit>` tags |
| CI/CD | GitHub Actions, `docker/build-push-action`, `appleboy/ssh-action` |
| Hosting | Azure Ubuntu 22.04 VM, NSG, Nginx front door |
