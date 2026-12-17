# Plan

A 3D warehouse yard you can watch live: stored containers in their slots, trucks and forklifts moving, and click-for-details on everything. See [REFERENCE_NOTES.md](REFERENCE_NOTES.md) for what we took from the reference video.

## Decisions (defaults; change any of them before the phase that uses it)

| Topic | Decision | Why |
|---|---|---|
| Product name | **Yardline** (confirmed 2026-12-16; no agency branding) | The reference's name and logo belong to its author; we only borrow the layout and behaviour. |
| Departments | **One warehouse campus, 3 departments to start** (confirmed): **Dry Storage**, **Cold Chain** and **Cross-Dock**. Each has its own building, docks and storage zones; they share one road, gate and yard. A department switcher in the top bar (plus "All departments") flies the camera to it and filters the stats. | The reference's "site" switcher becomes a department switcher. A `Department` table and a layout config make adding a 4th department one entry. |
| Camera | Orthographic, isometric angle (yaw 45°, pitch ~35°), pan + zoom, eased fly-to on select/search. Rotation off by default. | Per brief. The reference looks perspective; ortho keeps sizes constant and reads cleaner. |
| Detail view | **Right-side panel** (not a centred modal) | Matches the reference and keeps the scene visible while you inspect. |
| Database | Prisma + **SQLite** file for dev; Postgres via switching `provider` + `DATABASE_URL` | Zero setup for `npm run dev`. Prisma can't read the provider from env, so the switch is one line, documented in the README. |
| Repo | npm workspaces: `apps/web`, `apps/server`, `packages/shared`; `git init` inside PR-9 | Per brief. One root `npm run dev` runs both apps with `concurrently`. |
| Units | 1 three.js unit = 1 metre; +X east, +Z south, Y up | Real container sizes (20 ft ≈ 6.1 × 2.6 × 2.4 m) make layout easy to reason about. |
| Palette | `#FFFFFF`/`#F4F4F2` ground, `#111111`/`#2B2B2B` buildings, roads and text, orange `#FF6A00` with tints `#FF8A3D`, `#FFB27A` and shade `#D94F00` | White/black/orange only, with flat colours and no gradients. |
| Boxes & pallets | Off-white/light-grey boxes on charcoal pallets; dry ISO containers in orange tints; **reefers are white** with a dark fridge unit | Keeps cargo inside the palette while staying readable. White reefers make the Cold Chain department obvious at a glance. |
| Container handling | Trucks back up to dock doors; forklifts lift the container or pallet off the side of the truck and carry it to its slot. Containers use **heavy** forklifts (container handlers); pallets use **light** ones. | Readable from an isometric view, and the forklift never has to vanish inside a building. |
| Truck waiting area | Six stalls in the south-east corner of the yard, used while a truck waits for a free dock | Fills the empty apron and gives the WAITING status somewhere to be. |
| Neighbourhood | Low white blocks and white low-poly trees outside the fence | Context without stealing attention; there's no green, so the palette stays white/black/orange. |
| Container handlers | **Side loaders**: the heavy machines carry a container lengthwise and slide it sideways onto a truck or into a stack with a top-lift spreader. They drive along the storage aisles and never turn inside them. | A 7 m machine can't turn in a 5.5 m aisle; side-shifting keeps every move believable from above. |
| Traffic | Vehicles keep left (as in Pakistan). Trucks reverse into docks from the yard lane. The waiting area is drive-through: in from the lane, out by a road along its north side and down beside zone X. | Trucks never need to turn on the spot, and the paths read like a real yard. |
| Motion timing | The server builds every movement as a timed script (path + lift/boom steps) in shared code. Clients replay it against the server clock, so every browser shows the same frame and a page reload joins mid-move. | The scene always matches the database. Animation is only the transition between DB states. |

## Campus layout

> **Phase 7 replaced the layout below.** The campus now has 9 departments in two facing rows; see "Phase 7 notes" at the end. The original 3-department sketch is kept for history.

### Original layout (Phases 1–6, approx. 200 × 110 m)

