# Incident Report — FormFlow Deployment

**Project:** FormFlow — Dockerized three-tier app with CI/CD to an Azure Ubuntu VM
**Period covered:** 2026-12-07 → 2026-12-09
**Author:** Burey-b (solo)
**Environment:** Windows 11 + Docker Desktop; Azure Ubuntu 22.04 VM; Docker Hub; GitHub Actions

## Summary

| # | Incident | Severity | Status |
|---|---|---|---|
| 1 | Azure VM size unavailable (`NotAvailableForSubscription`) | High | Resolved |
| 2 | SSH key not found / `Permission denied (publickey)` | High | Resolved |
| 3 | `pull access denied for yourdockerhubusername` on the VM | High | Resolved |
| 4 | Docker Hub repositories existed with **zero tags** | Critical | Resolved |
| 5 | Backend crash-loop: `password authentication failed for user "ibrahim"` | High | Resolved |
| 6 | GitHub Actions deploy: `dial tcp ...:22: i/o timeout` | Critical | Resolved |
| 7 | `SECRET_KEY` silently truncated by Compose (`$` interpolation) | Medium | Resolved |
| 8 | `permission denied ... /var/run/docker.sock` on the VM | Medium | Resolved |
| 9 | Docker Hub secrets missing → CI login failure | Critical | Resolved |

---

## Incident 1 — Azure VM size unavailable

**Date:** 2026-12-07
**Symptom:** `az vm create` failed with `NotAvailableForSubscription` in East US.

**Evidence:**

```text
The requested VM size 'Standard_B1s' is not available in the current region/subscription.
```

**Root cause:** The chosen size/region combination was not offered to this subscription.

**Resolution:** Retried with a different size/region available to the subscription and queried availability before creating.

**Prevention:** Check `az vm list-skus --location <region> --size <size>` before creating; keep a fallback size and region in the runbook.

---

## Incident 2 — SSH key not found / permission denied

**Date:** 2026-12-07
**Symptom:**

```text
Warning: Identity file /home/azureuser/Downloads/formflow_key.pem not accessible: No such file or directory.
azureuser@<ip>: Permission denied (publickey).
```

