# VPS firewall + Payload admin protection

Hardening for Hostinger VPS (`n8n` + `agent-api` behind Caddy) and Payload admin.

> **Важно (2026-09-05):** `n8n.erythro.ai` и `agent-api.erythro.ai` сейчас **DNS only** (серое облако) → трафик идёт прямо на `46.202.155.56`. UFW «разрешить 80/443 только с IP Cloudflare» **сломает** эти сервисы и Let's Encrypt HTTP-01. Сначала Origin Certificate + Proxied, потом CF-only. Пока — baseline UFW ниже. Отложенное: [`PLAN-deferred.md`](../PLAN-deferred.md).

## 1. Baseline UFW (сейчас) — только 22 / 80 / 443

Цель: закрыть любой случайно опубликованный Docker-порт; оставить SSH и Caddy.

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable
sudo ufw status verbose
```

Applied **2026-09-05** via `scripts/apply_vps_ufw_baseline.py` on `46.202.155.56`.

**Docker caveat:** UFW does not stop `docker-proxy` publishes. `montblanc_api` had `0.0.0.0:8080`. Fixed with:

```bash
iptables -I DOCKER-USER 1 -p tcp --dport 8080 -j DROP
# then: netfilter-persistent save
```

Verify: `curl -I http://46.202.155.56:8080` times out; `https://n8n.erythro.ai` still 200.

**Новые сервисы:** см. обязательный чеклист [`vps-docker-ports.md`](./vps-docker-ports.md) — UFW сам по себе порты Docker не закрывает.

Опционально сузить SSH: `ufw delete allow OpenSSH` затем `ufw allow from <your-ip>/32 to any port 22 proto tcp`.

## 1b. Cloudflare-only 80/443 (позже, после orange cloud)

Goal: block direct hits to the VPS public IP that bypass Cloudflare proxy.

Prerequisites: `n8n` + `agent-api` Proxied + valid Origin Cert (или Cloudflare SSL Full Strict).

1. Collect Cloudflare IP ranges: https://www.cloudflare.com/ips/
2. On the VPS:

```bash
sudo ufw default deny incoming
sudo ufw default allow outgoing
sudo ufw allow OpenSSH

# IPv4 — repeat for each Cloudflare CIDR
sudo ufw allow from 173.245.48.0/20 to any port 80,443 proto tcp
# … (full list from Cloudflare)

# IPv6 similarly if the host has AAAA

# Remove the wide allow 80/443 if previously set:
# sudo ufw delete allow 80/tcp
# sudo ufw delete allow 443/tcp

sudo ufw enable
sudo ufw status numbered
```

Keep SSH allowlisted to your IP if possible (`ufw allow from <you>/32 to any port 22`).

Caddy still binds `80/443` on the host; UFW drops non-Cloudflare sources before Docker.

## 2. Payload admin: private path + Payload login (Cloudflare Access removed)

**2026-12-10:** Cloudflare Access on `erythro.ai/admin*` is retired (PIT-199). It answered the admin's background RSC requests with a cross-origin `302` to `*.cloudflareaccess.com` whenever its session expired, which threw editors out and often broke the return after sign-in. It also never covered `/api/users/login` or `/api/*`. Not acceptable for client projects.

Current protection:

1. **Private path.** Server env `PAYLOAD_ADMIN_ROUTE` (Vercel → Production, *not* `NEXT_PUBLIC_`; one segment, 3–64 chars `a-z0-9_-`, not a site section). The repo is public, so the value lives only in Vercel env and the password manager. `src/proxy.ts` rewrites `<route>/…` → `/admin/…` and answers plain `/admin` with the site 404. Env unset or invalid → admin stays on `/admin` (`src/lib/adminRoute.ts`). `next.config.ts` moves the admin CSP header to the same path at build time. Changing the value needs a redeploy.
2. **Payload login** (`src/collections/Users.ts`): 5 wrong passwords → account locked 15 min, server sessions (revocable), `Secure` + `SameSite=Lax` cookie, token 2 h idle (an open tab refreshes it).
3. **No WAF rate limit on login (owner decision 2026-12-10).** Free plan allows one rate limiting rule and it is taken by «Rate limit /api/contact (5/10s per IP)». Extending it to `/api/users/login` and `/api/users/forgot-password` was offered and declined. On a paid plan: `http.request.method eq "POST" and http.request.uri.path in {"/api/users/login" "/api/users/forgot-password"}`, per IP.
4. Optional later: TOTP second factor inside Payload.

Smoke after deploy:

```bash
curl -sI https://erythro.ai/admin            # 404, no cloudflareaccess.com
curl -sI https://erythro.ai/<route>          # 200/307 to <route>/login, X-Robots-Tag noindex
```

**Status (2026-12-10):** on prod. Access app deleted in the dashboard; `curl -sI https://erythro.ai/admin` and `/admin/login` → **404**; the private path → Payload «Login» with the admin CSP and `noindex`. Zero Trust account kept (no apps).

**History:** 2026-09-06 … 2026-12-10 an Access self-hosted app (hostname `erythro.ai`, path `/admin*`, empty Subdomain — PIT-064) guarded the admin pages.

## 2b. DMARC quarantine (Cloudflare DNS)

Live (2026-09-06): `_dmarc.erythro.ai` → `v=DMARC1; p=quarantine; rua=mailto:order@erythro.ai; pct=100;` (was `p=none`).

**Do not raise to `p=reject` before ~2026-09-13.** Quarantine window must collect aggregate reports first.

### Checklist ~2026-09-13 (goal remaining)

1. Inbox `order@erythro.ai`: open DMARC aggregate XML (often subject like `Report domain: erythro.ai`). Confirm no unexpected fail sources for legitimate mail (forms / transactional).
2. If clean → Cloudflare DNS → edit TXT `_dmarc` to:

```text
v=DMARC1; p=reject; rua=mailto:order@erythro.ai; pct=100;
```

3. Verify: `curl.exe -s "https://cloudflare-dns.com/dns-query?name=_dmarc.erythro.ai&type=TXT" -H "accept: application/dns-json"` shows `p=reject`.
4. Re-smoke admin: `curl.exe -sI https://erythro.ai/admin` → **404** (admin is on the private path, §2).
5. Mark done in `docs/PLAN-deferred.md` + Obsidian sync.

**API helper (needs Zone DNS Edit token in `CLOUDFLARE_API_TOKEN`):**

```bash
# after reading order@ reports
node --env-file=.env.local scripts/set-dmarc-reject.mjs --dry-run
node --env-file=.env.local scripts/set-dmarc-reject.mjs
```

Or edit TXT in Cloudflare DNS UI. Nameservers are Cloudflare (`alice`/`chris`), not Hostinger.

## 3. Inter-service auth (already in code)

| Hop | Mechanism |
|---|---|
| Next → worker | `x-agent-secret-key` + HMAC `x-agent-signature` (SHA-256 of body) |
| Worker → Next `/api/audit/internal` | `x-agent-secret-key` (timing-safe) |
| n8n → Next `/api/audit/reconcile` | `x-agent-secret-key` |
| Worker Playwright target | DNS + private-IP SSRF guard before navigate |

Optional strict mode on the worker: `AGENT_REQUIRE_HMAC=1` rejects requests without a valid signature (break n8n until it signs bodies).

## 4. Smoke checks

```bash
# Should fail from a non-CF IP once UFW is on:
curl -I https://<vps-ip>/

# Plain /admin → 404 (admin on PAYLOAD_ADMIN_ROUTE, §2)
curl -I https://erythro.ai/admin
```