```
 road ════════════════════════════════════════════════════════════════  (trucks enter/leave here)
          ║gate
 ┌────────╨─────────────────────── fence ─────────────────────────────┐
 │  internal yard road (east–west) ─────────────────────────────────── │
 │  ┌─ DRY STORAGE ─────────┐  ┌─ COLD CHAIN ──┐  ┌─ CROSS-DOCK ────┐ │
 │  │ sawtooth roof          │  │ flat roof,    │  │ open canopy     │ │
 │  └─D1──D2──D3──D4─────────┘  └─C1──C2────────┘  └─X1──X2──X3──────┘ │
 │     apron                       apron              apron            │
 │  [Zone A] [Zone B]             [Zone R]           [Zone X]   forklift bay
 └──────────────────────────────── fence ──────────────────────────────┘
   trees around the fence, office blocks outside
```

- The **Dry Storage** department holds 20/40 ft dry containers in zones A and B.
- **Cold Chain** holds reefer containers in zone R.
- **Cross-Dock** holds pallets in zone X (fast turnover).

- **Slots**: id `Z-BB-TT` = zone, bay, tier (e.g. `A-01-03` is zone A, bay 1, tier 3). Each zone is a grid of bays; each bay stacks up to 3 tiers. Every slot has a fixed 3D position, which is stored in the DB and computed from one layout function in `packages/shared` so the server and client agree.
- **Waypoint graph** (shared): road-in → gate → queue → dock-approach(n) → dock(n); and forklift lanes dock(n) ↔ zone aisle ↔ bay. Movements are paths through this graph.

## Architecture

```
packages/shared   types (Container, Truck, …, MovementEvent), yard layout + waypoint graph, constants
apps/server       Fastify + Socket.IO + Prisma
                  GET /api/state   → full snapshot (zones, slots, containers, trucks, drivers, docks, forklifts, shipments, recent movements)
                  GET /api/containers/:id, /api/trucks/:id … (detail, incl. history)
                  simulator: state machine that drives trucks/forklifts; every step → DB transaction + socket event
apps/web          React + Vite + TS + Tailwind, R3F + drei, Zustand
                  store: entities by id (from snapshot) + live patches from socket
                  scene: Ground, Road, Fence, Trees, Warehouse, Docks, Zones, ContainersInstanced, Trucks, Forklifts
                  ui: TopBar(search, stats), RightPanel(ActivityFeed | DetailPanel), BottomTimeline, Filters, Loader
```

- **Truth lives in the DB.** On load the client renders `/api/state`. Socket events carry the new state of the entity *and* the path it took. The client animates along the path, then settles on the event's final state. If a client misses events it can re-sync from the snapshot.
- **Detail panels** use a registry, `{ container: ContainerDetail, truck: TruckDetail, dock: DockDetail, slot: SlotDetail, forklift: ForkliftDetail }`. Adding a type means adding one component and one registry line.
- **Rendering**: containers, boxes and pallets use `InstancedMesh` (one per geometry and material bucket). Picking uses `instanceId`. Hover and selection outlines use a separate outline mesh for the picked instance, not postprocessing over the whole scene. Trucks (≤ 12) and forklifts (≤ 6) are ordinary groups.
- **Models** are built from primitives in a `models/` folder, behind a single component per entity. A GLB can later replace a component's body without changing its callers.

## Phases (commit after each; run and verify before moving on)

1. **Static scene**: monorepo scaffold, ortho iso camera with pan and zoom, ground, road, fence, gate, trees, warehouse with docks, sample containers, trucks and forklifts, lighting and soft shadows in the white/black/orange theme.
2. **Data**: Prisma schema (Zone, Slot, Container, Truck, Driver, Dock, Forklift, Shipment, Movement), a seed (~60 containers, 8 trucks, 8 drivers, real cities), `/api/state`, and the scene rendering containers in their DB slots via instancing.
3. **Interaction**: hover outline, selection highlight, camera ease-to, and the right detail panel with Container, Truck, Dock/Slot and Forklift components plus history.
4. **Animation**: a path follower (Catmull-Rom smoothing, heading lerp at turns); truck arrive → dock → depart; forklift pick → carry → drop. Driven locally by a scripted demo first.
5. **Live**: a server simulator loop writes each step to the DB and emits it over Socket.IO; the client replaces the scripted demo with the live stream and reconnects with a resync.
6. **Polish**: stats, search with fly-to, status and zone filters, activity feed, shipment timeline, loading screen, a perf pass (200+ containers at ~60 fps), README.

## Verification each phase