**Root cause:** A Linux path (`/home/azureuser/...`) was passed to `-i` from **Git Bash on Windows**, where the key actually lived under `C:\Users\<user>\Downloads\`. Additionally, Windows/Git Bash permissions can make SSH reject a key.

**Resolution:** Used the Git Bash form `/c/Users/<user>/Downloads/formflow_key.pem`, ran `chmod 600` on the key, and connected with the correct admin username.

**Prevention:** Document the exact key path per OS; keep the key in `~/.ssh`; verify with `ssh -v` when it fails.

---

## Incident 3 — `pull access denied for yourdockerhubusername`

**Date:** 2026-12-08
**Symptom:** On the VM:

```text
✘ Image yourdockerhubusername/formflow-backend:dev
Error response from daemon: pull access denied ... repository does not exist or may require 'docker login'
```

**Root cause:** The VM `.env` still contained the **template** values from `deploy/.env.example` (`DOCKERHUB_USERNAME=yourdockerhubusername`, `IMAGE_TAG=dev`). Compose substitutes `${...}` from `.env`, so it requested a non-existent repository.

**Resolution:** Set the real lowercase username and an existing SHA tag, then verified substitution:

```bash
docker compose -f docker-compose.prod.yml config | grep image
```

**Prevention:** Always run the `config | grep image` check before `pull`; never copy `.env.example` without editing it.

---

## Incident 4 — Docker Hub repositories with zero tags

**Date:** 2026-12-09
**Symptom:** The VM had nothing to pull and `release.txt` did not exist.

**Evidence:** The Docker Hub API returned no repositories for the account, and the tag query returned `object not found`:

```text
count: 0
tags: []  object not found
```

**Root cause:** The images had never actually been pushed. Local builds existed at an earlier commit, but the local Docker images/containers were later pruned, so a push failed with `tag does not exist`. No CI run had successfully executed `build-and-push` either.

**Resolution:** Rebuilt both images from the current commit and pushed them:

```bash
docker compose build
docker push burey8/formflow-backend:sha-546e81b
docker push burey8/formflow-frontend:sha-546e81b
```

Verified via the Hub API that both repositories exist, are public, and carry the `sha-546e81b` tag.

**Prevention:** Treat "pushed" as unproven until `docker images` + the Hub tag list confirm the exact tag; make the CI `build-and-push` job the only source of production images.

---

## Incident 5 — Backend crash-loop after changing `POSTGRES_USER`

**Date:** 2026-12-09
**Symptom:** The frontend never started; the backend restarted continuously.

**Evidence (backend logs):**

```text
FATAL:  password authentication failed for user "ibrahim"
(psycopg.OperationalError) connection failed: ... port 5432 failed: FATAL: password authentication failed for user "ibrahim"
Worker (pid:8) exited with code 3.
```

Role check inside the database container:

```text
formflow  → current_user: formflow   (exists)
ibrahim   → FATAL: role "ibrahim" does not exist
```

**Root cause:** PostgreSQL applies `POSTGRES_USER` / `POSTGRES_PASSWORD` **only when initializing an empty data directory**. The named volume had been created earlier with `POSTGRES_USER=formflow`; `.env` was later changed to `ibrahim`, but the existing volume kept the old role. The backend could never authenticate, and the frontend's `depends_on: backend: service_healthy` kept it from starting.

**Resolution:** Recreated the local stack with a matching configuration:

```bash
docker compose down -v          # removed the stale volume (local test data only)
# .env: POSTGRES_USER=formflow, fresh SECRET_KEY, IMAGE_TAG=sha-546e81b
docker compose up -d --build
```

All three services became healthy and `/api/health` returned `database: connected`.

**Prevention:** Never change `POSTGRES_USER`/`POSTGRES_PASSWORD` on an initialized volume; either keep credentials stable or recreate the volume. Read service logs (`docker compose logs backend`) before assuming application code is broken.

---

## Incident 6 — GitHub Actions deploy times out on port 22

**Date:** 2026-12-09
**Symptom:**

```text
Drone SSH version 1.8.1
2026/12/09 00:22:38 dial tcp <ip>:22: i/o timeout
Error: Process completed with exit code 1.
```

**Root cause:** The NSG inbound rule for TCP 22 restricted the source to the administrator's home IP. GitHub-hosted runners use different, changing IP addresses, so their packets were dropped before SSH. The failure is `i/o timeout` (network) rather than `Permission denied (publickey)` (authentication).

**Resolution:** Changed the SSH rule to source `Internet` (`*`) and kept key-only authentication. Also verified the `VM_HOST` secret matched the VM's current public IP.

**Prevention:** Before running CI, test SSH from a network different from the admin's (e.g. phone hotspot). If 22 must stay restricted, drop the CI deploy job and deploy manually.

**Trade-off accepted:** Port 22 is exposed to the internet. Mitigations: no password authentication, non-default admin username, and the VM is deleted when not in use. A production system would use Azure Bastion, Just-In-Time access, or a self-hosted runner instead.

---

## Incident 7 — `SECRET_KEY` truncated by Compose interpolation

**Date:** 2026-12-09
**Symptom:** Every Compose command printed:

```text
level=warning msg="The \"xT4\" variable is not set. Defaulting to a blank string."
```

**Root cause:** The `SECRET_KEY` value contained a `$` (e.g. `...$xT4...`). Compose performs variable interpolation on `.env` values, so `$xT4` was treated as an unset variable and replaced with an empty string, silently changing the signing key.

**Resolution:** Regenerated the key with `openssl rand -hex 32` (hex only, no `$`) and updated `.env`. The warning disappeared.

**Prevention:** Generate secrets as hex or base64 without `$`; if a literal `$` is required, escape it as `$$` or wrap the value in single quotes.

---

## Incident 8 — Docker socket permission denied on the VM

**Date:** 2026-12-09
**Symptom:**

```text
permission denied while trying to connect to the Docker API at unix:///var/run/docker.sock
```

**Root cause:** The SSH user was not in the `docker` group in the current shell. `newgrp docker` only affects the shell in which it runs; a reconnect starts a session without the new group until group membership is refreshed.

**Resolution:** Ran `sudo usermod -aG docker "$USER"`, then `newgrp docker` (or logged out and back in), and confirmed with `docker ps`.

**Prevention:** Add the group immediately after installing Docker and start a fresh session before running Compose.

---

## Incident 9 — Docker Hub secrets missing from the repository

**Date:** 2026-12-09
**Symptom:** The workflow failed in the build job before any image was built:

```text
JOB: Build and push images | failure
   - 4 Log in to Docker Hub -> failure
   - 5 Build and push backend -> skipped
