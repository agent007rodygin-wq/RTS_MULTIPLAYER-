# Railway freight implementation plan

> Use the executing-plans skill to implement and verify each step.

**Goal** — Run player-owned trains from existing stations along connected rails, including oil and stone supply chains.

**Architecture** — Route planning and cargo accounting are deterministic. PocketBase owns purchases, timestamps and in-flight cargo. The client renders confirmed trips and lets the station owner configure and launch them.

- [x] Test and implement ordered routes across reciprocal rail connections and platform footprints.
- [x] Test and implement wagon capacity and atomic recipe loading from the manifest.
- [ ] Integrate the route and manifest into PocketBase with station ownership, scheduled arrivals and transactional production and economy updates.
- [ ] Add the station window and world-map animation through their existing entry points.
- [ ] Run integration, browser and build checks. Publish a release scoped to railway changes and verify the live service.