`npm run dev`, open the app, check the console has no errors, take a screenshot with headless Chromium (Playwright) and look at it, and for phase 6 check the FPS with a 200+ container seed (`SEED_CONTAINERS=240`).

## Phase 6 notes

- **Stats cards:** in storage (items and slot fill), trucks on site (docks busy, trucks en route) and on-time arrivals (arrived within 30 minutes of the booked time). All three follow the department tabs.
- **Highlight filter:** status and zone chips grey out non-matching cargo in the instanced meshes, so filtering costs no extra draw calls.
- **Search:** containers, trucks, drivers, forklifts, docks and bays. Choosing a result selects it, and selection drives the camera.
- **Right panel:** the live activity feed when nothing is selected, the detail view otherwise. This keeps one panel and one place to look.
- **Bottom bar:** shipment timeline for a container, trip steps for a truck, and dock occupancy otherwise.
- **Performance:** with 257 stored containers the frame draws about 450 calls (it was 1,079) and about 258k triangles, including shadow and ambient-occlusion passes. Stored cargo is instanced (4 calls). Static scenery and truck bodies are merged per material at load by `StaticMerge`. Headless test browsers render on the CPU, so the 60 fps target has to be checked on a real GPU.
- **Database resets:** `npm run db:seed` clears and reseeds the data without touching the schema. Prisma refuses `db push --force-reset` from an automated agent without the user's consent, so `npm run db:reset` is for a person to run after a schema change.

## Resolved questions

- Name: **Yardline**, no agency branding.
- Scope: one warehouse with **departments** (3 now, expandable). This is not a set of multiple sites.

## Phase 7 notes: facing departments, 9 departments

Asked for on 2026-12-17: departments facing each other across the road, Bonded/Customs first, then all the other departments from the roadmap ("All 9" chosen). Login skipped for now; in-code models improved instead of GLB files.

```
 public road ═══════════════════════════════════════════════════════════════ (z −172)
      ║gate (x −103)
 ┌────╨──────────────────────────── fence ─────────────────────────────────────┐
 │ ║  BONDED   EMPTY    HAZMAT   PHARMA   PARCELS          (north row, docks face south)
 │ ║  B1-B3    E1-E2    H1-H2    M1-M2    V1-V3                          ║ loop
 │ ╠══ north lane (z −110) ═══════════════════════════════════════════════╣ road
 │ ║  [K][I]   [E]      [H]      [M]      [P]       ← storage strip       ║ (x 124)
 │ ║  ── median (z −65): kerb, shrubs, lamps ──      waiting stalls W1–W6 ║
 │ ║  [A][B]            [R]      [X]                                       ║
 │ ╠══ south lane (z −20) ═══════════════════════════════════════════════╣
 │    D1-D4             C1-C2    X1-X3     G1 pit  G2 spout
 │    DRY STORAGE       COLD     CROSS-DOCK  GRAIN (4 silos)   (south row, docks face north)
 └──────────────────────────────────── fence ───────────────────────────────────┘
```

- **One table drives cargo.** `CARGO_TYPES` in `packages/shared/src/types.ts` gives every cargo type its department, zone, handler (container handler, pallet forklift or conveyor), truck type, look and unit noun. A new department is: a row in `DEPARTMENTS`, its zones and docks in `layout.ts`, its cargo type in `CARGO_TYPES`, and a building style in `Buildings.tsx`.
- **Facing rows.** Each row has a lane and a dock face (`ROWS`). Routes are written once and take the row, so trucks and forklifts work the same on both sides. North-row buildings are the south-row builder turned half a turn.
- **Camera turn.** An orthographic iso camera only sees one side of a building, so the view can turn between north-east and south-west. A department, dock or docked truck turns it automatically.
- **New vehicles.** Delivery vans (Parcels) and grain tippers (Bulk / Grain). Tippers tip into an intake pit; a conveyor fills silo levels `G-bb-tt`; outbound grain loads from a spout. No forklifts in grain.
- **Customs.** Bonded containers are `HELD` on arrival. The simulator calls customs every few ticks: documents accepted (cleared), or a forklift moves the container to the inspection bay (zone I) and back once it passes. Only cleared containers are booked for pickup. The container panel shows the customs state; the highlight bar has a "Customs hold" chip.
- **Seed.** Default is now 180 stored items, so nine departments don't look empty; `npm run db:seed -- 90` gives the old density.
- **Removed:** the `__yard.preview()` dev script. The live simulator now covers every move it showed, and it would have needed rewriting for the new routes.

