# Phase 0 — Design Worksheet

## 1. Tier boundaries

| Tier | What runs inside | Owns persistent data? | Internal port | Public? | Why separate |
|---|---|---|---|---|---|
| Frontend | Nginx serving the compiled React build; reverse-proxies `/api/*` | No | 80 | Yes, via host port 80 | Only safe public entry point; holds no database credentials; UI can be released independently |
| Backend | Flask API served by a production WSGI server; auth, validation, business rules, database access | No | 5000 | No | Stateless application layer; sole holder of database credentials; centralizes security controls; independently deployable and scalable |
| Database | PostgreSQL server and data files | Yes | 5432 | No | Stateful; requires a named volume and backups; only the backend may connect; independent lifecycle |

The frontend must never reach PostgreSQL directly. The backend is the only service with database credentials. The database is never published to the host.

## 2. Versioning and tagging strategy

Images are tagged immutably using the Git commit SHA:

- Frontend: `<dockerhub-user>/formflow-frontend:sha-<commit-sha>`
- Backend: `<dockerhub-user>/formflow-backend:sha-<commit-sha>`

A semantic version may be added as an additional human-readable tag, but production deployment always references the commit-based tag. `latest` is never used as the deployment reference. Tags are never reused for a different commit.

The live version is recorded in `deploy/release.txt` on the VM, containing:

- frontend and backend image tags,
- the full commit SHA,
- deployment timestamp,
- GitHub Actions run identifier,
- the person or automation that deployed.

The running containers are also verified with `docker compose images` or `docker compose ps`. The backend exposes `/api/health` with version and database connectivity information.

## 3. Rollback procedure

1. Detect the failure.
2. Identify the currently deployed tag from the release record and running containers.
3. Select the previous known-good tag from release history.
4. Update the deployment configuration to reference that exact tag.
5. Pull the exact image from Docker Hub.
6. Recreate the affected container or stack.
7. Verify the health endpoint and public URL.
8. Record the rollback in the release log.
9. Preserve the failed image for investigation.

Database migrations must be backward-compatible where possible. A backup is taken before risky schema changes.

## 4. Secrets handling

| Secret | Location | Committed? |
|---|---|---|
| PostgreSQL password | Local `.env`; VM deployment `.env` | No |
| Flask secret key | Local `.env`; VM deployment `.env` | No |
| Docker Hub token | GitHub Actions Secrets | No |
| SSH private key | Local machine and GitHub Actions Secrets | No |
| VM host and deploy user | GitHub Actions Secrets/Variables | No |
| `.env.example` placeholders | Repository root | Yes |

No secret is placed in a Dockerfile, Compose file, image, or Git repository. Runtime secrets are injected through environment variables or Docker secrets. CI logs must not print secret values.

## 5. Deployment topology

- Ubuntu LTS VM.
- Public application URL: `http://<PUBLIC_IP>/`.
- Only TCP port 80 is public.
- SSH port 22 is restricted to the administrator’s IP.
- Backend port 5000 and PostgreSQL port 5432 are not published.
- The frontend Nginx container is the only service that publishes a host port.

## 6. Evidence plan

- GitHub Actions successful deployment run.
- Docker Hub repositories showing immutable tags.
- Running containers on the VM with deployed image tags.
- Public application and health endpoint working.
- Rollback before/after evidence.
- Incident report with logs and screenshots.