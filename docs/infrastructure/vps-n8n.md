# VPS & n8n Infrastructure Access

## 1. VPS Server Details
- **Host / IP:** `46.202.155.56`
- **SSH User:** `root`
- **SSH Command:** `ssh root@46.202.155.56`
- **OS:** Ubuntu 24.04.4 LTS (Noble Numbat)
- **Specs:** 8 GB RAM, 96 GB SSD

> Secrets (SSH / n8n admin passwords) — только в локальном secrets store / password manager, **не** в git. Исторические plaintext в старых копиях удалить при ротации.

---

## 2. Public services (behind Caddy)

| Service | URL | Notes |
|---|---|---|
| n8n | `https://n8n.erythro.ai` | Image pinned `2.50.9`; DNS A (DNS only) → VPS |
| Audit worker | `https://agent-api.erythro.ai` | `GET /health`, `POST /api/run-audit` |

Until DNS exists, hit via IP + Host header for smoke tests.

Docker network: `proxy_network` — containers `caddy_proxy`, `n8n`, `audit_agent_worker`.

---

## 3. Paths on VPS

| Path | Role |
|---|---|
| `/home/caddy/` | Caddyfile + compose |
| `/root/n8n/compose.yaml` | n8n (no host port 5678; via Caddy) |
| `/home/audit-agent/` | Worker image + `.env` |
| Volume `n8n_data` | n8n persistence |

Deploy from repo: `py -3 scripts/deploy_vps_audit_stack.py` (needs `VPS_PASSWORD` + local `R2_*`; preferably `SMTP_PASS` + stable `AGENT_SECRET_TOKEN`).

**Новые контейнеры:** не публиковать порты на `0.0.0.0` — см. [`vps-docker-ports.md`](./vps-docker-ports.md) (PIT-053).

**Image:** `docker.n8n.io/n8nio/n8n:2.50.9` in [`infra/n8n/docker-compose.yml`](../../infra/n8n/docker-compose.yml) (live: `/root/n8n/compose.yaml`). Do **not** use `:latest` — it is not auto-pulled. Security floor from n8n advisories (2026-12-10): this instance stays on the v2 patch line at `2.50.9`. Other branches the same day: `1.123.106` (v1), `3.5.6` (stable), `3.6.1` (beta). Do not jump this instance to 3.x for the patch.

See also: [`caddy-dns-audit-worker.md`](./caddy-dns-audit-worker.md), [`n8n-audit-reconcile.md`](./n8n-audit-reconcile.md).

### n8n workflow (audit reconcile)

Primary: Vercel Cron `GET /api/audit/reconcile` every 2 min (`vercel.json`, set `CRON_SECRET`).  
Optional VPS backup: `py -3 scripts/deploy_n8n_audit_reconcile.py` (must be **Active**).  
Details: [`n8n-audit-reconcile.md`](./n8n-audit-reconcile.md).

---

## 4. Maintenance

```bash
docker logs -f caddy_proxy
docker logs -f n8n
docker logs -f audit_agent_worker

cd /home/caddy && docker compose restart
cd /root/n8n && docker compose restart
cd /home/audit-agent && docker compose up -d --build
```

### n8n security upgrade (pin + pull)

Bump the tag in `infra/n8n/docker-compose.yml`, copy to `/root/n8n/compose.yaml`, then:

```bash
cd /root/n8n
docker compose pull
docker compose up -d
docker exec n8n n8n --version
docker exec n8n n8n list:workflow --active=true
curl -fsS https://n8n.erythro.ai/healthz
```

Volume `n8n_data` must stay. Port 5678 must stay unpublished (PIT-053). History: 2.39.6 → 2.41.4 (2026-10-01) → 2.41.7 (2026-10-07) → 2.47.6 (2026-11-13, GHSA-m7qq / q8rc / h59h / g333 / c772) → 2.49.7 (2026-11-26, GHSA-w6f8 / g45f / p3cc / rqx8) → 2.50.9 (2026-12-11, GHSA-crff / wmc2 / fjj8 / 3jgj / 892g). The 2026-12-11 upgrade changed only the image tag in `/root/n8n/compose.yaml` (backup `/root/n8n/backups/20261211T122739Z-image-2.50.9`). `scripts/upgrade_n8n_image.py` replaces that whole file with the repo compose — use it only when the repo file is the intended full compose. Optional Audit reconcile stays inactive (Vercel Cron is primary).