## Phase 8 notes: the city around the campus

- **Where things go.** The iso camera looks from the north-east or the south-west, so whatever lies north-east or south-west of the campus is in front of it in one of the two views. The tall city therefore sits **north-west** (to the side in both views), about 100 m from the fence. In front of the campus there is only flat farmland, the industrial estate's low sheds, and trees.
- **What's there.** A 7 × 6 block grid: towers downtown, mid-rise around them, flat-roofed houses with black water tanks on the edges, plus a mosque with four minarets, a telecom tower, a bazaar, two parks, a construction site with an orange tower crane, a suburb, an industrial estate east of the campus, a village to the south-east and a farmland patchwork. The highway now runs 2 km across the map.
- **Cost.** `City.tsx` builds everything straight into one merged geometry per material (about 15 draw calls), with fake soft shadows baked as one transparent mesh, because the real shadow map only covers the campus. Trees are two instanced meshes.
- **Traffic.** `Traffic.tsx`: about 70 cars and buses on fixed loops (`cityPlan.ts`). Every loop runs the same way round, so on a shared street the two loops use opposite lanes; traffic keeps left. Positions are a function of time, so one pass per frame updates all of them. Traffic never enters the campus or the stretch of highway the yard trucks use.
- **Not clickable.** The scenery has no pointer handlers, and its meshes have raycasting turned off. A click there simply clears the selection like a click on empty ground.

## Phase 9 notes: operations

- **History to look at.** The seed now writes the last 12 hours of dock visits (arrive → dock → leave) for a fleet of 41 trucks. About a third of today's stock arrived on those visits, and the outbound visits carried cargo that has since been delivered. The live simulator keeps adding to the same log.
- **Replay** (`GET /api/replay?at=`): the server rebuilds the yard at a past moment from the movement log, using each container's and truck's last event before that moment. Two rules keep it physically sensible: stacks are re-settled bottom-up so nothing floats, and only the latest arrival stands at the gate (earlier ones queue in the stalls). While replaying, the client ignores live events and reloads a live snapshot when you leave.
- **Dock schedule** (`GET /api/schedule`): visits are paired from docking and departure events. Trucks on their way have no dock yet (docks are given out at the gate), so they are listed by ETA instead of drawn on a dock row.
- **KPIs** (`GET /api/kpis`): per hour, trucks in and out, units stored and dispatched, dock use (docked minutes over all docks) and turnaround (gate to departure).
- **Alerts** (`GET /api/alerts`, pushed as `yard:alerts` when they change): late trucks, long waits, dock overstays, low batteries, plus grouped info for old stock and long customs holds. The simulator runs a whole visit in minutes, so the live thresholds are in minutes too.
- **Heatmap**: the bays turn into blocks as tall as their stacks, coloured on one orange ramp in six discrete steps (no gradient), by fill level or by the age of the oldest item.
- **Charts** follow the charting rules: one series per chart, no second axis, thin columns with rounded tops, hairline grid, the current (partial) hour in orange against charcoal, the peak labelled and the rest in tooltips, and a table view for every chart. On the schedule, orange means "at the dock now" and grey "finished", with plates printed inside the bars.


## Phase 10 notes: actions, reports, Urdu, tablets

