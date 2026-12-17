# Yardline roadmap (ideas for later)

Noted on 2026-12-17. Status is kept up to date below each heading: **Done** items say which phase built them.

Items marked **(you)** came from you. The rest are my suggestions.

---

## 1. Departments facing each other across the road (you)

**Done in Phase 7.**

**Today:** all 3 departments sit in one row on the north side of the internal yard road, and their storage zones are on the south side.

**Idea:** the internal road runs through the middle of the campus as a spine. Two departments face it from the north and two from the south, with their dock doors opening onto the road from both sides.

```
 public road ═══════════════════════════════════════════════════════════
                ║ gate
 ┌──────────────╨──────────────── fence ───────────────────────────────┐
 │   [Zone A][Zone B]                     [Zone R]                      │
 │  ┌── DRY STORAGE ──────┐            ┌── COLD CHAIN ──┐               │
 │  └─D1──D2──D3──D4──────┘            └─C1──C2─────────┘   waiting     │
 │ ═══════════════════ internal spine road (two-way) ══════  area      │
 │  ┌─X1──X2──X3──────────┐            ┌─K1──K2─────────┐               │
 │  └── CROSS-DOCK ───────┘            └── 4th DEPT ────┘               │
 │   [Zone X]                             [Zone ...]       forklifts    │
 └─────────────────────────────────── fence ───────────────────────────┘
```

- **Why:** it looks like a real logistics park, uses the space better, and makes room for a 4th department without stretching the campus sideways.
- **What changes:**
  - building and zone positions in `packages/shared/src/layout.ts`
  - truck routes, including reversing into docks on both sides of the road
  - forklift lanes, with storage behind each building
  - the waiting area, and the camera's home view
- **To decide first:** which department becomes the 4th (see section 2), and whether storage zones stay outside (open yard) or partly move inside the buildings.

## 2. More departments we could add (you asked)

**Done in Phase 7:** all six were added (Bonded/Customs, Empty Depot, Hazmat, Pharma, Parcels, Bulk/Grain).

The ones that fit a Pakistani logistics yard best, with what each brings to the scene:

| Department | What it holds | What's new in the app |
| --- | --- | --- |
| **Bonded / Customs** (dry port) | Import containers held until customs clears them | A "Customs hold" status, an inspection bay, and a "cleared" step in the timeline. Very realistic for Pakistani dry ports. **My first pick for the 4th.** |
| **Empty Container Depot** | Empty containers waiting to be returned or reused | Tall stacks (5 high), a reach-stacker machine, and the shipping line as a field. Cheap to build: it reuses container models. |
| **Hazmat / Dangerous Goods** | Chemicals, gas cylinders, batteries | A fenced, separated area with hazard placards, plus rules about which slots can hold what. |
| **Pharma** | Medicines at 2–8 °C | Like Cold Chain but with pallets, temperature readings and "excursion" alerts. |
| **E-commerce / Parcels** | Small parcels for city delivery | Vans instead of trucks, conveyors and parcel counts. More movement, smaller items. |
| **Bulk / Grain** | Rice, wheat, sugar | Silos and tipper trucks. Very different visually, and most work to model. |

My suggested order: Bonded/Customs → Empty Depot → Hazmat. These three reuse most of what already exists.

## 3. Small static city around the warehouse (you)

**Done in Phase 8.**

**Idea:** the warehouse sits a little outside a small low-poly city. The city is there to look good: nothing in it can be clicked, and it doesn't come from the database. All warehouse movement stays exactly as it is.

- **What's in it:** city blocks of mixed heights, a few landmark buildings (a mosque, a tower, a small market), streets with lamp posts, a park, and a highway linking the city to the warehouse road. Trucks then visibly arrive from that highway.
- **Ambient traffic:** a few cars and buses on city roads, on simple loops. They're decoration only, not data.
- **Style:** the same white / light grey / charcoal palette, with orange used only for small accents. The city should never compete with the warehouse.
- **Distance:** a stretch of open land or a green belt between city and warehouse. The camera's home view still frames the warehouse; zooming out shows the city.
- **Performance:**
  - The city is instanced and merged into a few draw calls.
  - It doesn't cast shadows on the warehouse.
  - It fades into the background at the edges.
  - Clicks pass straight through it.
- **Code:** a separate `scene/city/` folder, generated from a fixed seed so it always looks the same. GLB buildings can replace it later.

## 4. My other suggestions

### Operations (most useful for real users)
- **Done in Phase 9.** **Replay / time slider:** every movement is already stored, so we can scrub back and watch what the yard looked like at 10:00 this morning. A strong demo feature.
- **Done in Phase 9** (as a dock schedule). **Dock appointments:** a simple calendar of which truck is booked at which dock and when, with late trucks flagged.
- **Done in Phase 9.** **Alerts:** a truck late beyond its slot, a container stored too long (dwell time), a forklift battery low, a dock busy too long. Shown as a bell icon plus a highlight in the scene.
- **Done in Phase 9.** **Heatmap view:** colour bays by fill level or dwell time, to spot crowded and idle areas at a glance.
- **Done in Phase 9.** **KPIs over time:** truck turnaround time, dock use per hour, containers in and out per day, as small charts.
- **Done in Phase 10.** **Actions from the UI:** book a shipment, add a truck, move a container, release a customs hold. Right now everything is simulated; this would make it usable as a real tool.

### Product
- **Skipped for now (your call on 2026-12-17).** **Login and roles:** admin, yard operator and viewer.
- **Done in Phase 10.** **Urdu / English toggle,** and times shown in Pakistan time (PKT).
- **Done in Phase 10** (CSV, plus a printable shift report for PDF). **Reports:** export daily movements and stock as CSV or PDF.
- **Done in Phase 10.** **Tablet layout** for supervisors walking the yard.

### Visual polish
- Proper 3D models (GLB) for trucks, forklifts and buildings. The code is already set up for this. *(Your call on 2026-12-17: keep the in-code models for now.)*
- **Done in Phase 11.** Dock doors that open and close, indicator lights on trucks at turns, small worker figures near the docks.
- **Done in Phase 11.** An optional dusk mode (darker sky, building lights on) that stays within the black/white/orange palette.

### Technical housekeeping
- Check 60 fps on a real laptop GPU, and add a small on-screen FPS meter in dev mode. *(FPS meter done in Phase 11: Shift+F. The laptop check is yours.)*
- **Done in Phase 12.** Tests for the simulator and route geometry (no truck crosses a building, no two vehicles book the same slot).
- **Done in Phase 12** (written; not yet run on a machine with Docker). Docker Compose with Postgres, so it can be deployed to a server.
- **Done.** Add `.gitattributes` to stop the CRLF/LF warnings on Windows.
- **Done in Phase 12** (npm override to the fixed `effect`; drop it when Prisma updates). Update Prisma when a release fixes the `effect` audit warning.

---

## Suggested order when we come back

1. Departments facing each other, together with the 4th department (Bonded/Customs). One layout change covers both.
2. The static city around the campus.
3. Replay slider and alerts.
4. GLB models and visual polish.
5. Login, actions from the UI and deployment.
