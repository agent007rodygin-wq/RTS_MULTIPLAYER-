# Private chat window and message deletion

Status: proposed; persistence choice awaiting owner response.

## Requested behavior
- Collapsed chat has no full-screen blur, dimming, or input-blocking overlay.
- Drag the header with mouse or touch; position stays fixed to the viewport while the world camera moves.
- Keep the header reachable when expanding, rotating, resizing, or opening the keyboard.
- Clicking one's own message opens an anchored menu with Delete for me / Delete for both.
- Clicking a received message offers only Delete for me.
- Preserve isolated draft state, reactions, reply, images, optimistic send reconciliation and game performance.

## Approaches
Recommended: store per-user hiding in the existing message JSON data; a dedicated authenticated server operation validates actual participants and handles both actions transactionally. No collection/field migration. Only the sender may delete for both. The owner must approve this saved-data extension per the project constitution.
Alternative: per-device hiding in local storage. Simpler, but the message returns on another device or cleared browser storage. Global deletion still requires sender authorization on the server.

## Implementation boundaries
Use a fixed viewport overlay (prefer a portal to avoid transformed game ancestors). A collapsed overlay is transparent and pointer-events none except the dialog. Header pointer capture drives local positioning, never root game state. Clamp within viewport boundaries and re-clamp on size changes.
Use the canonical PocketBase connection/auth boundary for message actions. Do not trust client senderId/participants; read the stored record on the server. Pending sends cannot be deleted before acknowledgement. On failure keep the message and show an error. Fence stale snapshots during mutation so deleted messages do not flash back. Keep reply previews from retaining deleted content for that viewer.

## Stable rollback checkpoint
Local source archive and built entrypoints: scratch/stable-chat-20261119.
Server: /opt/basingsecryptocity/backups/stable-chat-20261119.
Live index SHA256: 338bcfb3bc222e554996867d7e6608f20ab482dd217d9d683c3309b5ff682efa.
Assets remain on server; do not prune old hashed files. No gameplay database snapshot is claimed.

## Acceptance checks
Desktop/mobile drag and collapsed map interaction, expanded window remains reachable on rotation; typing/dragging cause no root game renders. Two-user authorization tests cover sender/recipient/stranger/unauthenticated, duplicate actions, failure, stale snapshots and refresh persistence. Run lint, world tests, characterization, regressions, build and deployed health checks. Repository PowerShell health script unavailable unless pwsh is installed.
