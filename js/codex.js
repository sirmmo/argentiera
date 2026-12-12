// The codex: woodcuts from Georgius Agricola, De re metallica (Basel, 1556), in the Hoover
// translation (1912), from Wikimedia Commons (public domain, {{PD-old-100}}: scans of the 1950
// Dover reprint). Each with its book, Hoover's illustration number (the 1912 page), its Commons
// page, and a short quote from Hoover's text, verbatim (Project Gutenberg eBook #38015). DATA.md
// lists them all. The machines are those of German mines in 1556, two centuries after Massa's
// code: the game says so wherever it shows them.

const C = (id, file, book, illus, commons, quote = null) => ({ id, file, book, illus, commons: `https://commons.wikimedia.org/wiki/File:${commons}`, quote });

export const CODEX = [
  C('dowsing', 'book2-divining-rod-prospecting.jpg', 'II', 40, 'Book2-1.jpg', 'Therefore a miner, since we think he ought to be a good and serious man, should not make use of an enchanted twig, because if he is prudent and skilled in the natural signs, he understands that a forked stick is of no use to him'),
  C('shafts', 'book5-vertical-shafts-and-tunnel.jpg', 'V', 103, 'Book5-1.jpg'),
  C('fire', 'book5-fire-setting.jpg', 'V', 120, 'Book5-4.jpg', 'the fire being driven by the draught into the vein, separates it from the rock which, however hard it may be, often becomes so softened as to be the most easily breakable of all.'),
  C('timber_shaft', 'book5-timbering-shaft.jpg', 'V', 123, 'Book5-5.jpg', 'If a vein is soft and the rock of the hanging and footwalls is weak, a closer structure is necessary'),
  C('timber_tunnel', 'book5-timbering-tunnel-with-drains.jpg', 'V', 125, 'Book5-6.jpg', 'if the vein is soft, and the hanging and footwall rock are likewise soft, the tunnel requires frequent strong timbering'),
  C('windlass', 'book6-windlass.jpg', 'VI', 161, 'Book6-12.jpg', 'Two robust men turn the windlass, each having a wheelbarrow near him, into which he unloads the bucket which is drawn up nearest to him'),
  C('whim', 'book6-horse-whim.jpg', 'VI', 165, 'Book6-15.jpg', 'raises burdens once and a half as large again as the two machines first explained'),
  C('suction', 'book6-suction-pumps-three-stage-water-wheel.jpg', 'VI', 185, 'Book6-29.jpg', 'the lower one lifts the water of the sump and pours it out into the first tank; the second pump lifts again from that tank into a second tank, and the third pump lifts it into the drain of the tunnel.'),
  C('ragchain_horse', 'book6-rag-and-chain-pump-horse-driven.jpg', 'VI', 193, 'Book6-33.jpg', 'This machine, which draws water from a shaft two hundred and forty feet deep, is worked by thirty-two horses; eight of them work for four hours, and then these rest for twelve hours'),
  C('ragchain_hand', 'book6-rag-and-chain-pump-hand-cranked.jpg', 'VI', 194, 'Book6-34.jpg', 'Human strength cannot draw water higher than this, because such very heavy labour exhausts not only men, but even horses; only water-power can drive continuously a drum of this kind.'),
  C('fan', 'book6-ventilation-fan.jpg', 'VI', 204, 'Book6-41.jpg', 'then the air does not replenish itself. In such a case it weighs heavily on the miners, causing them to breathe with difficulty, and sometimes they are even suffocated, and burning lamps are also extinguished.'),
  C('bellows', 'book6-ventilation-bellows.jpg', 'VI', 208, 'Book6-45.jpg', 'Stagnant air, both that which remains in a shaft and that which remains in a tunnel, produces a difficulty in breathing'),
  C('assay_furnace', 'book7-assay-furnace.jpg', 'VII', '223b', 'Book7-2.jpg', 'By tests of this kind miners can determine with certainty whether ores contain any metal in them or not'),
  C('balances', 'book7-assay-balances.jpg', 'VII', 265, 'Book7-14.jpg', 'Unless these tests have been carefully applied before the metals are melted out, the ore cannot be smelted without great loss to the owners'),
  C('sorting', 'book8-ore-sorting-table.jpg', 'VIII', 268, 'Book8-1.jpg', 'the work of sorting the crude metal or the best ore is done not only by men, but also by boys and women. They throw the mixed material upon a long table, beside which they sit for almost the whole day, and they sort out the ore'),
  C('washing', 'book8-ore-washing-buddles.jpg', 'VIII', 301, 'Book8-23.jpg', 'To smelt waste together with an ore involves a loss, for some expenditure is thrown away'),
  C('smelting', 'book9-smelting-blast-furnaces.jpg', 'IX', 357, 'Book9-1.jpg', 'Wherefore smelting is necessary, for by this means earths, solidified juices, and stones are separated from the metals so that they obtain their proper colour and become pure'),
];

/** The woodcut that shows each machine (for the machines' panel). */
export const MACHINE_CODEX = { windlass: 'windlass', whim: 'whim', suction: 'suction', ragchain: 'ragchain_hand', horsepump: 'ragchain_horse', wheelpump: 'suction', fan: 'fan', bellows: 'bellows' };
