# Reference notes

Source: `WhatsApp Video 2026-12-09 at 10.17.46 PM.mp4` (phone screen recording of an X post, 86 s, 480×1072 portrait).
The app itself occupies only a ~480×280 strip in the middle of the phone screen, so small UI text is **not legible**; layout, shapes, colours and motion are.
Frames were extracted every 2 s (`ref/frame_001..043.jpg`); cropped, 2× upscaled contact sheets are in `ref/crop_01..08.jpg`.
Frames 1–42 show the warehouse concept. Frame 43 is an unrelated video that X autoplayed next and is ignored.

We use the video as a reference for **layout and behaviour only**. We do not copy its name, logo or blue branding.

## Overall composition

- A full-bleed 3D scene with floating white UI cards laid over it. There is no sidebar and no solid chrome, apart from a thin white top bar.
- The look is very bright and high-key: an almost-white ground with a faint cool tint, soft ambient occlusion and soft contact shadows. The main colour comes from the buildings and highlights (blue in the reference; ours will be orange and black).
- Some close-up shots use a tilt-shift or depth-of-field blur at the frame edges.

## Camera

- A high three-quarter view looking down at about 35–45°. It looks like a narrow-FOV perspective camera, which reads almost isometric. (Our brief asks for a true orthographic isometric camera.)
- The camera **flies smoothly** between targets:
  - from the overview to a close-up of the dock face (frames ~5–14);
  - to follow a selected truck along the road and through the yard;
  - **between different sites**: choosing another site in the top-bar dropdown flies to a different warehouse (blue sawtooth hub, white cold-chain shed, robotics DC).
- It zooms in tightly enough that single forklifts and boxes fill the view, and also pulls out far enough to see a whole site with neighbouring office blocks.
- A small vertical toolbar on the right edge of the scene has zoom +/-, rotate, reset view and locate icons.

## 3D scene and models (all clean low-poly with bevelled edges)

- **Warehouse**: a long hall with a **sawtooth roof** (several parallel ridges), blue roof and walls with white trim, and a round logo badge on the roof. Variants include a white/grey flat-roof cold-chain shed with dark outline edges and a dark glass office block at one end.
- **Dock doors**: a row of 4–8 framed roll-up doors along one long side. Each opening shows stacked cardboard boxes inside, with a small dock-number plate above.
- **Yard**: a large paved apron in front of the docks. The far side has light kerbs and a fence (glass-like panels on posts, in a pale green-white tint). Low-poly lollipop trees are spaced along the fence and around the lot.
- **Road**: a wide light-grey road with dashed white lane markings runs past the site. An entrance cut in the fence acts as the gate.
- **Background**: white multi-storey office blocks at the edges, with no detail.
- **Trucks** (rigid box trucks or semis): a cab plus a long white box body with a logo. Colour variants: blue cab with a blue/white box; white cab with teal stripes; white with orange stripes; white with navy. They have chunky wheels and visible windows.
- **Forklifts**: a yellow body, dark mast and overhead guard, a seated operator, and forks carrying a pallet of boxes or a blue crate. Some are **parked in a row** (a fleet bay of 3–4 yellow forklifts).
- **Cargo**: kraft-brown cardboard boxes stacked in clusters on pallets, blue plastic crates or bins, a teal 20 ft shipping container, and open-frame pallet racks filled with boxes.
- **Markers**: blue map-pin icons floating above specific pallets or containers (points of interest / tracked items).

## Selection and highlighting

- A selected object gets a **coloured disc or ring on the ground** under it and a **floating pill label** above it (for example, a truck ID).
- When a truck is selected, a **route line** is drawn on the ground: a solid thick line for the path ahead plus a dotted trail down to a pin at the destination (for example, its dock).
- Hover feedback was not visible (no cursor in most frames), apart from small cursor icons near objects.

## UI panels

### Top bar (thin, white, full width)
- On the left, a logo (cube icon) and product name.
- In the centre, a wide search field: *“Search orders, trucks, forklifts, pallets, shipments…”*.
- On the right:
  - a **site selector** chip (coloured square icon, site name and a small address subtitle) that opens a dropdown of ~6 sites, each with an icon, name, a small utilisation bar and a count;
  - a green **“Live 09:4x”** badge;
  - a refresh icon;
  - the user's avatar with name and role (“Operations Manager”).

