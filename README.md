# Yardline

A live 3D view of one warehouse campus. Every stored container and pallet sits in its slot, trucks come through the gate, back up to the docks and leave, and forklifts move the cargo between trucks and storage. Click anything to see its details.

The campus has nine departments in two rows that face each other across a central storage strip:

| South row (seen from the north-east) | North row (seen from the south-west) |
| --- | --- |
| **Dry Storage**: 20/40 ft containers, zones A and B | **Bonded / Customs**: import containers under customs hold, zone K, inspection bay I |
| **Cold Chain**: reefer containers, zone R | **Empty Depot**: empty containers in tall stacks, zone E |
| **Cross-Dock**: pallets, zone X | **Hazmat**: drum pallets in a fenced zone H |
| **Bulk / Grain**: tipper trucks, intake pit, 4 silos (zone G) | **Pharma**: 2–8 °C pallets, zone M |
| | **Parcels**: delivery vans and parcel cages, zone P |

All of them share one gate, an access road and a loop road.

Around the campus is scenery that can't be clicked: a small city to the north-west with a mosque, a telecom tower, a market, a park and a construction site, plus city traffic, a suburb, an industrial estate, a village and farmland. Zoom out to see it.

## Run it

Requires Node 22 or later (tested on Node 26). To run it on Postgres in Docker instead, see [Run with Docker](#run-with-docker-postgres).

```bash
npm install
npm run dev
```

Then open http://localhost:5173.

On the first run the server creates the SQLite database at `apps/server/prisma/dev.db`, seeds it (180 stored items across 9 departments, a fleet of 41 trucks and drivers, 23 docks, 13 forklifts, and 12 hours of dock history for replay and the charts) and starts the simulator. The yard is moving within a few seconds.

| Port | What |
| --- | --- |
| 5173 | Web app (Vite). Proxies `/api` and `/socket.io` to the server. |
| 4000 | API and Socket.IO server (Fastify) |

## Using the app

- **Pan:** drag. **Zoom:** scroll wheel or the +/− buttons. The reset button returns to the home view.
- **Departments:** the department picker in the top bar flies the camera to a department and filters the stats, highlight chips, dock board and activity feed.
- **Turn the view:** the circular-arrows button turns the camera half a turn. The south row's docks face north-east and the north row's face south-west, so each row is seen from its own side. Picking a department, a dock or a docked truck turns the view for you.
- **Click** a container, pallet, truck, forklift, dock or storage bay to open its details on the right. The camera eases to it and follows it if it moves. Press `Esc` or click empty ground to close.
- **Search:** press `/`, type a container number, plate, driver name, forklift, dock or bay, then use the arrow keys and `Enter`.
- **Highlight:** the chips under the stats grey out everything except matching cargo, by status (stored, being loaded, booked for pickup, customs hold) and by zone.
- **Heatmap:** the second chip row swaps the cargo for one block per storage bay, coloured by how full it is or by how long its oldest item has been stored. Click a block to open the bay.
- **Replay:** the Replay button shows the yard as it was earlier. Drag the slider over the last 12 hours, press play (or Space) to watch it as a time-lapse at 2, 10 or 30 minutes per second, and "Back to live" (or Esc) to return. The stats, the scene and the feed all follow the replayed moment.
- **Operations:** the dock schedule (who was, is and will be at each dock over the last 3 hours, with trucks on their way) and performance charts per hour (trucks, cargo in and out, dock use, turnaround). Both have a table view.
- **Alerts:** the bell lists late trucks, trucks waiting long for a dock, docks busy too long, forklifts low on battery, cargo stored over 14 days and bonded cargo held over 48 hours. Trucks and forklifts with a warning carry an orange "!" in the scene. Click an alert to fly to it.
- **Bottom bar:** shows the shipment timeline for a selected container, the trip progress for a selected truck, and dock occupancy when nothing is selected.
- **Actions:** a container's panel has **Release hold** (bonded cargo), **Move** (pick a free slot; a forklift carries it over) and **Book pickup**. A truck that is off site has **Book a trip**. Operations → **Book shipment** books a truck to deliver, collect or both; **Fleet** lists every truck and adds new ones. Actions are off while replaying.
- **Reports:** Operations → **Reports** downloads the stock list and the movement log as CSV, and opens a one-page shift report that prints or saves as PDF (`?report=shift&hours=12`).
- **Language and time:** the اردو / EN button switches the interface between English and Urdu (remembered per browser). Event messages from the yard stay in English. All times are Pakistan time (PKT); the clock in the top bar shows it.
- **Dusk and FPS:** the moon button in the view controls switches to dusk (lamps and windows lit); `?dusk=1` opens in dusk. Shift+F, or `?fps=1`, shows frames per second, draw calls and triangles.
- **Tablets:** on screens narrower than about 1100 px the activity feed starts folded away (the **Live activity** button opens it), the stat cards shrink, and buttons grow for touch.

## Scripts

Run these from the repo root.

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the server and web app together |
| `npm run dev:server` / `npm run dev:web` | Starts one of them |
| `npm run db:seed` | Clears all yard data and seeds it again (180 stored items) |
| `npm run db:seed -- 240` | The same, with 240 containers |
| `npm run db:reset` | Recreates the tables from the schema, then seeds. Only needed after a schema change. |
| `npm test` | Runs all tests: route geometry (a few seconds) and a one-minute simulator run on a scratch database |
| `npm run test:routes` | Only the route geometry tests |
| `npm run typecheck` | Type-checks every workspace |
| `npm run build` | Production build of the web app |

Stop `npm run dev` before seeding, and start it again afterwards. The simulator keeps some state in memory and picks the new data up on start.

### Environment variables (server)

| Variable | Default | Meaning |
| --- | --- | --- |
| `PORT` | `4000` | Server port |
| `DATABASE_URL` | `file:apps/server/prisma/dev.db` | Database connection |
| `SIM` | on | `SIM=0` turns the simulator off, which leaves the yard static |
| `SEED_CONTAINERS` | `180` | How many containers the seed creates when no count is given |
| `LOG_LEVEL` | `info` | Fastify log level |

## Switching to PostgreSQL

SQLite needs no setup, so it is the default. The server picks the database driver from `DATABASE_URL`: a `postgres://` or `postgresql://` URL uses Postgres, anything else uses SQLite. To run against your own Postgres:

1. In `apps/server/prisma/schema.prisma`, change `provider = "sqlite"` to `provider = "postgresql"`.
2. Set `DATABASE_URL=postgresql://user:pass@localhost:5432/yardline` and run `npm run dev`. The `predev` step generates the client and creates the tables, and the server seeds an empty database.

The schema uses plain strings for statuses and types, and the code has no raw SQL, so it runs unchanged on both databases.

## Run with Docker (Postgres)

```bash
docker compose up --build
```

Then open http://localhost:8080. Compose starts three containers:

| Service | What |
| --- | --- |
| `db` | Postgres 17. Data is kept in the `pgdata` volume between runs. |
| `server` | The API, Socket.IO and the simulator. The image switches the schema to Postgres, creates the tables on start and seeds an empty database. |
| `web` | The production build of the web app, served by nginx, which forwards `/api` and `/socket.io` to the server. |

`docker compose down` stops it; `docker compose down -v` also deletes the data, so the next start seeds a fresh yard. Change the database password in `docker-compose.yml` before putting it on a public server.

## How it works

```
packages/shared   Types, campus layout (zones, slots, docks, roads), the motion system and truck/forklift routes
apps/server       Fastify + Socket.IO + Prisma, the seed, and the yard simulator
apps/web          React + Vite + Tailwind, React Three Fiber + drei, Zustand
```

- **The database is the truth.** On load the browser fetches `/api/state`, which holds every zone, slot, container, truck, driver, dock, forklift, shipment and recent movement, and renders it.
- **The simulator** (`apps/server/src/sim`) runs continuously. It books trips, sends trucks through the gate, assigns docks or a waiting stall, sends forklifts to unload and load, and sends trucks away. Each step writes a `Movement` row, updates the affected records, and emits one `yard:event` over Socket.IO with the changed rows and the motion to play.
- **Motions** are timed scripts (drive along a path, turn, lift, side-shift, wait) built on the server from shared route code. Browsers replay them against the server clock, so every client shows the same frame, and a page reload joins a move halfway through. The scene settles on the database state when the motion ends.
- **Live updates** carry a sequence number. If a client misses one, or reconnects, it reloads the snapshot and replays what it buffered.
- **Operator actions** (`POST /api/containers/:id/release`, `/api/containers/:id/move`, `/api/bookings`, `/api/trucks`) run on the simulator's own queue (`apps/server/src/sim/actions.ts`), so they never race a forklift or a truck. Each one checks the yard as it is at that moment, answers `{ ok, message }` or `{ ok: false, error }`, and is logged and pushed like any other event.
- **Detail panels** use a registry in `apps/web/src/ui/detail`. To add an entity type, write one component and add one line to the registry.
- **Rendering:** stored cargo uses `InstancedMesh` (a handful of draw calls for any number of containers). Static scenery and truck bodies are merged into a few meshes per material at load (`StaticMerge`). With 257 stored containers the scene draws about 450 calls per frame, including shadow and ambient-occlusion passes.
- **Models** are built from primitives in `apps/web/src/scene/models`, one component per vehicle. A GLB can later replace a component's body without changing its callers.

### Dev helpers

In development, the browser console has `__yard`:

- `__yard.world.getState()` and `__yard.ui.getState()`: the stores.
- `__yard.gl()` returns the renderer, for checking `info.render.calls`. `__yard.scene()` returns the scene.

## Notes

- `package.json` lists `allowScripts` for Prisma and esbuild so their install scripts run under npm's script allow-list.
- Prisma 7.10 pins `effect` 3.20.0, which `npm audit` flags. `package.json` overrides it to 3.22.6, the fixed release, so `npm audit` is clean. Remove the override once Prisma ships with a fixed version.
- Line endings are stored as LF (`.gitattributes`), so Windows and Linux checkouts match.
- Docs: [docs/REFERENCE_NOTES.md](docs/REFERENCE_NOTES.md) (what the reference video shows), [docs/PLAN.md](docs/PLAN.md) (decisions and phases) and [docs/ROADMAP.md](docs/ROADMAP.md) (ideas for later).
