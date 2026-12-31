# Connect qualitymaterials.ca to the existing public website

This moves the public website origin only. Keep the database, upload folders, company branding, customer app, professional app, backend and Admin domains as they are. Existing profiles keep their paths. No data import is required. Commands below run on the existing Ubuntu VPS, not on the local development machine.

1. In the domain DNS panel, point the `@` A record to this VPS's public IPv4 address. Point `www` to `qualitymaterials.ca` with a CNAME (or the same VPS IP with an A record). Remove conflicting old parking/hosting records for those names. Add an AAAA record only if this VPS is correctly serving IPv6 too.

2. Edit `~/Edenproject/qualitycopilotwebsite/.env`. Set these keys without replacing the rest of the file:

   ```dotenv
   SITE_URL=https://qualitymaterials.ca
   SEARCH_INDEXING_ENABLED=false
   SITEMAP_ENABLED=false
   ```

   Check `.env.local`, `.env.production`, `.env.production.local` and any PM2 configuration if they exist: do not leave an older SITE_URL or an indexing flag overriding these values. Do not change EDEN_API_URL or customer/professional app URLs for this public-site move.

3. Leave Admin, backend, customer app and subcontractor app code/environment settings unchanged for this website-only move.

4. Build and restart only the same public website process (no second process or new port is needed):

   ```bash
   cd ~/Edenproject/qualitycopilotwebsite
   npm run build
   pm2 restart qc-website --update-env
   ```

5. Check `nginx -T` first for existing qualitymaterials server blocks; do not enable duplicate blocks. If absent, install the prepared public-domain vhost:

   ```bash
   cp ~/Edenproject/qualitycopilotwebsite/deploy/qualitymaterials.nginx.conf.example /etc/nginx/sites-available/qualitymaterials
   ln -s /etc/nginx/sites-available/qualitymaterials /etc/nginx/sites-enabled/qualitymaterials
   nginx -t && systemctl reload nginx
   ```

   The existing qc-website process stays on `127.0.0.1:3003`. If the live process has since moved ports, use the verified actual port instead. Leave the existing backend/Admin/customer app vhosts alone.

6. Once both DNS names resolve to the VPS, use the VPS's existing Certbot installation:

   ```bash
   certbot --nginx -d qualitymaterials.ca -d www.qualitymaterials.ca --redirect
   nginx -t && systemctl reload nginx
   ```

7. Verify the homepage, an existing subcontractor profile, project photos and contact form over HTTPS. Check `curl -I https://qualitymaterials.ca`: the response must include `X-Robots-Tag: noindex, noimageindex`. `/sitemap.xml` stays 404 during setup. A profile's canonical link must point at qualitymaterials.ca. Do not rebuild or reconfigure Admin or either Flutter app for this change. Their existing public-site links still use the old hostname; keep that hostname working, including its SSL certificate, when configuring the website redirect in step 8.

8. After the new site works, redirect the old public apex/www hostnames to the same paths on qualitymaterials.ca. In the existing `qc-website` Nginx site's old-domain server blocks, retain the TLS certificate/listen settings and replace the website proxy with `return 301 https://qualitymaterials.ca$request_uri;`. Validate with `nginx -t` before reloading. Do not redirect the whole qualitycopilot.ca domain family: Admin, backend, apps and funnel still use their existing subdomains. Keep the old domain and its SSL certificate active for redirects.

Search indexing remains OFF after this move. Only when ready to launch, set both website flags to `true`, rebuild/restart, verify no noindex header/meta remains, and submit the new sitemap in Search Console.
