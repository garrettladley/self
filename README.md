# self

## Setup

```sh
mise install        # installs Node from .tool-versions
corepack enable     # activates pnpm shim (reads version from packageManager in package.json)
pnpm install
```

> **Note:** Run `corepack enable` once after installing Node. Corepack ships with Node and manages the pnpm version specified in `package.json`'s `packageManager` field, so there is no need to install pnpm separately.

## Local preview

Run `pnpm build && pnpm preview` for http://localhost:4321/sitemap-index.xml.
Static URLs are set at build time. To use another port, set `SITE_URL` for both commands.

```sh
export SITE_URL=http://localhost:4329
pnpm build && pnpm preview
```

For a production build outside Vercel, set `SITE_URL=https://garrettladley.com`.
