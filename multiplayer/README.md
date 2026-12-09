# Quiz with Friends — backend foundation

This feature branch is not deployed. The room state machine uses the existing quiz generator and country data, and the Cloudflare Worker uses SQLite-backed Durable Objects with hibernating WebSockets. No single-player files are changed.

Run the pure state-machine tests using Node 22: `node --test tests/multiplayer.test.mjs`. For local Worker testing use Wrangler with the allowed origins variable overridden to the local Vite origin. Deployment requires a Cloudflare Workers Free account, a workers.dev subdomain, and deployment credentials. Do not upgrade to Workers Paid.

Protocol: POST /rooms with {name} returns {code,token}; connect to /rooms/CODE?token=...&name=... with a WebSocket. Tokens are private session credentials; never share them or log request URLs. An initial state message identifies the player. For new guests generate a random UUID and retain it for reconnect. Messages are settings, start, answer (game/index/answer), kick, leave, return and abort. Null answer means skip.

Known follow-up: implement the client, connection/retry handling and lobby/results visuals; validate the Worker in local Wrangler and real browser sessions; add abuse controls before public deployment. The current repository is public and flag asset IDs identify countries, so this is a trusted-friends quiz, not a cheat-proof exam. The server does not transmit scores or correctness during the game; the clue's country ID is needed to render the static assets. The host waits for connected players to return from results before beginning a rematch, while each can return individually. This avoids overwriting results while someone is reviewing them.