JOB: Deploy to VM | skipped
```

**Evidence:** Listing the repository secrets with the GitHub API returned only the
VM secrets:

```text
repo secrets: ['VM_HOST', 'VM_SSH_KEY', 'VM_USER']
```

`DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` were absent. An earlier run on 2026-12-07
had completed the build-and-push job successfully, so the secrets had existed and
were removed during a later cleanup.

**Root cause:** The two Docker Hub secrets were missing from **repository** scope.
The build job does not declare an `environment:`, so secrets stored only in the
`production` environment would also be invisible to it.

**Resolution:** Re-created both as repository secrets, then pushed a change that
triggered the pipeline. Run
[48306599913](https://github.com/Burey-b/formflow/actions/runs/48306599913) passed
tests, build/push, SSH deploy, and the public health check.

**Prevention:** Keep a written secret inventory; store CI credentials at repository
scope unless a job explicitly uses an environment; run `workflow_dispatch` after any
secrets cleanup and confirm all jobs are green.

---

## Code defects found and fixed during hardening

| Defect | Impact | Fix |
|---|---|---|
| `PUT /api/forms/<id>` deleted `form_fields` rows even when `submission_answers` referenced them | SQLite ignored it, but PostgreSQL raised a foreign-key violation → HTTP 500; old answers would also lose their labels | The API now returns **409** when fields are changed after submissions exist. Title/description/publish remain editable. Covered by `backend/tests/test_smoke.py` |
| Workflow-level `IMAGE_TAG` used the full 40-char SHA while the steps wrote a 7-char tag | Two competing tag values; risk of pushing/deploying an unexpected reference | Removed the workflow-level value so the resolved short tag is the only source |
| No automated test gate before deploy | A broken build could reach the VM | Added a pytest smoke test and a `test` job that `build-and-push` depends on |
| `deploy/release.txt` had a typo (`burey8>`), and `deploy/.env.example` was easy to copy unchanged | Confusing release record / placeholder pulls | Fixed the typo; the README documents `docker compose config \| grep image` as a mandatory check |

---

## Lessons learned

1. **`i/o timeout` ≠ authentication failure.** Timeout means packets never arrived (NSG, wrong IP, VM off); `publickey` means SSH was reached but the key was rejected.
2. **Docker Compose `.env` is code.** Placeholders and `$` characters are real failure modes; validate with `docker compose config`.
3. **A database volume is stateful.** Environment variables for Postgres only take effect on first initialization.
4. **"Pushed" must be verified at the registry**, not assumed from a successful local build.
5. **Test each layer independently** before adding the next: SSH works → Docker works → images exist → Compose resolves → health is OK → then CI.

## Preventive checklist (used for the rebuild)

- [ ] `az vm list-skus` check before creating the VM.
- [ ] SSH tested from a second network before running CI.
- [ ] `docker compose config | grep image` before every `pull`.
- [ ] Registry tag verified via the Hub API before deploying.
- [ ] No `$` in `.env` secrets, or escaped/quoted.
- [ ] Postgres credentials kept stable, or the volume recreated deliberately.
- [ ] `docker ps` succeeds without `sudo` before deploying.
- [ ] Health endpoint checked locally, then publicly.
- [ ] `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` exist at **repository** scope.
- [ ] `pytest -q` passes before the image is built.
- [ ] `VM_HOST` matches the current public IP after any VM recreation.
- [ ] A rollback to the previous tag has been exercised and recorded.
