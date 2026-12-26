# NOVA Engineering Workspace — implementation plan

## Objective

Turn Syntax AI Studio into the project-aware engineering workspace for NOVA. The execution host is the user's paired Kali Linux machine running the NOVA local agent and Ollama. Windows is not the primary runner.

## Existing foundations verified

- `apps/nova-code/public/ai-studio/` is the current browser IDE and connects directly to a user-configured local Ollama endpoint.
- `apps/nova-code/src/index.js` proxies authenticated `/api/*` requests to `https://api.novacode.win`.
- `services/nova-command/worker.py` already has session authentication, paired intelligence devices, device tokens, heartbeat telemetry, and a limited queued scan command channel.
- `services/nova-command/wrangler.toml` binds the existing `nova-platform-data` D1 database.

## Required architecture

1. **Project workspace:** per-user projects, uploaded files and directories, archive import, project manifests, file metadata, version history, and explicit retention/deletion.
2. **Task control plane:** authenticated task create/list/get/cancel/approve endpoints in NOVA Command. Persist task state, task events, retries, idempotency keys, deadlines, and agent assignment in D1.
3. **Kali execution agent:** paired device polls/leases tasks; validates workspace path containment; runs Ollama for planning and patch generation; executes only policy-approved commands in an isolated project workspace; returns structured logs, artifacts, diffs, and exit codes.
4. **Model router:** model inventory and capability checks from the local Ollama host. A task records the selected model and the agent reports the exact model used.
5. **Shared UI:** Syntax AI Studio, NOVA Dashboard Studio, and Workflow Queue consume the same task APIs and display the same job state.
6. **Observability:** append-only task events, agent heartbeat, resource usage, structured failure codes, and operator audit events.

## Security requirements (release blockers)

- Never expose Ollama port 11434 to the public internet. The browser-to-Ollama connection is a development-only path; production task execution must use the authenticated paired agent.
- Device tokens are stored hashed server-side and transmitted only over TLS. Support revoke/rotate and per-device permissions.
- Enforce per-user project and task ownership on every API operation.
- Treat model output, uploaded files, repository content, and task descriptions as untrusted input.
- Default to read-only inspection. Require explicit approval for shell commands, package installation, file writes outside the project, secrets access, network access, publishing, and deployment.
- Run commands in a per-project sandbox with CPU, memory, disk, process-count, runtime, and output limits. Never interpolate model output into a shell command string; use argv arrays and a strict command policy.
- Prevent path traversal, symlink escape, archive bombs, decompression bombs, oversized files, and unsupported binary uploads.
- Add task cancellation, lease expiry, retry caps, idempotency, and stale-worker recovery.
- Do not claim background execution while the browser is closed until the Kali agent daemon is paired, polling, and verified.

## Delivery sequence

### Phase 1 — IDE project intake
- Import multiple files and whole directories.
- Display project file inventory and provide project-aware model analysis.
- Add archive import only after bounded extraction and archive-bomb protections.
- Replace browser-only persistence with server-backed project storage.

### Phase 2 — durable task control plane
- Add D1 migration for tasks, task events, task artifacts, agent capabilities, and leases.
- Implement authenticated task APIs and audit events.
- Add shared queue UI to Dashboard Studio and Workflow Queue.

### Phase 3 — Kali agent
- Ship a Python agent for Kali/NetHunter with pairing, heartbeat, model inventory, task leasing, cancellation, and structured results.
- Add a supervised background service for full Kali distributions; provide a foreground mode for NetHunter environments that do not run systemd.
- Keep execution disabled until local policy and workspace root are configured.

### Phase 4 — enterprise hardening
- Tenant isolation tests, rate limits, quotas, retention controls, backup/restore, incident logging, dependency and secret scanning, accessibility, performance budgets, and deployment smoke tests.
- Load test the queue and verify Cloudflare/D1 limits before increasing concurrency.

## Current implementation status

The first project-intake UI increment adds multi-file and directory selection, bounded text-file ingestion, a visible file inventory, and project-level model analysis. Imported content is session-scoped and is not yet a durable project upload. ZIP extraction, server-side project storage, the persistent queue API, and the Kali background runner remain subsequent implementation work and must not be represented as live features yet.
