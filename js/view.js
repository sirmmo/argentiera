// The mine in three.js, on OpenStrata's renderer (vendor/openstrata/src/render.js): the massif as
// voxels, cut away along the section so its face shows the rock, and the workings driven back
// into it from the face. What the player has not seen is drawn darker and without its ore; water
// stands in the workings at its level; timber, machines, miners, the surface works, the plans and
// the water table are boxes in the same voxel space. Labels are DOM elements laid over the canvas.
import { createView } from '../vendor/openstrata/src/render.js';

const SLOTS = ['soil', 'sand', 'gravel', 'stone', 'brick', 'mudbrick', 'wood', 'ash', 'clay', 'rubble', 'turf'];
const hex = (rgb) => rgb.map((c) => Math.round(c * 255).toString(16).padStart(2, '0')).join('');
const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
const FANTASY_TINT = [0.62, 0.58, 0.78];   // OpenDelve's lavender stone

export function createMineView(THREE, canvas, E, o = {}) {
  const view = createView(THREE, canvas, { atlas: o.atlas, slots: SLOTS, sky: o.sky || '#c9dbe6', particles: false, maxPixelRatio: 1.5, fog: [260, 520], far: 900, maxDist: 320, minDist: 12, panUp: true, outline: true, tile: 1 });
  const M = E.M;
  let st = null; let S = null; let dug = null; let Y = 0; let D = 2;
  const labels = o.labels || null;
  let fantasy = false;
  const models = { crystal: null, ghost: null };
  const fx = new THREE.Group(); view.root.add(fx);

  function palette() {
    const MS = st.massif;
    const units = [null]; const mats = [null]; const topsoil = [false];
    for (const id of MS.rockIds.slice(1)) {
      const r = M.rocks[id];
      units.push(fantasy && id !== 'soil' ? mix(r.rgb, FANTASY_TINT, 0.35) : r.rgb); mats.push(r.material); topsoil.push(id === 'soil');
    }
    const incl = MS.oreIds.slice(1).map((id) => M.ores[id].rgb);
    return { units, mats, topsoil, incl, turf: fantasy ? [0.3, 0.42, 0.3] : [0.38, 0.52, 0.24] };
  }

  const depthOf = (c) => { const k = E.KIND_OF[st.kind[c]]; return k === 'stope' || st.taken[c] >= 0.99 ? D + 1 : D; };
  /** The voxels as drawn now: unit, ore, tone, dug, from the mine's state. */
  function compose(out) {
    const MS = st.massif; const { nx, ny, nz } = MS;
    const rubble = MS.rockIds.indexOf('rubble');
    for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) {
      const c = x + st.g.nx * z;
      const known = st.known[c] > 0; const open = st.open[c];
      const deep = open ? depthOf(c) : 0;
      for (let y = Y; y < Math.min(ny, Y + D + 2); y++) {
        const i = x + nx * (y + ny * z);
        let u = MS.rock[i]; let inc = 0; let tone = MS.tone[i];
        if (u && st.rubble[c] && y < Y + D && rubble > 0) u = rubble;
        if (u && known && MS.ore[i] && !st.rubble[c] && st.taken[c] < 0.99) inc = MS.ore[i];
        // Not yet seen: the rock as it was before the vein came (no gangue gives the vein away), darker.
        if (u && !known && y < Y + D + 1) { if (MS.host[i]) u = MS.host[i]; tone = Math.max(-100, tone - 38); }
        out.unit[i] = u; out.incl[i] = inc; out.tone[i] = tone;
        out.dug[i] = open && y < Y + deep ? 1 : 0;
      }
    }
  }

  function setMine(mine, opts = {}) {
    st = mine; fantasy = !!st.toggles.fantasy || !!st.fantasy;
    Y = st.Y; D = M.game.depth ?? 2;
    const MS = st.massif;
    const N = MS.nx * MS.ny * MS.nz;
    S = { nx: MS.nx, ny: MS.ny, nz: MS.nz, voxel: MS.voxel, unit: new Uint16Array(MS.rock), incl: new Uint8Array(N), tone: new Int8Array(MS.tone), top: MS.top };
    dug = new Uint8Array(N);
    compose({ unit: S.unit, incl: S.incl, tone: S.tone, dug });
    view.scene.background = new THREE.Color(fantasy ? '#1b1724' : o.sky || '#c9dbe6');
    view.scene.fog.color = view.scene.background;
    view.setWorld({ S, dug, colours: palette() }, { slice: { axis: 'y', at: Y, below: true }, keepCamera: !!opts.keepCamera });
    if (!opts.keepCamera) home();
    if (fantasy) loadModels();
    boxes();
  }

  /** The camera back to the whole section. */
  // Room the page's panels take at the canvas's edges (px): the view fits the hill in the rest.
  let pad = { left: 0, top: 0, bottom: 0, right: 0 };
  function home() {
    const v = S.voxel; const W = canvas.clientWidth || 800; const H = canvas.clientHeight || 600;
    let top = 0; for (let x = 0; x < S.nx; x++) top = Math.max(top, st.massif.top[x + S.nx * Y]);
    const k = 2 * Math.tan((45 / 2) * Math.PI / 180);   // visible height per metre of distance
    const fw = Math.max(80, W - pad.left - pad.right); const fh = Math.max(80, H - pad.top - pad.bottom);
    // On a narrow screen the whole hill would leave its cells too small to tap: the upper part of
    // it, around the peak, fills the width instead (pinch to see more, or drag).
    const narrow = W < 600;
    let peak = 0; for (let x = 0; x < S.nx; x++) if (st.massif.top[x + S.nx * Y] > st.massif.top[peak + S.nx * Y]) peak = x;
    const wM = (narrow ? S.nx * 0.5 : S.nx * 1.04) * v; const hM = (narrow ? top * 0.6 : top * 1.1) * v;
    const dist = narrow ? wM / (k * (W / H) * (fw / W)) : Math.max(wM / (k * (W / H) * (fw / W)), hM / (k * (fh / H)));
    const perPx = (k * dist) / H;
    const cx = (narrow ? (peak + 0.5) * v : S.nx * v / 2) - ((pad.left - pad.right) / 2) * perPx;
    const cz = (narrow ? top * v * 0.72 : top * v * 0.5) + ((pad.bottom - pad.top) / 2) * perPx;
    view.view({ yaw: 0, pitch: 0.04, dist, target: [cx, Y * v, cz] });
  }

  /** The camera on the workings (or the outcrop, before there are any). */
  function focus() {
    const v = S.voxel; let x0 = Infinity; let x1 = -Infinity; let z0 = Infinity; let z1 = -Infinity;
    for (let c = 0; c < st.open.length; c++) if (st.open[c] || (st.known[c] && st.flags.surveySigns)) { const x = c % st.g.nx; const z = Math.floor(c / st.g.nx); if (!st.open[c] && st.known[c] < 2) continue; x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
    if (x0 === Infinity) { home(); return; }
    const W = canvas.clientWidth || 800; const H = canvas.clientHeight || 600; const k = 2 * Math.tan((45 / 2) * Math.PI / 180);
    const fw = Math.max(80, W - pad.left - pad.right); const fh = Math.max(80, H - pad.top - pad.bottom);
    const wM = (x1 - x0 + 12) * v; const hM = (z1 - z0 + 10) * v;
    const dist = Math.max(30, wM / (k * (W / H) * (fw / W)), hM / (k * (fh / H)));
    const perPx = (k * dist) / H;
    view.view({ yaw: -0.12, pitch: 0.12, dist, target: [((x0 + x1 + 1) / 2) * v - ((pad.left - pad.right) / 2) * perPx, Y * v, ((z0 + z1 + 1) / 2) * v + ((pad.bottom - pad.top) / 2) * perPx] });
  }

  /** After the mine changed: the voxels that differ, rebuilt; the boxes redrawn. */
  function refresh() {
    if (!st) return;
    const N = S.unit.length;
    const nu = new Uint16Array(S.unit); const ni = new Uint8Array(S.incl); const nt = new Int8Array(S.tone); const nd = new Uint8Array(dug);
    compose({ unit: nu, incl: ni, tone: nt, dug: nd });
    const changed = [];
    for (let i = 0; i < N; i++) if (nu[i] !== S.unit[i] || ni[i] !== S.incl[i] || nt[i] !== S.tone[i] || nd[i] !== dug[i]) changed.push(i);
    S.unit.set(nu); S.incl.set(ni); S.tone.set(nt); dug.set(nd);
    if (changed.length) view.update(changed);
    boxes();
  }

  // ---------------------------------------------------------------------------------------------
  // Boxes: water, timber, machines, people, works, plans, signs, claims, the water table.
  let preview = null; let selected = null;
  const WOOD = [0.69, 0.48, 0.23]; const ROT = [0.3, 0.24, 0.18]; const RUNE = [0.55, 0.75, 1.0]; const DULL = [0.3, 0.3, 0.4];
  function boxes() {
    const nx = st.g.nx; const nz = st.g.nz;
    const liquid = '#' + hex(E.liquid(st).rgb);
    const water = []; const timber = []; const mach = []; const people = []; const works = []; const plans = []; const marks = [];
    for (let c = 0; c < st.open.length; c++) {
      if (!st.open[c]) continue;
      const x = c % nx; const z = Math.floor(c / nx); const d = depthOf(c);
      if (st.water[c] > 0.02) water.push({ x: x + 0.02, y: Y, z, w: 0.96, h: Math.min(1, st.water[c]), d: d - 0.02, color: liquid });
      if (st.timber[c] > 0) {
        const col = '#' + hex(fantasy ? mix(DULL, RUNE, st.timber[c] / 100) : mix(ROT, WOOD, st.timber[c] / 100));
        timber.push({ x: x + 0.04, y: Y + 0.15, z, w: 0.14, h: 0.92, d: 0.14, color: col }, { x: x + 0.82, y: Y + 0.15, z, w: 0.14, h: 0.92, d: 0.14, color: col }, { x, y: Y + 0.12, z: z + 0.84, w: 1, h: 0.16, d: 0.2, color: col });
      }
    }
    // Machines.
    for (const m of st.machines) {
      const d = M.machines[m.type]; const x = m.cell % nx; const z = Math.floor(m.cell / nx);
      const on = !!E.running(st).find((q) => q.n === m.n);
      if (d.kind === 'winder') {
        const big = d.horses > 0;
        mach.push({ x: x - 0.1, y: Y + 0.3, z: z + 1, w: 0.16, h: big ? 2.2 : 1.4, d: 0.16, color: '#7a5533' }, { x: x + 0.94, y: Y + 0.3, z: z + 1, w: 0.16, h: big ? 2.2 : 1.4, d: 0.16, color: '#7a5533' }, { x: x - 0.2, y: Y + 0.25, z: z + (big ? 3.1 : 2.3), w: 1.4, h: 0.22, d: 0.26, color: on ? '#a0743c' : '#5a4a3a' });
        if (big) mach.push({ x: x + 1.6, y: Y + 0.2, z: z + 1, w: 1.4, h: 0.7, d: 0.45, color: '#6b4a2e' });
      } else if (d.kind === 'pump') {
        const col = d.power === 'water' ? '#3f6f9a' : d.horses ? '#6b4a2e' : '#6f7f8a';
        mach.push({ x: x + 0.4, y: Y + 0.55, z, w: 0.22, h: 1, d: 0.22, color: col }, { x: x + 0.25, y: Y + 0.45, z: z + 0.75, w: 0.5, h: 0.25, d: 0.4, color: on ? '#c9b37a' : '#5a5650' });
      } else if (d.kind === 'cooler') {
        mach.push({ x: x + 0.3, y: Y + 0.3, z: z + 0.1, w: 0.4, h: 0.7, d: 0.3, color: on ? '#9fdcff' : '#55606a' });
      } else {
        mach.push({ x: x + 0.2, y: Y + 0.3, z: z + 0.1, w: 0.6, h: 0.55, d: 0.5, color: on ? '#c9a26b' : '#6a5a48' });
      }
    }
    // Miners at the headings, pump men at the pumps.
    const SHIRTS = ['#9b3d2e', '#3e5f8a', '#a8823a', '#5b6e3a', '#7a4a6a'];
    let k = 0;
    for (const p of st.plans) {
      if (p.state !== 'active' || !p.crew) continue;
      const at = p.i > 0 ? p.cells[p.i - 1] : null; if (at === null || !st.open[at]) continue;
      const x = at % nx; const z = Math.floor(at / nx);
      const n = Math.min(3, p.crew);
      for (let q = 0; q < n; q++) { people.push({ x: x + 0.15 + q * 0.27, y: Y + 0.35, z, w: 0.2, h: 0.62, d: 0.2, color: p.why ? '#5a5a5a' : SHIRTS[(k + q) % SHIRTS.length] }, { x: x + 0.17 + q * 0.27, y: Y + 0.37, z: z + 0.62, w: 0.16, h: 0.16, d: 0.16, color: '#d9b38c' }); }
      k++;
    }
    // The surface works on the hill's western foot.
    const ids = Object.keys(st.buildings);
    let bx = 3;
    for (const id of ids) {
      const zt = (xx) => st.massif.top[xx + S.nx * Y];
      if (id === 'house') {
        const collar = E.portals(st).find((c) => ['shaft', 'air'].includes(E.KIND_OF[st.kind[c]]));
        // Over the shaft's mouth, but behind the cut face, so the shaft still shows.
        if (collar !== undefined) { const x = collar % nx; const z = Math.floor(collar / nx) + 1; works.push({ x: x - 0.7, y: Y + D, z, w: 2.4, h: 1.3, d: 1.8, color: '#b8ab95' }, { x: x - 0.9, y: Y + D - 0.1, z: z + 1.3, w: 2.8, h: 0.45, d: 2, color: '#8a4a32' }); }
        continue;
      }
      const z = zt(bx);
      const look = { furnace: [['#4a4440', 1.6, 1.8], ['#2e2a28', 0.5, 3]], sorting: [['#8a6a44', 2.2, 0.6]], washing: [['#6b5a44', 2.4, 0.5], ['#4f8fc0', 2.2, 0.15]], cupel: [['#6a6058', 1, 0.9]] }[id] || [['#777', 1, 1]];
      let lift = 0;
      for (const [col, w, h] of look) { works.push({ x: bx, y: Y - 1.5, z: z + lift, w, h, d: 1.4, color: col }); lift += id === 'furnace' ? 1.8 : h; }
      bx += 3.2;
    }
    // Plans: what is still to dig, faint; the preview, bright; the selected cell.
    for (const p of st.plans) {
      if (p.state !== 'active') continue;
      for (let q = p.i; q < p.cells.length; q++) { const c = p.cells[q]; plans.push({ x: c % nx, y: Y - 0.12, z: Math.floor(c / nx), w: 1, h: 1, d: 0.1, color: '#ffd24a' }); }
    }
    const pv = [];
    if (preview) for (const c of preview.cells) pv.push({ x: c % nx, y: Y - 0.16, z: Math.floor(c / nx), w: 1, h: 1, d: 0.12, color: preview.bad ? '#ff6a5a' : '#7fe0ff' });
    // Survey signs, the dowser's, and the neighbours' claims on the surface.
    for (const [list, col] of [[st.flags.surveySigns, '#f2c14e'], [st.flags.dowseSigns, '#c58ae0']]) for (const x of list || []) { const z = st.massif.top[x + S.nx * Y]; marks.push({ x: x + 0.45, y: Y - 0.3, z, w: 0.08, h: 1.4, d: 0.08, color: '#eee' }, { x: x + 0.53, y: Y - 0.3, z: z + 0.95, w: 0.5, h: 0.35, d: 0.05, color: col }); }
    for (const cl of E.claims(st)) for (let x = Math.max(0, cl.from); x < Math.min(nx, cl.to); x++) { const z = st.massif.top[x + S.nx * Y]; marks.push({ x, y: Y - 0.3, z, w: 1, h: 0.2, d: 0.5, color: '#c0392b' }); }
    // The water table along the face.
    const table = [];
    if (st.toggles.water !== false) for (let x = 0; x < nx; x++) { const t = E.tableAt(st, x); if (t < st.massif.top[x + S.nx * Y] - 0.2) table.push({ x, y: Y - 0.08, z: t, w: 1, h: 0.1, d: 0.06, color: '#5ab0ff' }); }
    view.setBoxes('timber', timber);
    view.setBoxes('mach', mach);
    view.setBoxes('people', people);
    view.setBoxes('works', works);
    view.setBoxes('marks', marks);
    view.setBoxes('table', table, { opacity: 0.85 });
    view.setBoxes('plans', plans, { opacity: 0.4 });
    view.setBoxes('preview', pv, { opacity: 0.7, renderOrder: 7 });
    view.setBoxes('water', water, { opacity: 0.6, renderOrder: 6 });
    // Ley lines on the face (a fantasy's), faint.
    if (fantasy && st.massif.ley) { const ley = []; for (let z = 0; z < S.nz; z++) for (let x = 0; x < S.nx; x++) { const i = x + S.nx * (Y + S.ny * z); if (st.massif.ley[i] && st.known[x + nx * z]) ley.push({ x, y: Y - 0.05, z, w: 1, h: 1, d: 0.04, color: '#b98cff' }); } view.setBoxes('ley', ley, { opacity: 0.35 }); }
    if (selected !== null) view.highlight({ x: selected % nx, y: Y, z: Math.floor(selected / nx), box: [1, D, 1], color: 0xfff3c4 }); else view.highlight(null);
    // The selected cell framed on the face, bright enough to find.
    const sel = [];
    if (selected !== null) { const sx = selected % nx; const sz = Math.floor(selected / nx); const t = 0.14; for (const [x, z, w, h] of [[sx - t, sz - t, 1 + 2 * t, t], [sx - t, sz + 1, 1 + 2 * t, t], [sx - t, sz, t, 1], [sx + 1, sz, t, 1]]) sel.push({ x, y: Y - 0.3, z, w, h, d: 0.12, color: '#ffe14a' }); }
    view.setBoxes('sel', sel, { renderOrder: 9 });
    if (fantasy) fantasyProps();
  }

  // Fantasy: crystals and the creatures of the old halls, OpenDelve's models (Kenney, CC0).
  async function loadModels() {
    if (models.crystal || models.loading) return;
    models.loading = true;
    try {
      const { GLTFLoader } = await import('../vendor/jsm/loaders/GLTFLoader.js');
      const L = new GLTFLoader();
      const load = (u) => new Promise((res) => L.load(u, (g) => res(g.scene), undefined, () => res(null)));
      models.crystal = await load('models/crystal/detail-crystal.glb');
      models.ghost = await load('models/graveyard/character-ghost.glb');
      if (st) fantasyProps();
    } catch (e) { console.warn('fantasy models:', e); }
  }
  function fantasyProps() {
    for (const ch of [...fx.children]) fx.remove(ch);
    if (!models.crystal) return;
    const nx = st.g.nx; const MS = st.massif; const cid = MS.oreIds.indexOf('crystal');
    let n = 0;
    for (let c = 0; c < st.open.length && n < 40; c++) {
      if (!st.known[c]) continue;
      const x = c % nx; const z = Math.floor(c / nx);
      const i = x + MS.nx * (Y + MS.ny * z);
      if (MS.ore[i] === cid && cid > 0 && (x + z) % 2 === 0 && st.taken[c] < 0.99) {
        const m = models.crystal.clone(); m.scale.setScalar(0.9); m.position.set(x + 0.5, z + (st.open[c] ? 0 : 0.2), -(Y - 0.05)); m.rotation.x = st.open[c] ? 0 : Math.PI / 2;
        m.traverse((q) => { if (q.isMesh) { q.material = q.material.clone(); q.material.emissive?.set('#e05ad0'); q.material.emissiveIntensity = 0.8; } });
        fx.add(m); n++;
      }
      if (st.open[c] && MS.creature[i] && !st.warded[c] && models.ghost && (x + z) % 3 === 0) {
        const g = models.ghost.clone(); g.scale.setScalar(0.55); g.position.set(x + 0.5, z, -(Y + 0.8)); fx.add(g); n++;
      }
    }
  }

  /** The cell under a screen point: { x, z, cell } or null. */
  function pickCell(cx, cy) {
    const p = view.pick(cx, cy);
    if (!p) return null;
    if (p.x < 0 || p.x >= st.g.nx || p.z < 0 || p.z >= st.g.nz) return null;
    return { x: p.x, z: p.z, cell: p.x + st.g.nx * p.z };
  }

  /** Screen positions for labels: [{ key, text, x, z (cells), cls }] laid over the canvas. */
  function placeLabels(list) {
    if (!labels) return;
    const v = S.voxel; const r = canvas.getBoundingClientRect();
    const have = new Map([...labels.children].map((el) => [el.dataset.key, el]));
    for (const L of list) {
      let el = have.get(L.key);
      if (!el) { el = document.createElement('div'); el.dataset.key = L.key; labels.append(el); }
      have.delete(L.key);
      el.className = `tag ${L.cls || ''}`; el.textContent = L.text;
      const s = view.toScreen((L.x + 0.5) * v, Y * v, (L.z + 0.5) * v);
      if (!s) { el.hidden = true; continue; }
      // Kept inside the canvas: a label at the edge is pulled in, one far outside is hidden.
      const lx = s[0] - r.left; const ly = s[1] - r.top;
      if (lx < -40 || lx > r.width + 40 || ly < 0 || ly > r.height) { el.hidden = true; continue; }
      el.hidden = false; const hw = (el.offsetWidth || 120) / 2 + 4; el.style.left = `${Math.max(hw, Math.min(r.width - hw, lx))}px`; el.style.top = `${ly}px`;
    }
    for (const el of have.values()) el.remove();
  }

  return {
    view, setMine, refresh, home, focus, pickCell, placeLabels,
    setPad(p) { pad = { left: 0, top: 0, bottom: 0, right: 0, ...p }; },
    /** Where a cell's face is on the screen (client px), for tests and pointers: [x, y] or null. */
    cellScreen(x, z) { const v = S.voxel; return view.toScreen((x + 0.5) * v, Y * v, (z + 0.5) * v); },
    setPreview(p) { preview = p; if (st) boxes(); },
    select(c) { selected = c; if (st) boxes(); },
    get Y() { return Y; },
    start: () => view.start(), stop: () => view.stop(), resize: () => view.resize(),
    onTap: (cb) => view.onTap(cb), onHover: (cb) => view.onHover(cb),
    zoom(f) { const s = view.camState; view.view({ dist: s.dist * f }); },
  };
}
