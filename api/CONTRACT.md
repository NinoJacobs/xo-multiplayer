# XO game API

All game routes require `Authorization: Bearer <guest-session-token>`. Tokens come from Better Auth's anonymous sign-in endpoint; browser sessions are restored using the saved guest token. Names are room display names, 1–24 characters. Room codes are six uppercase letters/digits from the unambiguous alphabet. Requests are capped at 4 KiB. Errors are JSON `{ "error": "message" }`.

- `GET /health`: public readiness endpoint, no database query.
- `POST /session`: create an anonymous guest; returns `{ token, userId }`. No email/password. Subject to a shared creation budget.
- `POST /rooms` body `{name}`: create a room as X, return `{state, role:"X"}` (201). At most five active rooms per creator. Room expires after 24h.
- `POST /rooms/{code}/join` body `{name, mode:"play"|"watch"}`: take O if vacant and play was requested; otherwise join as spectator. Rejoining restores the same role. An existing spectator may claim an empty O seat. Maximum 50 members. Returns `{state,role}`.
- `GET /rooms/{code}`: members only; returns `{state,role}`. A room code is an invitation, but knowing a code alone does not permit moves.
- `POST /rooms/{code}/live` body `{}`: members only; returns `{query,url}` with a room- and member-scoped sealed live query. Never log or persist `query`; renew it in memory before expiry.
- `POST /rooms/{code}/move` body `{index:0..8,round}`: players only. A transaction locks the room, validates role/turn/round/empty square, computes the result, and saves exactly one move. Returns `{state,role,txid}`. No client-provided board or winner is trusted.
- `POST /rooms/{code}/rematch` body `{round}`: each player votes once after a result. Both votes reset the board, preserve scores and alternate the starting mark. Spectators cannot vote.

Status codes: 400 malformed input; 401 expired/missing guest session; 403 nonmember/spectator or rejected origin; 404 missing/expired room; 409 move conflict/stale round; 413 large body; 429 rate or room/member limit; 503 temporary backend failure. Do not automatically replay failed moves: refresh the authoritative board first. Concurrent requests cannot overwrite a square or take a second turn. Results and membership persist across browser refreshes; disconnecting does not release a player's seat.

## Room lifecycle

All room lifecycle requests require an authenticated member. POST \`/rooms/:code/presence\` refreshes the seat heartbeat without clearing explicit leave. After 30 seconds without a heartbeat the seat shows Offline. POST \`/rooms/:code/leave\` sets Left while keeping the seat, and POST \`/rooms/:code/rejoin\` restores that seat on the same browser. The creator alone can POST \`/rooms/:code/end\`. Closed rooms return a terminal state to current members via ordinary state and live views, while joins, rejoins and moves return 410. A closed room no longer counts towards the host's active-room limit.
