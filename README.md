# X O — Your move.

Online tic-tac-toe for two friends, with spectators, shared room links, scores and two-player rematches. Hosted on GitHub Pages; the authenticated game API, Postgres and live board subscriptions run on Neon. No account or password is needed to play.

## Play

Enter a name and create a room. Copy the invite and send it to a friend. They enter their name and join as O. Additional people can join as spectators. Three in a row wins; both players must agree to a rematch. Starting marks alternate each round.

Rooms last 24 hours. Refreshing the same browser restores your seat. Guest credentials stay in that browser; another device or private browser gets a separate identity. Keep the room link within your group. Players show as Here, Left the room, or Offline (after about 30 seconds without a heartbeat). A player who leaves can use Rejoin last room or reopen the invite in the same browser. The host can leave without ending the game, or confirm End game for everyone to close the room permanently. Spectator count shows connected spectators.

## Development

Requires Node 24, npm, and the Neon CLI authenticated to the appropriate project.

```sh
npm ci
neon env pull --branch dev --file .env.local -s postgres -s realtime
# Add a random BETTER_AUTH_SECRET to the ignored .env.local.
npm run migrate
neon deploy --branch dev --env .env.local --no-env-pull
# Set VITE_API_URL in .env.local to the returned Function URL (no trailing slash).
npm run dev
```

`neon.ts` defines the game Function. Better Auth anonymous sessions authenticate every game route. Neon Realtime capabilities contain a server-constructed, membership-filtered SQL query; no database or signing secrets are shipped to the browser. Move transactions lock the room row and validate the seat, turn, round and square. The server computes wins and scores. A four-second authoritative refresh covers interrupted live subscriptions.

```sh
npm test
npx tsc
API_URL=https://YOUR-FUNCTION-HOST node scripts/check-api.mjs
API_URL=https://YOUR-FUNCTION-HOST CHECK_OFFLINE=1 node scripts/check-room-lifecycle.mjs
npm run build
```

The integration check creates temporary test rooms and guest sessions. Browser validation covers three isolated sessions, live updates, a win, a draw, refresh recovery, rematches, mobile layout and console errors.

## Publish

Pull production variables to a separate ignored environment file, supply its own `BETTER_AUTH_SECRET`, migrate that branch, and deploy the Function. Use its actual returned URL as `VITE_API_URL` when building. Commit `docs/`, then publish the main branch’s `/docs` directory in GitHub Pages. Vite uses relative asset paths and room links use hashes, so refresh works under a project URL.

Never commit environment files, `.neon`, credentials, or test browser storage. The API contract is in `api/CONTRACT.md`; database changes are in `migrations/`.
