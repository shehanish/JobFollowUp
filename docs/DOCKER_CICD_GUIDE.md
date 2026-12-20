# Followup — Docker & CI/CD Step-by-Step Guide

A hands-on roadmap for containerizing **Followup**, automating builds and security checks with **GitHub Actions**, publishing images to **GitHub Container Registry (GHCR)**, and deploying to the cloud. Designed as both a practical implementation checklist and study material for a **Junior Cloud Engineer** interview (e.g., STACKIT / Schwarz Digits).

---

## Target Architecture

```text
Developer pushes code / opens PR
            │
            ▼
   GitHub Actions (CI)
   ├── npm ci + prisma generate
   ├── npm run lint + npx tsc --noEmit
   ├── docker build (multi-stage image)
   └── Trivy security scan (CVEs)
            │
            │ (on merge to main)
            ▼
   GitHub Actions (CD)
   ├── Push image → ghcr.io/<user>/jobfollowup:<git-sha> & :latest
   └── Trigger deploy on cloud host
            │
            ▼
   Running Container (Stateless App Tier)
   ├── Next.js standalone server (non-root user, port 3000)
   ├── Healthcheck → GET /api/health
   ├── Runtime secrets injected via env vars (never baked into image)
   └── Connects to PostgreSQL (Neon in prod / Postgres container locally)
```

---

## Progress Tracker

- [ ] **Phase 0:** Prerequisites & local Docker check
- [ ] **Phase 1:** Prepare Next.js app for containers (`standalone` + `/api/health`)
- [ ] **Phase 2:** Multi-stage `Dockerfile` & `.dockerignore`
- [ ] **Phase 3:** Local stack with `docker-compose.yml` (App + PostgreSQL)
- [ ] **Phase 4:** CI pipeline with GitHub Actions (lint, typecheck, build, Trivy scan)
- [ ] **Phase 5:** CD pipeline (push to GHCR + automated cloud deploy)
- [ ] **Phase 6 (Bonus):** Kubernetes manifests (`Deployment`, `Service`, probes)

---

## Phase 0: Prerequisites

Before starting Phase 1, verify your local tooling:

