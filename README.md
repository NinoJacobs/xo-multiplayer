# XO Multiplayer · Neon setup

The multiplayer tic-tac-toe backend project is provisioned in the existing Nino Neon organization on its Free plan.

## Infrastructure

- Project: `xo-multiplayer`
- Project ID: `dawn-firefly-45573336`
- Organization: `org-sparkling-sound-59835175`
- Region: AWS Europe (Frankfurt), `aws-eu-central-1`
- Database engine: Lakebase Postgres / PostgreSQL 18
- Compute: 0.25–1 CU; scale-to-zero uses the Free plan default
- Default branch: `main` (`br-noisy-union-bh5v7yhp`)
- Development branch: `dev` (`br-divine-cloud-bhyqtj9e`)
- This checkout is linked to `dev`.

Realtime is enabled on main and inherited by dev. Browser origins are restricted to:

- `https://ninojacobs.github.io`
- `http://localhost:5173`
- `http://127.0.0.1:5173`

Frankfurt and Postgres 18 support the planned Realtime and Neon Functions backend. No game API, game schema, authentication flow, frontend or GitHub Pages site has been deployed yet.

## Local credentials

The Neon CLI stores the project context in ignored `.neon`. Private database and Realtime credentials are in ignored `.env.local` with owner-only permissions. Never copy database passwords or `NEON_REALTIME_SECRET` into browser JavaScript or a public GitHub repository.

Refresh only the needed variables without pulling unrelated service credentials:

```sh
neon env pull --service postgres --service realtime --file .env.local
```

Work on `dev` while building the game. To switch explicitly:

```sh
neon checkout dev
```

## Verification

The project metadata confirms PostgreSQL 18 in the Frankfurt region. A live Realtime subscription to `SELECT 1 AS ready` returned its initial snapshot successfully. The verification subscription was then closed. This checks connectivity and provisioning, not game behavior; room permissions, turn validation and move handling still need to be implemented with the game.