### Stat cards (three floating cards under the top bar, top-left)
- **Stock on hand** (e.g. 1,412 / 610 / 990 / 1,730 / 3,310, which changes per site), with a small delta.
- **Trucks on site** (1–4).
- **On-time delivery %** (96.6 %, 98.2 %, 96.0 %, 95.9 %).
- Each card has an icon chip on the left, a big number, and a tiny caption or delta.

### Right detail card (floating, ~25 % width, top-right)
Its content depends on what is selected:
- **Site** (default): site name and address, a status pill, a 2×2 stat block (stock on hand with a progress bar, trucks on site with a progress bar, inbound today, outbound), then an **inventory list** (icon, item name, qty, status pill: green “In stock”, orange “Low stock”), then a **forklift fleet** row with a progress bar.
- **Truck** (e.g. “TRK-2401”): an icon, the ID and a subtitle, a status pill, a full-width **progress bar** (loading / route progress), then key-value rows (carrier, driver, origin → destination, ETA, cargo, dock, load %).
- **Forklift** (e.g. “FL-07”): a status pill, a green progress bar (battery or task), then rows (operator, task, load, location, battery…).
- **Inventory item** (e.g. “Safety helmet”): an icon, a status pill, then rows (quantity, location, SKU, last movement…).
- The header has small pin, expand and close icons.

### Bottom-left: Shipment tracking card (wide)
- A title row, “Shipment Tracking”, with a shipment ID on the right.
- A **5-step horizontal stepper**: *Order Confirmed → Picked → Loading (n/n) → In Transit → Delivered*. It uses filled circles joined by a line, a highlighted current step, and a time under each step.
- Next to it, a mini shipment card with a truck or plane icon, an ID like `WMP-78442`, the route and a status pill.

### Bottom-right: Operations list card
- Tabs **Docks · Forklifts · Trucks** with counts, and a “view all” link.
- Each row has an ID with a sub-label, a coloured dot and location (“Bay 1”, “Dock 3”), a status pill (green, blue or orange), a mini progress bar and a chevron.

### Style of the UI
- White cards with large radius (~12–16 px) and a soft, diffuse shadow, over the bright scene.
- Small, dense sans-serif text. Numbers are bold and dark. Labels are grey.
- Status pills: green = OK / in stock / on time, orange = warning / low stock / delayed, blue = in progress.

## Motion and behaviour seen

1. Trucks drive along the road, turn in through the gate, cross the yard, and **reverse up to a dock door**. Other trucks pull out and leave.
2. Forklifts drive between a truck's rear and the box stacks, **carrying a pallet on raised forks**, and drop it at a stack. Idle forklifts wait in the fleet bay.
3. Selecting a truck focuses the camera on it and shows its route line and its detail card. The stepper at the bottom updates to that truck's shipment.
4. Site switching uses a camera fly-over to another building, and the stats and cards update.
5. The stepper fills step by step over time (Loading → In Transit → Delivered), so it is live.
6. Numbers in the stat cards change when the site changes.

## Takeaways for our build

| Reference | Our version |
|---|---|
| Blue buildings and highlights | **Black/charcoal** buildings and roads, **orange** containers, docks, highlights and selection |
| Kraft boxes and blue crates | Orange-family containers; off-white and light-grey boxes on charcoal pallets |
| Yellow forklifts | Orange body, black mast |
| Perspective-ish camera | True **orthographic isometric** camera, with pan, zoom and fly-to |
| Ground ring + pill label + route line | Same ideas in orange: hover = orange outline, selected = stronger outline, ground ring and label, camera eases to it |
| Site card / truck card / forklift card | Per-entity detail components (Container, Truck, Dock/Slot, Forklift) in one **right-side panel** |
| 5-step shipment stepper | Bottom timeline: Dispatched → Loading → In Transit → Delivered (plus container lifecycle in the detail panel) |
| Docks / Forklifts / Trucks list | Right-panel **live activity feed** + filters |
| Multiple sites | **Out of scope** (a single yard), unless requested |