- **Actions run on the simulator's queue.** The simulator already serialises every step through one promise queue; the API joins the same queue (`sim/actions.ts`), so a request is checked and applied against the yard as it is at that moment, never halfway through a forklift job. Rules match what the simulator itself does: only the top of a stack can be moved or collected, one pickup per bay per trip, bonded cargo leaves only once cleared, a tipper either delivers or collects, and a vehicle carries at most its load (1 container, 4 pallets, 3 cages).
- **Moves** go to a free, supported slot in the container's own zone (a held container in the inspection bay can go back to zone K). A forklift does the move like any other job, so it shows up in the scene.
- **Bookings** use a truck that is off site; the server picks one of the right type when none is chosen. **Add a truck** registers a truck and its driver off site; the simulator then books it like the rest of the fleet. Live events now carry changed drivers too, so other browsers see the new driver at once.
- **No login yet** (decided 2026-12-17), so every action is open to whoever has the page. Login and roles stay on the roadmap.
- **Reports:** CSVs start with a byte-order mark so Excel reads them as UTF-8, and any cell starting with `=`, `+`, `-` or `@` is prefixed with `'` so a spreadsheet cannot run it as a formula. The shift report is a plain page (`?report=shift`) laid out for A4; the browser's print dialog saves it as PDF, which avoids a PDF library.
- **Urdu:** keys are the English strings themselves (`lib/i18n.ts`, `lib/i18n.ur.ts`), so anything untranslated simply stays English. The layout stays left-to-right; each label is set to `unicode-bidi: plaintext`, so an Urdu sentence reads right to left inside its box while IDs and numbers keep their order. Inter has no Urdu letters, so those come from Segoe UI or Noto Naskh Arabic. Event messages from the server stay English: they are generated sentences full of IDs and place names. The interface remounts when the language changes; the 3D scene does not.
- **PKT:** every time is formatted in `Asia/Karachi` (UTC+5 all year), whatever the viewer's computer says.
- **Tablets:** checked at 1024 × 768 and 820 × 1180. The activity feed starts folded below 1100 px, the bottom bar steps aside while a panel is open on narrow screens, and touch screens get larger chips and buttons (`pointer-coarse`).

## Phase 11 notes: visual polish

- **Models stay in code** (decided 2026-12-17: no GLB files for now). The model components in `scene/models/` are still the place to drop a GLB in later.
- **Dock doors** (`scene/DockDoors.tsx`) roll up when a truck starts backing on and roll down after it leaves, at about two seconds for a full door. All doors are two instanced meshes (curtain and bottom seal), so they cost two draw calls. The cross-dock has an open canopy and no doors.
- **Truck lights** (`scene/models/TruckLights.tsx`): the indicator on the turning side blinks while a truck turns, and white reversing lights come on while it backs into a dock. They read the truck's own motion, so they work in live mode and in replay.
- **Workers** (`scene/Workers.tsx`): a guard at the gate, two people walking the central island, and a marshal beside every dock that has a truck on it. One instanced mesh per body part.
- **Dusk mode:** the moon button (or `?dusk=1`) dims the light to a neutral grey evening and lights the dock lamps, island lamps and about 40% of the city windows. The colours stay black, white and orange; the lamps are the only warm light.
- **FPS meter:** Shift+F (or `?fps=1`) shows frames per second, draw calls and triangles. On the test machine (software rendering, no graphics card) it reads about 1 fps, so the real figure has to come from a laptop.

## Phase 12 notes: tests, Docker, housekeeping

- **Tests use Node's own test runner** (`node --test` with `tsx`), so there is no test framework to install. `npm test` runs both files.
  - `packages/shared/test/routes.test.ts` builds every route a vehicle can be given: the arrival, gate to each of the 23 docks with each truck type that serves it, every waiting stall to every dock, every departure, and a forklift drop and pick at every storage slot. It samples each one every 100 ms and checks that no truck passes through a building, every truck stays inside the yard or on the public road, nothing jumps, and every route ends where the scene expects it.
  - `apps/server/test/simulator.test.ts` runs the real simulator for a minute on a scratch SQLite database seeded with 200 containers. Every 3 seconds, between simulator steps, it checks that no two containers share a slot, nothing floats above an empty slot, no two trucks share a dock, and every truck at a dock has one. At the end it checks that no step failed, the yard moved, and each forklift starts every job where its last one ended.
- **Postgres:** `src/db.ts` picks the driver from `DATABASE_URL` (`@prisma/adapter-pg` for Postgres, libSQL otherwise). The generated client still has to match, so the schema's provider stays `sqlite` in the repo and the Docker image switches it to `postgresql` at build time. Checked here: the schema validates and the client generates for Postgres. Not checked here: Docker is not installed on this machine, so `docker compose up` has not been run.
- **Docker:** three services (Postgres 17, the server on Node 24, the web build on nginx). nginx serves the built app and forwards `/api` and `/socket.io`, keeping the WebSocket upgrade. The server image installs only the server's packages; the web image only the web's.
- **Audit:** Prisma 7.10 pins `effect` 3.20.0, which has a ReDoS advisory. An npm override moves it to 3.22.6; `prisma validate`, `generate` and `db push` were re-run with it. `npm audit` is clean.
- **Line endings:** `.gitattributes` stores text as LF.
