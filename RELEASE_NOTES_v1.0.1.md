# VeriMem v1.0.1 — Security Hardening & Node 22+

## What's Changed
- **Node.js >= 22.12.0:** Node `>=22.12.0` is now required and Node 20 is no longer supported (`package.json` `engines.node >=22.12.0`, GitHub Actions CI matrix `[22, 24]`, and `Dockerfile` `node:22-alpine` for both builder and runner stages).
- **Loopback-First Binding (`HOST`):** Listens on `127.0.0.1` by default and refuses to start on any other host unless `VERIMEM_API_KEY` is configured.
- **Opt-In CORS:** CORS is disabled by default unless `CORS_ORIGIN` is explicitly set.
- **Docker Hardening:** `Dockerfile` sets `HOST=0.0.0.0` (requiring `VERIMEM_API_KEY`) and `docker-compose.yml` publishes `127.0.0.1:3456:3456`.
- **Patched Zod:** Upgraded `zod` to `^4.6.7`.
