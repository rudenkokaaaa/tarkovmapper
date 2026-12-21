# Group route synchronization - client 1.0.3

Server source: app/party-server. Route messages require an authenticated group member, reuse the existing party connection, and never reach other groups. Operations: add, delete, clear current map. Server validates input and limits each stroke to 256 points, and the group to 128 strokes. Full state includes a revision; older snapshots are ignored. New group members and reopened local map windows receive current state.

Route data lives in server memory while the group exists. It is not retained across server restart or group cleanup.

Validation: full Go client suite, full frontend suite, full server suite, real server WebSocket route exchange including late join and foreign-group isolation, browser drawing/cancellation/zoom/deletion test with two windows, and overlay stale-state tests. These checks do not constitute an in-game multiplayer session.

Server installed in /opt/tarkov-squad/party-server, service active. Installed binary SHA-256 matches staged build: b76b7da8638b6f21dc43c18cf52d9573bba26cb5b790d34d11fca37675422189.

Database backup: /var/backups/tarkov-squad/party-before-routes-20261216T214424Z-53235.db
Previous binary: /var/backups/tarkov-squad/party-server-before-routes-20261216T214424Z-53235
Database integrity and public unauthenticated auth rejection checked by activate-routes.sh. TLS and download routes preserved.

# Update 1.0.4

Raid end is reported by the leader client from live log events (raidEnded/raidExited). Only the group host may send raid_end. All map drawings are removed and the route epoch increments. Drawing operations from earlier epochs are rejected; receiving clients discard unfinished strokes on epoch change. Historical log loading does not trigger a reset. Tracking and the group connection must be active on the leader client.

Full client/frontend/server suites passed again. Targeted server tests also passed with -race. Tests verify leader-only reset, rejection of delayed drawing, cancelled UI draft on reset, and log source behavior.

Current server SHA-256: 2de1d519c9bc14008a3e2fd0b3020eb6af8673c246c5f34e84ecd0f9c3ff2d21
Database backup: /var/backups/tarkov-squad/party-before-routes-20261216T215307Z-55727.db
Previous binary: /var/backups/tarkov-squad/party-server-before-routes-20261216T215307Z-55727