1. **Docker runtime on Mac:** Install [Docker Desktop](https://www.docker.com/products/docker-desktop/) (or Colima / OrbStack).
   ```bash
   docker --version
   docker compose version
   ```
2. **GitHub repository:** `shehanish/JobFollowUp` (`main` branch).
3. **Production database:** Neon Postgres (already linked) for cloud deployments; we will run a local Postgres container in Docker Compose for offline/local testing.

---

## Phase 1: Prepare the App for Containers

### 1.1 Enable Next.js `standalone` output
In `next.config.ts`, add:
```ts
output: "standalone",
```
**Why:** Standard `next start` requires the full `node_modules` folder (~500 MB–1 GB). `standalone` traces only the files needed at runtime and emits a compact self-contained server in `.next/standalone`, shrinking the final Docker image dramatically.

### 1.2 Add a Healthcheck endpoint (`src/app/api/health/route.ts`)
Create `GET /api/health` that returns HTTP `200` when the app (and optionally Postgres via `SELECT 1`) is healthy, or `503` if the database is unreachable.

**Why:** Container orchestrators (Docker, Kubernetes / SKE, Render, Fly.io) rely on health endpoints for:
- **Liveness checks:** Restart a crashed/hung container.
- **Readiness checks:** Only route traffic once the app is ready and can reach Postgres (enables zero-downtime rollouts).

### 1.3 Keep secrets strictly at runtime (12-Factor App)
- Never copy `.env` into a Docker image.
- Pass `DATABASE_URL`, `AUTH_SECRET`, `AUTH_GOOGLE_ID`, `AUTH_GOOGLE_SECRET`, and `AUTH_URL` at container runtime.
- Ensure `src/lib/prisma.ts` does not crash at `next build` time if `DATABASE_URL` isn't present during image build.

---

## Phase 2: Multi-Stage `Dockerfile` & `.dockerignore`

### 2.1 Create `.dockerignore`
Exclude local/sensitive files from the Docker build context:
- `node_modules`, `.next`, `.git`
- `.env`, `.env.*`, `.neon`
- `prisma/*.db*`, `coverage`, `README.md`, `docs`

**Why:** Faster builds, better layer caching, and zero chance of accidentally baking `.env` secrets into image layers.

### 2.2 Create a 3-stage `Dockerfile`
1. **`deps` stage (`node:22-alpine`):** Copy `package.json` and `package-lock.json`, run `npm ci`. Cached unless dependencies change.
2. **`builder` stage:** Copy source + `prisma/`, run `npx prisma generate` and `npm run build`.
3. **`runner` stage (`node:22-alpine`):**
   - Create a dedicated **non-root user** (`nextjs:nodejs`, UID 1001).
   - Copy only `.next/standalone`, `.next/static`, `public/`, and `prisma/` (if running migrations).
   - Expose port `3000`, define `HEALTHCHECK` calling `http://localhost:3000/api/health`.
   - Start the server as `USER nextjs`.

### 2.3 Practice commands (Phase 2)
```bash
# Build the image locally
docker build -t followup:local .

# Check image size and layers
docker images followup:local
docker history followup:local

# Run the container with runtime env file
docker run --rm -p 3000:3000 --env-file .env followup:local

# Verify healthcheck and logs
docker ps
docker logs <container-id>
```

---

## Phase 3: Local Full-Stack with `docker-compose.yml`

Run the entire stack (Next.js app + PostgreSQL) with a single command.

### What `docker-compose.yml` will define
- **`db` service (`postgres:16-alpine`):**
  - Named volume (`pgdata`) so data survives container restarts.
  - `healthcheck` using `pg_isready`.
  - Isolated on a private Compose bridge network (doesn't even need a public port in prod).
- **`app` service (built from `./Dockerfile`):**
  - `depends_on: db` with `condition: service_healthy`.
  - Runs `npx prisma migrate deploy` before starting the server (or as a dedicated one-shot `migrate` init service — even closer to Kubernetes init containers!).
  - Exposes `localhost:3000`.

### Practice commands (Phase 3)
```bash
# Start full stack (build + Postgres + migrations + app)
docker compose up --build

# Check running containers & health status
docker compose ps

# Follow logs for just the app or database
docker compose logs -f app
docker compose logs -f db

# Run a command inside a container (debugging)
docker compose exec app sh
docker compose exec db psql -U postgres -d followup

# Tear down containers (keep DB volume) vs full reset (-v deletes volume)
docker compose down
docker compose down -v
```

---

## Phase 4: CI Pipeline with GitHub Actions

Create `.github/workflows/ci-cd.yml` triggered on:
- Every `pull_request` to `main` (runs **CI only**)
- Every `push` to `main` (runs **CI + CD**)

### CI Jobs
1. **Quality Checks (`lint-and-typecheck`):**
   - `actions/checkout@v4`
   - `actions/setup-node@v4` (with npm cache)
   - `npm ci`
   - `npx prisma generate`
   - `npm run lint`
   - `npx tsc --noEmit`
2. **Container Build & Security Scan (`docker-build-and-scan`):**
   - Build image with `docker/build-push-action` (using GitHub Actions cache `type=gha` for fast rebuilds).
   - Scan the built image with **Aqua Trivy** (`aquasecurity/trivy-action`) for `HIGH`/`CRITICAL` OS & npm vulnerabilities.

**Why this matters:** No broken code, TypeScript error, lint failure, or broken Dockerfile can reach `main` or production.

---

## Phase 5: CD Pipeline (Container Registry + Cloud Deploy)

When CI passes on `main`:

### 5.1 Publish versioned images to GHCR
- Authenticate to `ghcr.io` using GitHub's built-in `GITHUB_TOKEN` (no extra registry password needed!).
- Tag images immutably with:
  - `ghcr.io/shehanish/jobfollowup:<git-sha>` (traceable to exact commit, enables instant rollbacks!)
  - `ghcr.io/shehanish/jobfollowup:latest`

### 5.2 Automated Deployment Options
Choose one target to complete the CD loop:
- **Option A — Managed Container PaaS (fastest to set up):** Render, Fly.io, or Railway pulling directly from `ghcr.io` (triggered via deploy webhook or CLI in GitHub Actions). Uses your existing Neon Postgres database.
- **Option B — Linux VM / Cloud Server (closest to classic Cloud Engineer work):** Ubuntu VM (e.g., Hetzner / STACKIT / AWS free tier) running Docker Compose + Caddy/Nginx reverse proxy with automatic TLS (Let's Encrypt). GitHub Actions deploys over SSH by pulling the new `:sha` image and running `docker compose up -d`.

### 5.3 Database Migrations in CD
Run `npx prisma migrate deploy` as a release step **before** shifting traffic to the new container:
- Keeps schema changes automated, repeatable, and idempotent.
- Prevents running migrations multiple times if you scale to >1 app container.

---

## Phase 6 (Bonus for STACKIT): Kubernetes Manifests

To show Kubernetes readiness (STACKIT runs **SKE — STACKIT Kubernetes Engine**), we can add a `k8s/` folder and test it locally with `kind` or `minikube`:
- `k8s/deployment.yaml`: 2 replicas of `ghcr.io/shehanish/jobfollowup:<sha>`, `resources.requests/limits`, `livenessProbe` & `readinessProbe` pointing to `/api/health`, `securityContext` (`runAsNonRoot: true`, `readOnlyRootFilesystem`).
- `k8s/service.yaml`: ClusterIP service exposing port `80` → container port `3000`.
- `k8s/migration-job.yaml`: Kubernetes `Job` running `prisma migrate deploy` prior to rollout.
- `k8s/secret.example.yaml`: Template showing how secrets are injected via `envFrom` (never committing real secrets).

---

## STACKIT Junior Cloud Engineer — Interview Talking Points

Be ready to explain *why* you made each choice, not just *what* you did:

| Topic | What you did in Followup | Why it matters in Cloud Engineering |
| --- | --- | --- |
| **Multi-stage Docker build** | Separate `deps`, `builder`, `runner` + Next.js `standalone` | Smaller images = faster pulls, lower storage cost, smaller attack surface (no build tools in prod). |
| **Non-root container** | `USER nextjs` (UID 1001) in `runner` stage | Principle of least privilege; limits blast radius if the app is compromised. |
| **Secrets management** | `.dockerignore` blocks `.env`; secrets injected at runtime | Follows 12-Factor App; same immutable image works across dev, staging, and prod. |
| **Immutable image tags** | Tag images with `<git-sha>` (not just `:latest`) | Full traceability from prod container back to exact commit; makes rollbacks deterministic (`deploy <previous-sha>`). |
| **CI gates & DevSecOps** | Lint + typecheck + Docker build + Trivy scan on every PR | Shift-left quality and security; catches CVEs and build regressions before merge. |
| **Healthchecks & statelessness** | `GET /api/health` + external Postgres (Neon) | Enables horizontal scaling (multiple replicas), self-healing restarts, and zero-downtime rollouts. |
| **Database migrations** | `prisma migrate deploy` in release step / init container | Decouples schema evolution from image build and avoids race conditions across replicas. |

### Practice explaining your deployment end-to-end in 60 seconds:
> *"I built Followup, a multi-user Next.js and PostgreSQL job tracker. To move it from a PaaS deploy to a portable cloud-native setup, I containerized it using a 3-stage Alpine Dockerfile with Next.js standalone output running as a non-root user, and added a `/api/health` endpoint for readiness checks. Locally, I run the app and Postgres together via Docker Compose with healthchecks and persistent volumes. On GitHub, every PR runs a CI pipeline that checks linting, TypeScript types, builds the image, and scans it with Trivy. Merging to `main` pushes a Git-SHA-tagged image to GHCR, runs Prisma migrations, and deploys the stateless container with runtime secrets injected from environment variables."*
