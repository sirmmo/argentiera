# Argentiera

A calm, strategic **silver mine** to manage in the hills of Massa Marittima, Tuscany, between 1310
and 1335: prospect the hill, sink shafts and drive adits, follow the vein, timber the weak ground,
pump or drain the water, ventilate the far faces, raise and smelt the ore, sell the silver, and
answer to your partners under Massa's own mining code, the *Ordinamenta*. A fantasy option opens
dwarven halls, glowing crystals and starsilver below the old workings.

**Play:** https://ingmmo.com/argentiera/ (Italian, English, German)

Built on [OpenStrata](https://github.com/sirmmo/openstrata)'s mine engine; a sibling of
[ArchaeoDig](https://ingmmo.com/archaeodig/), [OpenDorf](https://ingmmo.com/opendorf/) and
[OpenDelve](https://ingmmo.com/opendelve/).

## How it plays

- **The hill, cut open.** The mountain is drawn in voxels, cut away along a section so its face
  shows the rock: what you have seen is bright, the rest dark; ore shows only once seen. The blue
  line is the water table. The massif is made by running its history forward (beds, an intrusion,
  a fault, veins, a skarn, erosion, the weathered gossan, the water table, old pits), seeded.
- **Prospect**: survey the hillside for signs, try the dowsing rod (Agricola thought it worthless),
  dig trial pits, assay what you have seen.
- **Plan the workings**: shafts, adits, drainage adits, drifts, raises and winzes, stopes, air
  shafts: tap where each starts and where it goes, give it a crew, timber it as it goes, set fires
  against hard rock. Headings are narrow and quick; stopes take the ore out.
- **The mountain fights back**: water comes in below the table, more the deeper you go and in the
  wet months; air goes foul far from the openings and low down; untimbered weak rock falls; veins
  pinch out; prices drift.
- **Support and machines**: timber; bailing buckets and the windlass (attested at Massa), and
  Agricola's machines of 1556 (horse whims, suction and rag-and-chain pumps, water-wheel pumps,
  fans, bellows), each needing its men and horses; drainage adits.
- **People**: miners, carriers, machine men, smelters; pay, food, shifts; morale.
- **Works and market**: sorting, washing, the smelting furnace and the cupel that refines silver
  out of the lead; silver, lead and copper sold at drifting prices.
- **The Ordinamenta**: the pit's 32 *trente*, your 8 of them; partners called to pay, who lose their
  share after 8 days; three quarters of the shares for costly works; 15 paces between pits; two
  shifts; the strap on the rope; a house over a valuable pit; unworked pits lost; wage claims; the
  pits a drainage adit serves pay for it. Every rule is cited, rubric by rubric, in
  [DATA.md](DATA.md).
- **Scoring**: silver produced, profit, years worked, goals, and the men's safety: deaths are told
  plainly, named, and remembered in the report.
- **First-time clarity**: a step guide for each phase, labelled gauges (the pit's chest, your purse
  and shares, the silver price, water, air, timber, people), the goals always shown on a wide
  screen, a card for every spot of the hill, and "what needs you" when work stops.

## Toggles and presets

Presets: **Apprentice** (gentle water, no collapses, kind prices, no deaths, no partners),
**Master miner** (the mountain as it is), **Agricola** (everything on and harsh, no guide), **The deep
halls** (fantasy). Each of these can be switched on or off by itself: water, bad air, falls of
ground, drifting prices, shares and partners, the Ordinamenta, Agricola's machines, fantasy,
deaths, the step guide.

## From OpenDorf and OpenDelve

Both games live on ingmmo.com and link here:

- **OpenDorf's mine building** opens `?from=opendorf&seed=<realm>-<q>-<r>&name=…&realm=…&realmName=…&mountains=<n>&peaks=<n>&back=<url>`:
  a mountain seeded by the realm and the tile, higher and harder the more mountains and snowy peaks
  surround it.
- **OpenDelve's mine room** opens `?from=opendelve&seed=<dungeon>-<x>-<y>&name=…&depth=<n>&back=<url>`:
  a deeper shift, the fantasy massif, deeper the deeper the room.

Each linked mine is kept in a save slot of its own (`opendorf.mines`, `opendelve.mines`, six each);
your own mine (`argentiera.save`) is never written by a link. A "Back to your realm" (or dungeon)
link goes home. The title screen lists the linked mines kept. Two secret achievements mark the
first visit from each. (`js/links.js`, `tests/links.test.mjs`.)

## Layout

| | |
|---|---|
| `index.html`, `style.css` | the page |
| `js/main.js` | the screens, panels, guide, gauges, time, report |
| `js/view.js` | the hill in three.js, on OpenStrata's renderer |
| `js/links.js` | links from OpenDorf and OpenDelve, and their save slots |
| `js/codex.js` | the codex: Agricola's woodcuts and quotations |
| `js/bot.js` | a manager that plays by the engine's commands (tests, balance) |
| `js/achievements.js`, `achievements.json` | achievements (openachievements) |
| `game/` | `mine.toml` (rocks, ores, products, machines, works, trades, toggles, presets), `params.toml`, `scenarios/massa.toml` (the massif's history, shares, rules with their sources, goals, names), `i18n/` |
| `codex/` | 17 public-domain woodcuts from *De re metallica* (Wikimedia Commons) |
| `models/` | Kenney's crystal and ghost (CC0), as OpenDelve uses them |
| `vendor/` | OpenStrata (`tools/vendor-openstrata.sh`), three.js r160 and its GLTF loader, openachievements |
| `tools/` | `balance.mjs`, `trace.mjs`, `fingerprints.mjs`, `ascii.mjs`, `playthrough.mjs`, `blocklists.sh`, `assemble.sh`, `wavedash.sh`, `itch.sh`, `store/` |
| `store/` | store art and the listing |

## Develop

No build step. Node 22 for the tests (this server's own node is too old: use Docker):

```sh
docker run --rm -u $(id -u):$(id -g) -v $PWD:/w -w /w node:22-slim npm test
node tools/balance.mjs 20          # the bot at every preset: profit, years, ends, deaths
node tools/fingerprints.mjs        # record seeded ventures' fingerprints (when the rules change on purpose)
sh tools/vendor-openstrata.sh      # copy the engine in from ../openstrata
python3 -m http.server 8000        # and open http://localhost:8000/
```

The play-through (`tools/playthrough.mjs`) plays the scenario to its end in a browser, as a
person would, on desktop or a phone, in Italian or English, checking that no dialog lacks a way
out, that no text is a code's junk, and (with `BLOCKLIST=` from `tools/blocklists.sh`) that no
element would be hidden by an ad blocker.

Deploy: the Pages workflow publishes to https://ingmmo.com/argentiera/; the Wavedash and Itch
workflows upload by hand (`wavedash.toml`'s `game_id` is empty until the project exists).

## Sources and licence

Sources, with how sure each is: [DATA.md](DATA.md). Code GPL-3.0-or-later (see `LICENSE`). The
woodcuts are in the public domain; Kenney's models and textures CC0; Newsreader and Barlow
Condensed under the SIL Open Font License (`fonts/`); three.js MIT; openachievements MIT.
