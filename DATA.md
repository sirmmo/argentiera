# Argentiera: sources, data and how sure we are

Argentiera is a game, not a reconstruction. This file says where its history, its rules and its
numbers come from, and how much weight each one can bear.

**Confidence marks.** **[high]**: read in a primary source, or in a solid secondary source, that was
fetched and read for this game. **[medium]**: from a secondary or encyclopaedic source. **[low]**:
plausible but not corroborated. **[game]**: the game's own choice, made for play, with no source
behind the number.

Quotations are verbatim from the text named, never reconstructed. Latin is quoted from the OCR
of the 1850 edition, normalised in brackets where the OCR is wrong.

## The two works

### The Ordinamenta of Massa {#ordinamenta}

*Ordinamenta super arte fossarum rameriae et argenteriae civitatis Massae* (the 1850 edition's
title; the heading of the text reads "Infrascripta sunt ordinamenta facta (super) Arte fossarum
Ramerie et Argenterie Civitatis Masse"). [high]

- **What it is.** The fourth book (*distinctio*) of the general town statute of Massa Marittima,
  the *Constitutum Comunis et Populi Civitatis Massae*: 86 rubrics (*capitula*) on the silver and
  copper pits. Bonaini, *Avvertimento*, p. 633: "ottantasei capitoli". [high]
- **Date.** A layered text: a base, amended by dated additions of 1294, 1298, 1299, 1300, 1303,
  1310, 1311 and 1324 (read in the text). Bonaini says it reached its extent "quale ottenne nel
  1310"; the Raveggi and Tanzini bibliography dates the edited text 1294–1328; Willecke places it
  in the town law of 1225–1335. The game says "in force around 1310". [high]
- **Manuscript.** A parchment codex of the *Constitutum*, moved from Massa to the Florentine
  Archivio delle Riformagioni (now in the Archivio di Stato di Firenze), as Bonaini wrote in 1850.
  The modern shelfmark was not checked. [high for Bonaini's statement]
- **Editions.** F. Bonaini, *Archivio storico italiano* VIII (1850), Appendice 27, pp. 631–699
  (public domain scan: https://archive.org/details/archiviostorico71unkngoog); reprinted 1861/1874
  and by Baudi di Vesme (1877); A. Panella, C. Casella, N. Rodolico (eds.), Firenze 1938, with a
  facsimile; S. Baldinacci and G. Fabretti, Firenze 1989, with an Italian translation; D.
  Hägermann and K.-H. Ludwig, *Europäisches Bergrecht in der Toscana*, Köln–Wien 1991 (Latin with
  German translation). Study: R. Willecke, "Das Bergrecht von Massa Marittima (1225–1335)", *Der
  Anschnitt* 31 (1979), pp. 124–132. [high, from the bibliography of R. Raveggi and L. Tanzini,
  *Bibliografia delle edizioni di statuti toscani*, Firenze 2001, and Willecke, both read]
- **Use.** Every rule of the game's partnership and the code's constraints come from the rubrics
  below, read in the 1850 text (Bonaini's rubric and page numbers; Willecke's rubric list agrees).

### Agricola, De re metallica (1556) {#agricola}

Georgius Agricola, *De re metallica libri XII* (Basel, 1556), translated by Herbert Clark Hoover
and Lou Henry Hoover (London, 1912). The text used: Project Gutenberg eBook #38015
(https://www.gutenberg.org/ebooks/38015), whose licence reads: "This eBook is for the use of anyone
anywhere at no cost and with almost no restrictions whatsoever." [high]

- **Use.** The machines (Book VI), timbering and fire-setting (Book V), prospecting and the
  divining rod (Book II), assaying (VII), sorting and washing (VIII), smelting (IX), the ailments
  and accidents of miners (VI); the codex's short quotations (in English, verbatim, with their
  book); the machines' place in the game.
- **A caution the game keeps.** Agricola describes German mines of the 1550s, two centuries after
  the Ordinamenta. The code mentions the hoisting rope, adits (*buctinum*), drainage passages,
  fire-setting, furnaces and charcoal; it does not mention pumps, horse whims, fans or bellows.
  That they were absent from Massa in 1310 is an argument from silence [low], but the game marks
  those machines "Agricola, 1556", and the toggle *Agricola's machines* switches them off for a
  stricter 1310. Hoover's footnotes do not mention Massa or any Italian mining code (the whole text
  was searched). [high]
- **Hoover's footnote on mining law** (Book IV, note 6), used for context only: "The earliest of
  these charters are those of the Bishop of Trent, 1185; that of the Harz Miners, 1219; of the town
  of Iglau in 1249." [high]

## The Ordinamenta in the game

Each rule is one of the engine's rule kinds (`vendor/openstrata/src/minegame.js` `RULE_KINDS`),
switched on in `game/scenarios/massa.toml` with its numbers and the anchor here (`cite`). The tests
(`tests/rules.test.mjs`) check that every rule cites an anchor in this file. The toggle *The
Ordinamenta* switches them all off.

### Shares and partners {#ord-shares}

- **Source.** The partners of a pit are the *partiarii*, together the *comunitas fovee*; a share is
  a *trenta* (Bonaini, glossary: "Sembra che significhi carato, azione di società", a guess); shares
  are sold with a handshake ("palmegiata") and a small coin, the "denarius Dei" (Rubric XVII);
  Rubric XXXI speaks of the holders of "xxiiii trentas", so a pit had at least 24. [high]
- **In the game.** The pit has 32 trente, the player holds 8 [game: the total is unknown; 32 is
  one of Agricola's divisions, "into eight shares, or into sixteen or thirty-two" (Book IV), and
  at least the code's 24]. Every 3 months the accounts are drawn up: a call when the chest is below
  the reserve, a share-out at the year's end of what is above it [game: Agricola says contributions
  and distributions were made "four times each year" in his day (Book IV); the code's own period is
  not in the passages read].

### Contributions and their deadline {#ord-contributions}

- **Source.** Rubric XIIII (p. 646): a partner who neither works his share nor pays his part of the
  expenses is summoned by the master and the *portitor*; he has **8 days** to work, pay, or give
  surety; else "sua pars diete [dicte] fovee remaneat comunitati diete [dicte] fovee" (his share
  stays with the pit's community). [high]
- **In the game.** A partner who fails a call loses his trente to the pit, which offers them to
  the player at the call's price. The player who cannot pay loses trente the same way, and the
  venture ends when none are left. A partner pays a call with a chance from his "reliability"
  [game].

### Unworked pits are lost {#ord-unworked}

- **Source.** Rubric I (p. 637): a mark on a new pit holds for three working days; once it is built
  and begun, leaving it unworked for **one month and three days** loses all rights. Rubric XI
  (pp. 644–646): a pit not worked for **one year and three days** loses its rights; **five years and
  three days** if it is lined (*morata*, added May 1324); **ten years and three days** with a house
  built over it; war stops the clock; the proof of work is the pit's expense book. [high]
- **In the game.** A new pit must be worked by the end of its second month (the game counts whole
  months); once work has begun, 13 idle months lose it; with a house over the pit, 120. A warning
  comes a month before. The lined pit and war are not modelled.

### Fifteen paces between pits {#ord-boundary}

- **Source.** Rubric I: a new pit may be placed at **15 paces** (*passus*) from an existing one,
  or at **10 paces** where the workings run below 12 paces' depth, measured "ad planum et
  arhipendolum". [high] Rubric V: where two pits hole through, the *magistri curie* set a dividing
  line. [high]
- **In the game.** The neighbouring pits (*Fossa di Lapo*, *Fossa del Poggio*: invented names)
  hold the hill's edges; no working may come within 22 m of their claims, 15 m below 18 m' depth.
  A pace is taken as about 1.48 m, the Roman *passus* [low: the Massetan pace is not given in the
  passages read].

### Three quarters of the shares decide {#ord-majority}

- **Source.** Rubric XXX: decisions on works, leases and agreements bind everyone if "tres partes
  de qnatuor [quatuor]" of the partners agree; Willecke: "Beschlüsse bedürfen einer
  Dreiviertelmehrheit der Gewerken". [high]
- **In the game.** A machine or work costing 50 lire or more [game] needs three quarters of the
  trente in favour. The player's trente vote yes; a partner votes yes when the chest can bear the
  cost without a call, or when he trusts the pit. A refusal says how many trente were for it.

### Two shifts {#ord-shifts}

- **Source.** Rubric XLIII: every pit is worked "ad duas postas" (in two shifts) "secundum modum
  antiquum", except pits in dispute; fine 100 soldi. [high]
- **In the game.** Two shifts are the norm; one shift is fined 5 lire (100 soldi) a month worked.

### The working week {#ord-week}

- **Source.** Rubric XXXIIII: masters and workers go up to the pits on Monday before nones and stay
  until Saturday morning; fine 20 soldi. Rubric XXXVII: a hired worker who leaves without the
  master's licence forfeits his agreed wage. [high]
- **In the game.** A month's work is reduced by 15% for the days off (Sunday, Saturday afternoon,
  Monday morning) [game: the share; the feast days are not counted].

### The strap on the rope {#ord-strap}

- **Source.** Rubric XXXVIII: every pit keeps on the hoisting rope "unam corrigiam sive cinghiam
  amplam et cum fibbia" (a broad strap or belt with a buckle), so that one going down or up can
  buckle himself in, "ut securius ingredi valeat foveam et exire"; fine 10 soldi a pit without
  one. [high]
- **In the game.** With the code on, every winder carries the strap (half a lira [game]) and
  nobody falls from the rope; with the code off, a man may fall from it (a small chance a winder
  and month [game]).

### A house over a valuable pit {#ord-house}

- **Source.** Rubric L (p. 666): a pit whose *trenta* is worth **60 lire** or more must have over
  its mouth a house of stone and timber with a covered roof; a hut ("capanna") is not enough; the
  reason given is harm to people's goods on the Pozzoia hill "prout actenus… vidimus evenire". [high]
- **In the game.** When a trenta is worth 60 lire (its price, or the chest and stock shared out
  among the trente), the masters order the house (Works); unbuilt after 6 months it is fined 5
  lire a quarter [game: the rubric's penalty is not in the passages read]. With the house, the pit
  keeps its rights ten years unworked (Rubric XI).

### Wage claims {#ord-wages}

- **Source.** Rubric XL: collectors must bring their claims against defaulting partners within
  six months, or lose them; workers' wage claims follow the same rules; the clerk writes each
  week's expenses in the pit's book every Saturday or Sunday "et non in cedulis", so that no fraud
  can be done; any partner may see the book. [high]
- **In the game.** When the chest cannot pay the wages, what is short is owed to the men (morale
  falls), paid first as money comes in; a claim older than six months lapses. The *pit's book*
  panel is the accounts.

### Water and drainage {#ord-water}

- **Source.** Rubric LI: water in the pits of the Poczorio hill is drawn off or led away as the
  masters decide, and the pits that benefit pay the cost. Rubric LII: "propter aquam partiarii
  fovearum substinent magnum danpnum"; a drainage passage (*viaggium*) may be driven without
  anyone's consent. Rubric LIII: the masters seal the open mouths of old adits so water cannot
  enter. Rubric VII: maliciously letting water into another pit is fined 25 lire. [high]
- **In the game.** A drainage adit may pass the neighbours' boundary; once it is 20 m long [game],
  the two neighbouring pits pay 1.5 lire a month each [game] for the water it keeps from them.

### Fire-setting {#ord-fire}

- **Source.** Rubrics V–VI: a pit with no connection to another may fire-set at will; a connected
  one needs the masters' licence, granted on Saturday only, to light "ab ora nona", so the smoke
  clears over Sunday; lighting without licence is fined 100 lire, and **a death from it is punished
  as homicide**. Agricola, Book V: "the fire being driven by the draught into the vein, separates it
  from the rock which, however hard it may be, often becomes so softened as to be the most easily
  breakable of all." Agricola, Book VI, on the fumes: miners burn the wood on Friday evening "and
  they do not descend into the shafts nor enter the tunnels again before Monday". [high]
- **In the game.** A plan may use fire-setting: hard rock (hardness 1.2 or more) digs faster, and
  costs a lira of wood a month. With the code on, it is lit on Saturday afternoon: a smaller gain
  (×0.75 of the work [game]) and no fumes at the face; with the code off, more gain (×0.6) but the
  face's air is fouled.

### Other rubrics, for context (not rules in the game)

- Rubric II: a pit may be opened on private land; the owner is compensated at a value set by the
  three *magistri curie* within 8 days. Rubric III: the *Capitaneus populi* and the judge may hold
  no share. Rubric XXXII: a master or worker who hides a rich streak from the partners is fined 100
  lire and painted on the wall of the communal palace. Rubric XLII: the ore was divided among the
  partners in kind, each heap with a parchment tag bearing its owner's name. Rubric XLV: no ore may
  be carried off the hill without licence. Rubrics LXX–LXXI: copper counts as fine within 35 lb a
  thousand; refined copper is stamped "M". Rubric LXXV: two sworn assayers of silver ores, elected
  each January. Rubric LXXVI: the charcoal measure is checked by the commune. Rubrics
  LXXII–LXXIII: smelters keep the furnace burning from Monday to Saturday morning. [high]
- **Not found in the code**: any rule on timbering (timber appears only as the pit's goods, Rubric
  XI), and any tithe or royalty to the commune (it lived on fines, the copper gabelle, weighing and
  concessions). The game therefore has no timber inspection and no commune's share, though the
  engine could do both. [high that they were not found in the passages read]

## The setting

### Geology {#geology}

- **The district.** Cu-Pb-Zn(-Ag) veins with quartz gangue and pyrite or mixed-sulphide bodies:
  "il modello filoniano appare largamente dominante nell'area di Massa e Montieri, e si presenta con
  mineralizzazioni a solfuri di zinco, piombo, rame e ferro ed associata ganga quarzifera" (ISPRA,
  Parco delle Colline Metallifere, Geologia) [medium-high]. "The main ore mineralogy includes
  galena, argentian tetrahedrite, sphalerite, pyrite, and chalcopyrite", with galena and argentian
  tetrahedrite "the main silver-carriers" (Chiarantini et al., *Minerals* 11 (2021) 97) [high].
  The Ligurian units (flysch and ophiolites) lie over the Tuscan limestones; ores sit near their
  contact; lead-zinc(-copper) skarns at Serrabottini (Benvenuti, Boni, Meinert, 32nd IGC field
  guide B18, 2004) [high].
- **In the game.** A section 140 m wide and 110 m high (`game/scenarios/massa.toml`): phyllites at
  the base, the *Calcare cavernoso* (a Triassic cavernous limestone: its presence at Massa is
  [low], from search snippets only), a massive limestone, Ligurian shales on top; a later porphyry
  intrusion; a fault carrying a vein of silver-bearing galena in quartz; a second vein of mixed
  sulphides; a copper skarn against the limestones; the oxidised zone (a rusty gossan where the
  veins reach the surface); a groundwater table; old pits on the outcrop. A simplified sketch, not
  a survey of a real hill [game]. Rock hardness, strength and permeability are relative and the
  game's own [game]; the cavernous limestone is wet (karst), the shales and phyllites weak.
- **Grades.** Silver at 220 g a tonne in the richest galena ore, 280 in its gossan, 130 in the
  mixed ore; lead 6%; copper 4% in chalcopyrite [game, of a plausible order; no grades of the
  medieval Massa ores were found].
- **Old pits.** "Le aree di Serrabottini e di Niccioleta (Massa Marittima) sono costellate di
  antichi pozzi" (ISPRA); Etruscan workings for galena and chalcopyrite near Lake Accesa and
  Serrabottini (Rocchi, Masotta, Rocchi, *Periodico di Mineralogia* 92, 2023) [high]. In the game,
  old pits sit on the outcrop, some flooded.

### History {#history}

- Silver mining in the district from before the 10th century (open-pit workings at Cugnano),
  expanding in the 11th–12th; mining castles at Rocca San Silvestro, Rocchette Pannocchieschi and
  Cugnano (G. Bianchi, "The Silver Rush in Tuscany's Wild West", *Expedition* 53.2, 2011) [high].
- Massa a free commune c. 1225–1335; its own coinage from 1317; taken by Siena in 1335 (the
  capitulation formalised in 1336); mining abandoned after the plague of 1348 (it.wikipedia
  *Massa Marittima*; ISPRA) [medium-high]. The scenario runs from 1310 to the end of 1334 and ends
  with Siena's taking of Massa.
- German miners came to Massa (citizenship lists of 1231–1302, after Opet, in Willecke) [medium].
- Names of people are common Tuscan names of the time in the form "X di Y" [game]; the partners and
  the neighbouring pits are invented.

### Money and prices {#money}

- **Money of account.** 1 lira = 20 soldi = 240 denari; the code's fines are in lire and soldi
  "denariorum" [high]. The gold florin (1252) was worth 1 lira at first and far more by 1300; a rate
  for 1310–1335 was not verified [low].
- **A scale from the code.** Advisers paid 18 denari a consultation in town, 3 soldi riding out to
  a hill (Rubric LVII); the masters judging a holing-through 8 soldi a day and night (Rubric V); a
  good pit's trenta worth 60 lire or more (Rubric L) [high].
- **In the game.** Wages a month: a miner 3 lire, a carrier or machine man 2, a smelter 2.5 [game:
  of the order of Florentine building wages, where masons earned about twice what labourers did
  (Ridolfi and Vasta, *The real wages of the workers of the Dome of Florence*, 2025) [high for that
  ratio]; no Massetan miner's wage was found]. Silver 14 lire a mark (the Florentine mark taken as
  238.6 g), lead 1.4 and copper 8 lire a hundredweight of 100 pounds (339 g) [game: in proportion,
  not prices found for Massa]. Prices drift by a random walk pulled back to their base [game].
- **Units.** A mark of silver ≈ 239 g [medium]; the Florentine pound ≈ 339 g [medium].

### Machines and works {#machines}

- **Attested c. 1310** (Ordinamenta): the hoisting rope and windlass, buckets, adits and drainage
  passages, fire-setting, furnaces and charcoal [high].
- **Agricola, 1556** (Book VI): the horse whim ("raises burdens once and a half as large again as
  the two machines first explained"), suction pumps in stages, rag-and-chain pumps worked by men
  ("Human strength cannot draw water higher than this…") or by horses ("worked by thirty-two
  horses; eight of them work for four hours, and then these rest for twelve hours"), water-wheel
  pumps, fans and bellows [high]. Rates, lifts, reaches, costs and crews are the game's own [game].
- **Dressing and smelting**: sorting at long tables "by men, but also by boys and women"; washing in
  buddles; smelting; refining silver out of the lead in the cupel (Agricola, Books VIII–X) [high].
  Recovery and charcoal costs are the game's own [game].

### The mountain fights back {#hazards}

- **Water.** Hoover, Book VI, note 1: "Until early in the 18th Century, water formed the limiting
  factor in the depth of mines." [high] In the game, water comes in below the table in proportion to
  the depth and to the rock's permeability, more in the wet months (October to March [game]); it
  runs out of an adit's mouth; pumps lift it [game numbers].
- **Bad air.** Agricola, Book VI: "then the air does not replenish itself. In such a case it weighs
  heavily on the miners, causing them to breathe with difficulty, and sometimes they are even
  suffocated, and burning lamps are also extinguished." [high] The code fined a pit that took
  another's air (Rubric V) [high]. In the game: fresh air from the openings for 20 m, fading over
  14 m; two openings 10 m apart in height make a draught; bad air settles low [game].
- **Falls of ground.** Agricola, Book V: "if the vein is soft, and the hanging and footwall rock are
  likewise soft, the tunnel requires frequent strong timbering" [high]. In the game, weak rock falls
  unless timbered; timber rots in some five years, faster when wet [game].
- **Veins pinch out**: by the geology's noise [game].

### The human cost {#human-cost}

- Agricola, Book VI: "It remains for me to speak of the ailments and accidents of miners, and of the
  methods by which they can guard against these, for we should always devote more care to
  maintaining our health, that we may freely perform our bodily functions, than to making profits."
  On dust: "If the dust has corrosive qualities, it eats away the lungs, and implants consumption in
  the body; hence in the mines of the Carpathian Mountains women are found who have married seven
  husbands, all of whom this terrible consumption has carried off to a premature death." On falls:
  "sometimes workmen slipping from the ladders into the shafts break their arms, legs, or necks, or
  fall into the sumps and are drowned". [high]
- The mining castles' inhabitants: "Physical traces of these activities are evident in the
  pathology of the inhabitants' skeletal remains" (Bianchi 2011) [high]. At Allumiere (alum miners,
  15th–16th c.), "The highest frequencies were recorded for degenerative diseases (86%)" (Baldoni et
  al., *PLoS ONE* 13(10): e0205362, 2018) [high, comparative].
- No mortality figures for medieval Massa were found. The game's chances of death are its own
  [game]. Deaths are told plainly, each with a name, kept in the memorial and the report; the toggle
  *Deaths* makes accidents injure instead.

## The fantasy mode: the Hollow Mountain {#fantasy}

**Everything in this mode is invented for play** [game]. It is a second scenario
(`game/scenarios/kingdom.toml`) on the same engine, chosen at the title screen and the default when
the game is opened from OpenDelve; the historical mode stays the default and stays sourced. The
game labels it as fantasy on the title, the setup, the welcome and the codex, and makes no
historical claim about it. What it shares with Massa is the engine's mechanics, given other names:

| Engine | Massa (history) | The Hollow Mountain (fantasy) |
|---|---|---|
| liquid in the workings | groundwater | mana (`liquid`), and a sea of mana in a cavern |
| bad air | choking air, deaths | dream-damp (`gas`, effect "sleep": the diggers slow, nobody dies of it) |
| support | timber | runes (dearer, fading slower) |
| shares | 32 trente, the Ordinamenta | 24 stones, the Mountain King's charter |
| money | lire | crowns |

What only the fantasy mode has (each an engine feature a scenario switches on with data, and a
toggle the player can switch off):

- **Its earth.** A fire layer (emberstone, rock `heat`) at the root; deep-rock, black slate, a
  moonlime full of mana; **living rock** (rock `regrow`) that grows back into workings without
  runes; a **ley line** (rock event `ley`) that makes the ores near it richer; a **fallen star**
  (event `impact`): a bowl on the flank, shattered rock, star-metal beneath; veins of
  **moonsilver** and **adamant**; cursed **blood-gold**; **glowing crystal** geodes; the dwarves'
  **halls** and natural **caverns**, one of them a sea of mana.
- **Its hazards.** **Heat** near the fire layer and with depth: past 55% a face cannot be worked,
  between 35% and 55% a digger may be burned; **frost runes** (machine kind `cooler`) cool it.
  **Creatures** in the old halls and caverns stop the diggers until warded (kobolds are not
  afraid). **Cursed veins** (ore `curse`, `hungry`) wake the deep and may take a digger.
  **Dream-damp** makes the diggers drowsy. **The waking deep** (`awakening`): it rises 0.25 a month
  for every 10 m the workings reach below 20 m and 0.35 for every cell of ore taken, falls 0.4 a
  month and 12 with an offering (15 crowns); past 30 the mountain trembles (falls of ground three
  times as likely for a while), past 55 creatures come up where the workings are deepest, past 80
  more; at 100 the venture ends.
- **Its means.** A dwarven lift (deep winding), a pump-golem (no wages), a water-spirit (pumps
  from any working), enchanted bellows, frost runes, the **delver's lantern** (prospecting kind
  `lantern`: shows ore within 12 m of the workings).
- **Its guild** (roles with a `work` and traits): **dwarves** dig hard rock 1.7 times as fast and
  want ale; **kobolds** are cheap, slower, and fearless; **trolls** carry as three; **gnomes** mind
  machines as two; **smiths** smelt.
- **Its goals**: 150 marks of moonsilver, 20 ingots of star-metal, two halls opened, the deep never
  past 60, fifteen years.

### The Mountain King's charter (invented)

- **The stones** {#charter-stones}: the mountain held by a council of 24 stones, the player with 6;
  calls when the chest is low, a stone lost to the council by one who has not paid by the
  thirteenth day; a share-out at the year's end.
- **The council** {#charter-council}: two thirds of the stones decide a work costing 60 crowns or
  more.
- **The tithe** {#charter-tithe}: a tenth of all metal smelted goes to the Mountain King.
- **The oath** {#charter-oath}: not to dig below 80 m; broken, it wakes the deep by 25.
- **The feast** {#charter-feast}: a feast for the council each year (30 crowns): spirits rise;
  missed, they sink and the deep stirs.
- **Work it or lose it** {#charter-unworked}: work begun within three months; a mountain left a
  year unworked goes back to the King.

The look is OpenDelve's (lavender stone, a dark violet sky; Kenney's crystal and ghost, CC0). The
fantasy mode's dangers are invented; the historical mode tells real mining's, with its sources.

## Images {#images}

The codex's 17 woodcuts are from Agricola, *De re metallica* (1556), in Wikimedia Commons' category
"De re metallica Mining Heritage CD JPG": scans of the 1950 Dover reprint of the Hoover edition,
each tagged `{{PD-old-100}}` (checked on every file page). Credit: "Georgius Agricola, *De re
metallica* (Basel, 1556), woodcut; scan via Wikimedia Commons (Hoover 1912 edition / Dover 1950
reprint), public domain." They were resized to 720 px for the game.

| File | Book, Hoover's illustration | Commons |
|---|---|---|
| book2-divining-rod-prospecting.jpg | II, 40 | https://commons.wikimedia.org/wiki/File:Book2-1.jpg |
| book5-vertical-shafts-and-tunnel.jpg | V, 103 | https://commons.wikimedia.org/wiki/File:Book5-1.jpg |
| book5-fire-setting.jpg | V, 120 | https://commons.wikimedia.org/wiki/File:Book5-4.jpg |
| book5-timbering-shaft.jpg | V, 123 | https://commons.wikimedia.org/wiki/File:Book5-5.jpg |
| book5-timbering-tunnel-with-drains.jpg | V, 125 | https://commons.wikimedia.org/wiki/File:Book5-6.jpg |
| book6-windlass.jpg | VI, 161 | https://commons.wikimedia.org/wiki/File:Book6-12.jpg |
| book6-horse-whim.jpg | VI, 165 | https://commons.wikimedia.org/wiki/File:Book6-15.jpg |
| book6-suction-pumps-three-stage-water-wheel.jpg | VI, 185 | https://commons.wikimedia.org/wiki/File:Book6-29.jpg |
| book6-rag-and-chain-pump-horse-driven.jpg | VI, 193 | https://commons.wikimedia.org/wiki/File:Book6-33.jpg |
| book6-rag-and-chain-pump-hand-cranked.jpg | VI, 194 | https://commons.wikimedia.org/wiki/File:Book6-34.jpg |
| book6-ventilation-fan.jpg | VI, 204 | https://commons.wikimedia.org/wiki/File:Book6-41.jpg |
| book6-ventilation-bellows.jpg | VI, 208 | https://commons.wikimedia.org/wiki/File:Book6-45.jpg |
| book7-assay-furnace.jpg | VII, 223b | https://commons.wikimedia.org/wiki/File:Book7-2.jpg |
| book7-assay-balances.jpg | VII, 265 | https://commons.wikimedia.org/wiki/File:Book7-14.jpg |
| book8-ore-sorting-table.jpg | VIII, 268 | https://commons.wikimedia.org/wiki/File:Book8-1.jpg |
| book8-ore-washing-buddles.jpg | VIII, 301 | https://commons.wikimedia.org/wiki/File:Book8-23.jpg |
| book9-smelting-blast-furnaces.jpg | IX, 357 | https://commons.wikimedia.org/wiki/File:Book9-1.jpg |

The Commons numbering of Book VI is one off Hoover's; the captions identify each picture. The
icons and the achievements' badges are cut from these woodcuts. The block textures
(`textures/atlas.png`) are Kenney's (CC0), from ArchaeoDig.

## What is not known, and what the game invents

- The number of trente in a Massa pit, and what *trenta* exactly meant.
- The period and amount of the calls; the market prices of silver, lead and copper at Massa; the
  wages of Massetan miners; the grades of their ores.
- Whether Massa used pumps or horse whims in 1310 (the code is silent).
- Any death rate for medieval Massa.
- The pace (*passus*) in metres, at Massa.
