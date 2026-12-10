# Arfa Cut

Single Cloudflare Pages project: landing/buy page on `/` and editor app on `/arfacutapp`.

## Pages setup (recommended, no separate Worker)

Cloudflare Dashboard -> Workers & Pages -> Pages -> connect `arfacut-app` / `arfa-cut` repo.

Build settings:
- Build command: `pnpm install && pnpm run build`
- Output: `dist`

Pages bindings:
- D1 binding: `DB` -> your D1 database
- Secret: `ZAPUPI_KEY`
- Secret: `ADMIN_SECRET`
- Optional var: `PRODUCT_PRICE` (default 199)
- Optional var: `TOKEN_VALIDITY_DAYS` (default 365)

Create DB and run schema once:
```sh
npx wrangler d1 create arfacut-product
npx wrangler d1 execute arfacut-product --remote --file=schema.sql
```

ZapUPI webhook URL (same domain):
`https://arfacut.pages.dev/api/payment/webhook`

## Local
```sh
pnpm install
pnpm run build
```
