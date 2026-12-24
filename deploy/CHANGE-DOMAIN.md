# Moving to a new domain

The code names no domain. The address lives in three places: the server's `.env`, the reverse proxy, and DNS.
Nothing needs rebuilding or redeploying from GitHub.

## 1. DNS and TLS
- Point the new name's A/AAAA record at the server.
- Add it to nginx (`server_name`) and issue a certificate, e.g. `sudo certbot --nginx -d pos.newdomain.com`.
- Keep `proxy_set_header Host $host;`, `X-Forwarded-Host $host;` and `X-Forwarded-Proto $scheme;`. The app builds
  its redirects and merchant lookup from them.

## 2. `/opt/stock-pos/.env`
```
APP_URL=https://pos.newdomain.com
HOST_SLUGS=pos.newdomain.com=baraka,demo.newdomain.com=demo
DEFAULT_MERCHANT_SLUG=baraka
LANDING_HOSTS=pos.newdomain.com            # only if you use the marketing page
```
Remove `APP_BASE_URL` if you have it, or make it identical. If the two differ, M-Pesa and emails disagree.
Then: `cd /opt/stock-pos && docker compose up -d` (the app re-reads `.env` on restart).

## 3. After the switch
- **M-Pesa:** nothing to change at Safaricom. The callback address is sent with every STK request, built from
  `APP_URL`. Test one KES 1 prompt and confirm it completes.
- **Everyone is signed out** (the session cookie belongs to the old host), and the saved business code on each
  browser is gone. Theme, font and colour come back by themselves (they are stored on the account).
- **Old links:** receipts sent on WhatsApp, emails, printed storefront QR codes and bookmarks contain the old
  domain. Keep the old name in nginx with a permanent redirect for a few months:
  `return 301 https://pos.newdomain.com$request_uri;`
- Nothing else: GitHub Actions deploys by SSH host (`SSH_HOST`), not by domain.
