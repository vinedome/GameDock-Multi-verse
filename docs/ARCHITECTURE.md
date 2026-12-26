GameDock architecture and implementation contract
Product boundaries
GameDock is a platform shell, not a game catalogue populated with demos. Categories are permanent room containers; game cards appear only after approved developer submissions.
Identity
Use Supabase anonymous auth to create a stable auth.users ID for the current browser. The public profiles table maps that ID to a unique public username and avatar. Anonymous identity is convenient but not recoverable by default; a later optional account-linking/recovery flow is recommended.
Multiplayer model
game_lobbies: one game-specific session, host, player limit and lifecycle.
lobby_members: membership records.
room_presence: category presence with heartbeat; expire stale records with a scheduled Edge Function.
Supabase Realtime broadcasts lobby state and chat changes.
A production implementation should use server-side RPC/Edge Functions for lobby capacity checks and atomic joins to avoid race conditions.
Grand Gist limits
Plain text only; maximum 250 characters.
No media upload endpoint or media column.
Enforce 3 messages per rolling 15-second window in an Edge Function/RPC, not only client-side.
Add per-account and IP-aware abuse controls, block/mute/report moderation and retention limits before public launch.
Contributor package security
Never execute submitted game files in the GameDock origin. Store ZIPs in a private quarantine bucket. Scan archive contents for path traversal, oversized files, unexpected binaries, obfuscated scripts and prohibited network calls. Extract approved packages to a separate static origin with no GameDock cookies. Embed using a sandboxed iframe with a restrictive CSP and permissions policy. Do not allow top navigation, popups, downloads, camera, microphone or clipboard by default.
Suggested iframe policy
<iframe sandbox="allow-scripts" referrerpolicy="no-referrer"> with a restrictive Content-Security-Policy on the game origin. Avoid allow-same-origin unless a carefully reviewed isolation design requires it. Add only the minimum permissions a game genuinely needs.
Versioned postMessage bridge (planned)
Host sends:
{ "channel":"gamedock", "version":1, "type":"INIT", "payload":{"player":{"id":"opaque-id","username":"Player"},"lobby":{"id":"opaque-lobby","players":[]}} }
Game may send:
{ "channel":"gamedock", "version":1, "type":"READY", "payload":{} }
{ "channel":"gamedock", "version":1, "type":"REQUEST_LEAVE", "payload":{} }
{ "channel":"gamedock", "version":1, "type":"GAME_EVENT", "payload":{"name":"round_complete"} }
The host must validate event.origin, event.source, channel, version, message type and payload schema. Never accept client-supplied win/loss as authoritative. A server-issued signed match token and trusted result validator are required before stats can change.
Statistics
Only competitive games are eligible for wins/losses. casual and cooperative sessions may count toward games played/time played but do not affect competitive wins/losses. game_results.verified must be set by trusted server logic only. Clients cannot write stats or mark results verified.
Upload lifecycle
pending -> approved | rejected -> disabled. Only an admin/review service can approve packages. Contributors may submit and edit their own pending submissions only. Store uploader identity and review audit records in a production migration.