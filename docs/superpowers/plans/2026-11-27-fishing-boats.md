# Fishing boats implementation plan

> Execute in order and verify each checkpoint against the approved shipyard design.

**Goal** — Own and pilot fishing boats on the shared river network.

- [ ] Test river connectivity, random destinations, single-tile ponds and recovery after route breaks.
- [ ] Test the authoritative boat state, cooldowns, catch, prices, hold capacity and return settlement.
- [ ] Add the PocketBase migration and transactional command handlers for fleet and navigation.
- [ ] Integrate destroyed-boat recovery and drop settlement into the existing game damage flow.
- [ ] Wire the fleet modal, public map renderer, manual control HUD, sonar and view-gated sale animation.
- [ ] Verify two-account visibility, concurrency, reconnects, both fishing modes and visual states in staging.
