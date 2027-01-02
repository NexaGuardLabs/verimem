# Security Policy

## Supported Versions

| Version | Supported |
| :--- | :--- |
| 1.0.x | ✅ Current |
| < 1.0.0 | ❌ Not supported |

## Security Defaults

VeriMem ships with secure defaults:

- **Loopback-only binding.** The REST server binds to `127.0.0.1` by default (`HOST`). Binding to any other address requires `VERIMEM_API_KEY`.
- **API key for non-loopback hosts.** When `HOST` is not `127.0.0.1` (e.g. `0.0.0.0` in Docker), the server refuses to start unless `VERIMEM_API_KEY` is set. All `/v1/*` routes then require `Authorization: Bearer <token>`.
- **Opt-in CORS.** CORS is disabled unless `CORS_ORIGIN` is explicitly configured.
- **Rate limiting.** `express-rate-limit` defaults to 120 requests per minute per IP (configurable via `RATE_LIMIT_WINDOW_MS` and `RATE_LIMIT_MAX`).
- **Helmet.** Security headers are set via `helmet`.
- **Secrets stay out of logs.** API keys and `.env` values are never logged.

## Reporting a Vulnerability

If you discover a security vulnerability in **VeriMem**, please report it responsibly by emailing **Yogesh Pardhi** at [yogeshpardhi13@gmail.com](mailto:yogeshpardhi13@gmail.com).

Please **do not** open a public GitHub issue for security vulnerabilities.

Include:
- A clear description of the issue and affected component
- Steps to reproduce or a minimal proof-of-concept
- Any suggested remediation (optional)

We will acknowledge receipt within 48 hours and coordinate a fix before public disclosure.
