# Argentiera

A calm, strategic **silver mine** to manage in the hills of Massa Marittima, Tuscany, between 1310
and 1335: prospect the hill, sink shafts and drive adits, follow the vein, timber the weak ground,
pump or drain the water, ventilate the far faces, raise and smelt the ore, sell the silver, and
answer to your partners under Massa's own mining code, the *Ordinamenta*.

A second mode, **the Hollow Mountain**, is fantasy and says so: the same mine manager on an
invented mountain with its own earth (a fire layer, living rock that grows back, a ley line, a
fallen star, dwarven halls, a sea of mana), its own hazards (heat, dream-damp, cursed veins,
creatures, and a deep that wakes as you dig deeper and greedier), its own means (runes, pump-golems,
water-spirits, frost runes, a delver's lantern), a guild of dwarves, kobolds, trolls, gnomes and
smiths, and the Mountain King's charter instead of the Ordinamenta. The historical mode stays the
default and stays sourced.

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

## Modes, toggles and presets

The title offers two modes. **Massa, 1310 (history)**: presets **Apprentice** (gentle water, no
collapses, kind prices, no deaths, no partners), **Master miner** (the mountain as it is),
**Agricola** (everything on and harsh, no guide). **The Hollow Mountain (fantasy)**: presets
**Wanderer**, **Delver**, **Deep King**. Each of these can be switched on or off by itself: water
(mana), bad air (dream-damp), falls of ground, drifting prices, shares and partners, the code (or
the charter), Agricola's machines (history), the waking deep, heat, creatures, cursed veins,
living rock (fantasy), deaths, the step guide.

## Balance

`node tools/balance.mjs 30`: 30 ventures a preset, played by the bot manager (`js/bot.js`, which
sees only what the player sees and closes a pit that has made nothing for two years):

| Preset | Ends (of 30) | Years (median) | Profit (median / mean) | Main metal (median) | Deaths a venture |
|---|---|---|---|---|---|
| Apprentice | closed 21, ruin 6, unworked 3 | 7.2 | 2,935 / 4,390 lire | 379 marks of silver | 0 |
| Master miner | closed 18, shares lost 12 | 6.3 | 0 / 474 lire | 461 marks | 0.67 |
| Agricola | closed 16, shares lost 14 | 2.8 | −447 / −34 lire | 98 marks | 0.30 |
| Wanderer | closed 22, ruin 8 | 5.0 | 4,273 / 8,904 crowns | (star-metal, crystals) | 0 |
| Delver | closed 24, shares lost 6 | 5.2 | 224 / 1,580 crowns | (star-metal, red gold) | 0.83 |
| Deep King | closed 18, shares lost 12 | 4.8 | −326 / 1,312 crowns | | 0.67 |

The bot never reaches 1335: it runs out of ore it can see and closes. A player who sinks deeper,
drives a drainage adit and keeps the partners paid does better; the presets order as they should.

## From OpenDorf and OpenDelve

Both games live on ingmmo.com and link here:

- **OpenDorf's mine building** opens `?from=opendorf&seed=<realm>-<q>-<r>&name=…&realm=…&realmName=…&mountains=<n>&peaks=<n>&back=<url>`:
  a mountain seeded by the realm and the tile, higher and harder the more mountains and snowy peaks
  surround it.
- **OpenDelve's mine room** opens `?from=opendelve&seed=<dungeon>-<x>-<y>&name=…&depth=<n>&back=<url>`:
  a deeper shift in the fantasy mode (the Hollow Mountain), deeper the deeper the room. OpenDorf
  opens the historical mode.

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
| `game/` | `mine.toml` (rocks, ores, products, machines, works, trades, toggles, presets), `params.toml`, `scenarios/massa.toml` (the massif's history, shares, rules with their sources, goals, names), `scenarios/kingdom.toml` (the fantasy mode), `i18n/` |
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
