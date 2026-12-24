// Same grind on both grinders: KINGrinder K6 clicks ↔ Comandante C40 clicks, each counted from its own zero.
// The conversion is the ratio of vertical burr travel per click (µm): 58 / 16 = 3.625 K6 clicks per stock C40 click.
//   k6:      16, KINGrinder's spec (60 clicks a turn). Assumed to be vertical travel.
//   redclix: 29, "vertical burr pitch" on Comandante's RX35 data sheet. The 15 µm (30 stock) usually quoted
//            is the change in particle size, not travel, so don't use it here.
//   stock:   58, one stock click is two Red Clix clicks.
// Checks: my taste notes K6 100 ≈ 28 and 110 ≈ 30 fit (80 ≈ 25 doesn't, this gives 22), and every setting in
// the K6 manual lands inside Comandante's range for that method. See README.
const TRAVEL_UM = { k6: 16, stock: 58, redclix: 29 };

const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (n) => +n.toFixed(1);
const el = (tag, className = '', text = '') => Object.assign(document.createElement(tag), { className, textContent: text });
const today = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD, local time
// Who can edit: on your computer (npm start) the local server saves. On the public site, only someone
// signed in with the GitHub key can, and visitors never see an edit button.
const LOCAL = ['localhost', '127.0.0.1'].includes(location.hostname);

const sheet = $('#sheet');
const form = $('#brew-form');
let brews = [];

// ---------- Grinder maths ----------
const GRINDERS = { k6: 'K6', c40: 'Comandante' };
const GRINDER_NAMES = { k6: 'KINGrinder K6', c40: 'Comandante C40' };
const c40Mode = () => $('[name=c40]:checked').value; // 'stock' | 'redclix'
const redClix = () => c40Mode() === 'redclix'; // Red Clix steps are half-size: twice the clicks

// K6 clicks per Comandante click: how much to turn when dialing in.
const k6PerC40 = () => TRAVEL_UM[c40Mode()] / TRAVEL_UM.k6;
const toC40 = (k6) => k6 / k6PerC40();
const toK6 = (c40) => c40 * k6PerC40();

// The same grind on the other grinder, rounded to a click you can actually set.
const otherGrinder = (grinder) => (grinder === 'c40' ? 'k6' : 'c40');
const onOtherGrinder = (clicks, grinder) => Math.round(grinder === 'c40' ? toK6(clicks) : toC40(clicks));
const equivalent = (clicks, grinder = 'k6') => `${GRINDERS[otherGrinder(grinder)]} ≈ ${onOtherGrinder(clicks, grinder)}`;

const cv = { k6: $('#cv-k6'), c40: $('#cv-c40') };
function convert(from = 'k6') {
  const v = parseFloat(cv[from].value);
  if (from === 'k6') cv.c40.value = isNaN(v) ? '' : Math.round(toC40(v));
  else cv.k6.value = isNaN(v) ? '' : Math.round(toK6(v));
  const travel = (input, um) => (input.value === '' ? '' : `${input.value * um} µm burr travel`);
  $('#cv-k6-um').textContent = travel(cv.k6, TRAVEL_UM.k6);
  $('#cv-c40-um').textContent = travel(cv.c40, TRAVEL_UM[c40Mode()]);
  $('#cv-step').textContent = `1 ${redClix() ? 'Red Clix' : 'Comandante'} click ≈ ${fmt(k6PerC40())} K6 clicks.`;
}
for (const [key, input] of Object.entries(cv)) input.addEventListener('input', () => convert(key));

const savedC40 = $(`[name=c40][value="${localStorage.getItem('c40')}"]`);
if (savedC40) savedC40.checked = true;
document.querySelectorAll('[name=c40]').forEach((r) => r.addEventListener('change', () => {
  localStorage.setItem('c40', r.value);
  convert();
  render(); // cards show the Comandante equivalent too
}));

// ---------- Roaster logos ----------
// roasters.json holds the roasters you added and their logos: { "la cabra": { name: "La Cabra", logo: "data:image/…" } }.
// The logo is optional; without one, the initials show.
let roasterBook = {};
const logoOf = (name) => roasterBook[logoKey(name)]?.logo;
const logoKey = (name) => fold((name || '').trim());
function roasterMark(name, picture = logoOf(name)) {
  const mark = el('span', 'roaster-mark', picture ? '' : initials(name));
  mark.setAttribute('aria-hidden', 'true');
  if (picture) mark.append(Object.assign(new Image(), { src: picture, alt: '' }));
  return mark;
}

// Shrink any picture to a small square. See-through logos get a background they stay readable on.
const LOGO_SIZE = 128;
async function toLogo(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = Object.assign(new Image(), { src: url });
    await img.decode();
    const canvas = Object.assign(el('canvas'), { width: LOGO_SIZE, height: LOGO_SIZE });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const w = img.naturalWidth || LOGO_SIZE, h = img.naturalHeight || LOGO_SIZE;
    const draw = (room) => {
      const zoom = room / Math.max(w, h);
      ctx.drawImage(img, (LOGO_SIZE - w * zoom) / 2, (LOGO_SIZE - h * zoom) / 2, w * zoom, h * zoom);
    };
    // First pass, stretched to fill: is it see-through, how bright is it, and what colour is its corner?
    ctx.drawImage(img, 0, 0, LOGO_SIZE, LOGO_SIZE);
    const { data } = ctx.getImageData(0, 0, LOGO_SIZE, LOGO_SIZE);
    let light = 0, solid = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      solid++;
      light += (data[i] + data[i + 1] + data[i + 2]) / 3;
    }
    const seeThrough = solid < data.length / 4 * 0.98;
    ctx.clearRect(0, 0, LOGO_SIZE, LOGO_SIZE);
    ctx.fillStyle = seeThrough ? (light / solid > 190 ? '#171717' : '#ffffff') : `rgb(${data[0]} ${data[1]} ${data[2]})`;
    ctx.fillRect(0, 0, LOGO_SIZE, LOGO_SIZE);
    draw(seeThrough ? LOGO_SIZE * 0.8 : LOGO_SIZE);
    return canvas.toDataURL('image/webp', 0.9); // Safari saves a PNG instead, which is fine
  } finally { URL.revokeObjectURL(url); }
}

// ---------- Brew list ----------
// "La Cabra" → LC, "Günter Coffee Roasters" → GC, "Swerl" → S
const initials = (name) => name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0].toUpperCase()).join('');

function card(b) {
  const li = $('#brew-card').content.firstElementChild.cloneNode(true);
  $('.coffee', li).textContent = b.coffee;
  if (b.roaster) {
    const link = Object.assign(el('a'), { href: roasterPage(logoKey(b.roaster)) });
    link.append(roasterMark(b.roaster), b.roaster);
    $('.roaster', li).append(link);
  }
  const date = $('.date', li);
  date.dateTime = b.date;
  date.textContent = formatDate(b.date);
  const verdict = $('.verdict', li);
  verdict.textContent = VERDICTS[b.recommend] || '';
  if (VERDICTS[b.recommend]) {
    verdict.classList.add(b.recommend);
    filterOnClick(verdict, 'recommend', b);
  }
  const grinder = b.grinder || 'k6'; // brews logged before the grinder choice existed were K6

  // Bubbles: how it was brewed, how the coffee was processed, which grinder. Tap one to filter by it.
  $('.tags', li).replaceChildren(...['method', 'process', 'grinder'].filter((facet) => FACETS[facet](b)).map((facet) => {
    const tag = Object.assign(el('button', 'badge outline', FACETS[facet](b)), { type: 'button' });
    filterOnClick(tag, facet, b);
    return tag;
  }));

  // The four numbers that matter, big; units small and grey so the numbers read first
  const stat = (name, value, unit) => {
    const dd = $(`.${name}`, li);
    if (value == null || value === '') return dd.parentElement.remove();
    dd.textContent = value;
    if (unit) dd.append(el('span', 'unit', unit));
  };
  stat('temp', b.temp, '°C');
  stat('grind', b.grind);
  stat('dose', [b.dose, b.water].filter((g) => g != null).join(' / '), 'g');
  stat('time', b.time);
  $('.notes', li).textContent = b.notes || '';

  // Secondary details, only on request
  const extras = [
    b.dose && b.water && ['Ratio', `1:${fmt(b.water / b.dose)}`],
    b.grind != null && [GRINDER_NAMES[otherGrinder(grinder)], `≈ ${onOtherGrinder(b.grind, grinder)} clicks`],
    b.waterType && ['Water', b.waterType],
    tasteOf(b).length && ['Taste', tasteOf(b).join(', ')],
    nextTime(tasteOf(b)) && ['Next time', nextTime(tasteOf(b)).replace(/^./, (c) => c.toUpperCase())],
  ].filter(Boolean);
  $('.extra', li).replaceChildren(...extras.flatMap(([label, value]) => [el('dt', '', label), el('dd', '', value)]));
  $('.more', li).hidden = !extras.length;

  const edit = $('.edit', li);
  edit.hidden = !canEdit();
  edit.addEventListener('click', () => openSheet(b));
  $('.brew-foot', li).hidden = !extras.length && edit.hidden;
  return li;
}

// Coffee processing methods for the Process field. Pick one or type your own. Anything you've typed is offered next time.
const PROCESSES = [
  // Classic
  'Washed', 'Natural', 'Honey', 'White honey', 'Yellow honey', 'Red honey', 'Black honey', 'Pulped natural',
  'Semi-washed', 'Wet-hulled (Giling Basah)', 'Double washed (Kenyan)',
  // Fermentation & experimental
  'Anaerobic natural', 'Anaerobic washed', 'Anaerobic honey', 'Double anaerobic', 'Double fermentation',
  'Carbonic maceration', 'Carbonic maceration natural', 'Carbonic maceration washed',
  'Lactic fermentation', 'Yeast inoculated', 'Koji fermentation', 'Thermal shock', 'Extended fermentation',
  'Cold fermentation', 'Mossto', 'Co-fermented', 'Infused', 'Barrel-aged', 'Experimental',
  // Other
  'Monsooned', 'Decaf: Swiss Water', 'Decaf: Sugarcane (EA)', 'Decaf: CO₂', 'Decaf: Mountain Water',
];

const METHODS = ['V60', 'Kalita Wave', 'Chemex', 'Origami', 'AeroPress', 'French Press', 'Espresso', 'Moka pot'];

// Taste in plain words. Stored as a list, e.g. ["Sweet", "Watery"].
const GOOD_TASTES = ['Sweet', 'Fruity', 'Bright', 'Floral', 'Chocolatey', 'Nutty', 'Smooth'];
// Each "off" taste comes with the usual fix. Sour: too little extracted. Bitter or dry: too much. Watery: too weak.
const OFF_TASTES = {
  Sour: 'grind finer or brew a little hotter',
  Bitter: 'grind coarser or brew a little cooler',
  Watery: 'grind finer or use more coffee',
  Dry: 'grind coarser or pour more gently',
};
const isOff = (word) => word in OFF_TASTES;
const tasteOf = (b) => b.taste || [];
function nextTime(words) {
  const off = words.filter(isOff);
  // Sour and bitter together usually means water ran through unevenly, so "finer" and "coarser" don't help.
  if (off.includes('Sour') && (off.includes('Bitter') || off.includes('Dry'))) return 'pour more evenly, so all the coffee gets wet';
  return off.length ? OFF_TASTES[off[0]] : '';
}
function bar(share) {
  const track = el('span', 'track');
  track.append(el('span', 'fill'));
  track.style.setProperty('--share', `${share * 100}%`);
  return track;
}

// Overall impression: tap one to choose, tap it again to clear. Stored as 'yes', 'no' or ''.
const VERDICTS = { yes: 'Recommended', no: 'Not for me' };

const formatDate = (iso) => new Date(`${iso}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

// ---------- Search ----------
// Matches everything written on a card. Every word must match, and accents don't matter ("cafe" finds "Café").
const fold = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
function matches(b, query) {
  const text = fold([b.coffee, b.roaster, b.process, b.method, b.waterType, b.notes, ...tasteOf(b), VERDICTS[b.recommend], GRINDER_NAMES[b.grinder || 'k6'],
    b.date, formatDate(b.date)].filter(Boolean).join(' '));
  return fold(query).split(/\s+/).filter(Boolean).every((word) => text.includes(word));
}
$('#search').addEventListener('input', () => render());

// ---------- Filters: by roaster, process and overall verdict ----------
// Within one filter, ticking several values shows brews matching any of them. Different filters, and the search,
// all have to match. Values are grouped ignoring case and accents, so "La cabra" and "La Cabra" are one option.
const FACETS = {
  roaster: (b) => b.roaster,
  process: (b) => b.process,
  method: (b) => b.method,
  grinder: (b) => GRINDER_NAMES[b.grinder || 'k6'],
  recommend: (b) => VERDICTS[b.recommend],
};
const chosen = Object.fromEntries(Object.keys(FACETS).map((facet) => [facet, new Set()])); // folded keys
const filterMenus = document.querySelectorAll('.filter');
const passesFilters = (b) => Object.entries(chosen).every(([facet, keys]) => !keys.size || keys.has(fold(FACETS[facet](b) || '')));

// A badge on a card: tap to show only brews like it, tap again to undo. Adds to whatever is already filtered.
function filterOnClick(badge, facet, b) {
  const key = fold(FACETS[facet](b));
  badge.setAttribute('aria-pressed', chosen[facet].has(key));
  badge.title = chosen[facet].has(key) ? 'Remove this filter' : 'Show only these brews';
  badge.addEventListener('click', () => {
    if (!chosen[facet].delete(key)) chosen[facet].add(key);
    buildFilters();
    render();
    scrollTo(0, 0);
    $(`[data-facet="${facet}"] summary`).focus({ preventScroll: true }); // the badge was redrawn; keep keyboard users in place
  });
}

// Rebuild each menu's options (with counts) from the brews you've logged.
function buildFilters() {
  for (const menu of filterMenus) {
    const { facet } = menu.dataset;
    const used = groupBy(newestFirst(), FACETS[facet]);
    const options = facet === 'recommend' // always both verdicts, in this order
      ? Object.values(VERDICTS).map((label) => used.find((o) => o.label === label) || { key: fold(label), label, brews: [] })
      : used.sort((a, b) => a.label.localeCompare(b.label));
    for (const key of chosen[facet]) if (!options.some((o) => o.key === key)) chosen[facet].delete(key); // value no longer logged
    const rows = options.map(({ key, label, brews }) => {
      const row = el('label', 'option');
      const box = Object.assign(el('input'), { type: 'checkbox', value: key, checked: chosen[facet].has(key) });
      box.addEventListener('change', () => {
        if (box.checked) chosen[facet].add(key); else chosen[facet].delete(key);
        render();
      });
      row.append(box, el('span', '', label), el('span', 'count', brews.length));
      return row;
    });
    $('.menu', menu).replaceChildren(...(rows.length ? rows : [el('p', 'menu-empty', 'None logged yet.')]));
  }
}

// Show what's selected on each filter button: "Roaster | La Cabra" or "Roaster | 2 selected".
function showChosen() {
  for (const menu of filterMenus) {
    const keys = chosen[menu.dataset.facet];
    const label = keys.size === 1 ? $(`.option input[value="${CSS.escape([...keys][0])}"] + span`, menu)?.textContent : `${keys.size} selected`;
    $('.chosen', menu).textContent = keys.size ? label : '';
  }
  $('#clear-filters').hidden = !Object.values(chosen).some((keys) => keys.size);
}
$('#clear-filters').addEventListener('click', () => {
  Object.values(chosen).forEach((keys) => keys.clear());
  buildFilters();
  render();
});

// Menus behave like dropdowns: one open at a time, close on outside click or Escape.
const dropdowns = document.querySelectorAll('.dropdown');
dropdowns.forEach((d) => d.addEventListener('toggle', () => {
  if (!d.open) return;
  dropdowns.forEach((other) => { if (other !== d) other.open = false; });
  if (!d.matches('.filter')) return;
  const menu = $('.menu', d); // slide it left if it would run off the screen
  menu.style.left = `${Math.min(0, document.documentElement.clientWidth - 20 - d.getBoundingClientRect().left - menu.offsetWidth)}px`;
}));
document.addEventListener('click', (e) => dropdowns.forEach((d) => { if (d.open && !d.contains(e.target)) d.open = false; }));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  dropdowns.forEach((d) => { if (d.open) { d.open = false; $('summary', d).focus(); } });
});

// Newest date first. Same-day brews: the one logged last comes first.
const newestFirst = () => [...brews].reverse().sort((a, b) => b.date.localeCompare(a.date));

let filtersBuiltFor = null;
function render() {
  if (filtersBuiltFor !== brews) { buildFilters(); filtersBuiltFor = brews; } // only when the brews themselves change
  const query = $('#search').value.trim();
  const shown = newestFirst().filter((b) => matches(b, query) && passesFilters(b));
  $('#brews').replaceChildren(...shown.map(card));
  $('#search-wrap').hidden = $('#filters').hidden = brews.length === 0;
  showChosen();
  $('#result-count').textContent = shown.length === brews.length
    ? `${brews.length} ${brews.length === 1 ? 'brew' : 'brews'}` : `${shown.length} of ${brews.length} brews`;
  $('#empty').hidden = shown.length > 0;
  $('#empty').textContent = brews.length
    ? 'No brews match your search and filters.'
    : canEdit() ? 'No brews yet. Tap New brew to log your first one.' : 'No brews logged yet.';
  renderStats();
  renderRoaster();
}

// ---------- Stats ----------
// Always about all brews, not the current search. Every figure says how many brews it's based on.
const median = (numbers) => {
  const s = numbers.filter((n) => n != null && !isNaN(n)).sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length ? (s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2) : null;
};
const toSeconds = (time) => (/^\d+:\d\d$/.test(time || '') ? time.split(':').reduce((m, s) => m * 60 + +s, 0) : null);
const toTime = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.round(seconds) % 60).padStart(2, '0')}`;
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// Group brews by a value, ignoring case and accents. Largest group first.
function groupBy(list, value) {
  const groups = new Map();
  for (const b of list) {
    if (!value(b)) continue;
    const key = fold(value(b).trim());
    if (!groups.has(key)) groups.set(key, { key, label: value(b), brews: [] });
    groups.get(key).brews.push(b);
  }
  return [...groups.values()].sort((a, b) => b.brews.length - a.brews.length || a.label.localeCompare(b.label));
}

function panel(title, subtitle, ...content) {
  const box = el('section', 'card panel');
  box.append(el('h2', '', title), el('p', 'panel-sub', subtitle), ...content);
  if (title === 'Roasters' && canEdit()) {
    const logosButton = Object.assign(el('button', 'btn outline sm panel-action', 'Edit roasters'), { type: 'button' });
    logosButton.addEventListener('click', openRoasters);
    box.append(logosButton);
  }
  return box;
}

// The same four-number row the brew cards use
function numbers(pairs) {
  const dl = el('dl', 'stats');
  for (const [label, value, unit] of pairs) {
    if (value == null) continue;
    const dd = el('dd', '', value);
    if (unit) dd.append(el('span', 'unit', unit));
    const cell = el('div');
    cell.append(el('dt', '', label), dd);
    dl.append(cell);
  }
  return dl;
}

// Ranked bars. With `show`, each row is a button that shows those brews.
function ranking(groups, show, mark) {
  const list = el('ul', 'ranking');
  for (const g of groups) {
    const liked = g.brews.filter((b) => b.recommend === 'yes').length;
    const name = el('span', 'rank-name', g.label);
    if (mark) name.prepend(mark(g.label));
    if (liked && show) name.append(el('span', 'rank-liked', `${liked} recommended`));
    const row = el(show ? 'button' : 'div', 'rank');
    row.append(name, bar(g.brews.length / groups[0].brews.length), el('span', 'rank-count', g.brews.length));
    if (show) {
      row.type = 'button';
      row.setAttribute('aria-label', `${g.label}: ${plural(g.brews.length, 'brew')}, ${liked} recommended`);
      row.addEventListener('click', () => show(g));
    }
    const li = el('li');
    li.append(row);
    list.append(li);
  }
  return list;
}

// Go to the brew list, filtered: showBrews({ method: 'v60 switch' })
function showBrews(filters, query = '') {
  Object.values(chosen).forEach((keys) => keys.clear());
  for (const [facet, key] of Object.entries(filters)) chosen[facet].add(key);
  $('#search').value = query;
  buildFilters();
  render();
  cameFrom = null; // a new list, so start at its top
  location.hash = '#brews';
  scrollTo(0, 0);
}

// Brews, coffees, grams and likes for a list of brews
function totals(list) {
  const rated = list.filter((b) => VERDICTS[b.recommend]);
  const grams = list.reduce((sum, b) => sum + (b.dose || 0), 0);
  const box = el('section', 'card panel');
  box.append(el('h2', '', 'So far'), numbers([
    ['Brews', list.length],
    ['Coffees', groupBy(list, (b) => b.coffee).length],
    ['Used', grams >= 1000 ? fmt(grams / 1000) : fmt(grams), grams >= 1000 ? 'kg' : 'g'],
    ['Liked', rated.length ? rated.filter(isLiked).length : null, `of ${rated.length}`],
  ]));
  return box;
}

// Typical (median) settings of some brews, under a small heading
function recipe(title, detail, list) {
  const mid = (value) => median(list.map(value));
  const temp = mid((b) => b.temp);
  const clicks = mid((b) => (b.grind == null ? null : b.grinder === 'c40' ? toK6(b.grind) : b.grind));
  const ratio = mid((b) => (b.dose && b.water ? b.water / b.dose : null));
  const time = mid((b) => toSeconds(b.time));
  const box = el('div', 'recipe');
  const head = el('h3', '', title);
  head.append(el('span', 'rank-liked', detail));
  box.append(head, numbers([
    ['Temp', temp && fmt(temp), '°C'],
    ['K6 clicks', clicks && Math.round(clicks)],
    ['Ratio', ratio && `1:${fmt(ratio)}`],
    ['Time', time && toTime(time)],
  ]));
  return box;
}
// Per method: a V60 and an espresso have nothing to average.
const recipesByMethod = (list) => groupBy(list, (b) => b.method).map((g) => recipe(g.label, `from ${plural(g.brews.length, 'brew')}`, g.brews));

const isLiked = (b) => b.recommend === 'yes';
const hasGoodTaste = (b) => tasteOf(b).some((word) => !isOff(word));
const goodTastes = (list) => GOOD_TASTES.map((word) => ({ label: word, brews: list.filter((b) => tasteOf(b).includes(word)) }))
  .filter((g) => g.brews.length).sort((a, b) => b.brews.length - a.brews.length);

function renderStats() {
  $('#stats-lede').textContent = brews.length ? `What ${plural(brews.length, 'brew')} so far ${brews.length === 1 ? 'has' : 'have'} shown.` : 'Stats show up here once there are brews.';
  if (!brews.length) return $('#stats').replaceChildren();
  const all = newestFirst();
  const liked = all.filter(isLiked);
  const roasters = groupBy(all, (b) => b.roaster);
  const processes = groupBy(all, (b) => b.process);
  const methods = groupBy(all, (b) => b.method);
  const recipes = recipesByMethod(liked);
  const tasted = liked.filter(hasGoodTaste);

  const known = (groups) => groups.reduce((sum, g) => sum + g.brews.length, 0);
  $('#stats').replaceChildren(
    totals(all),
    panel('Recipes that worked', recipes.length ? 'Typical settings of the recommended brews, by method.'
      : 'Settings of recommended brews show up here.', ...recipes),
    panel('Taste profile', tasted.length ? `How ${plural(tasted.length, 'recommended brew')} tasted.`
      : 'Shows up once recommended brews have taste words.', ...(tasted.length ? [ranking(goodTastes(tasted))] : [])),
    ...[
      ['Roasters', roasters, (g) => { location.hash = roasterPage(g.key); }, roasterMark],
      ['Processes', processes, (g) => showBrews({ process: g.key })],
      ['Methods', methods, (g) => showBrews({ method: g.key })],
    ].filter(([, groups]) => groups.length).map(([title, groups, show, mark]) => panel(title,
      `Brews per ${title === 'Processes' ? 'process' : title.slice(0, -1).toLowerCase()}${known(groups) < all.length ? `, for the ${known(groups)} of ${all.length} that have one` : ''}. Tap one to see ${title === 'Roasters' ? 'how it went' : 'them'}.`,
      ranking(groups, show, mark))),
  );
}

// ---------- Roaster page: what I tried from one roaster, what worked and what didn't ----------
const roasterPage = (key) => `#roaster/${encodeURIComponent(key.replace(/\s+/g, '-'))}`; // "la cabra" → #roaster/la-cabra

function renderRoaster() {
  if (!location.hash.startsWith('#roaster/')) return;
  const roaster = allRoasters().find((r) => roasterPage(r.key) === location.hash);
  const list = roaster?.brews || []; // newest first
  $('#roaster-name').replaceChildren(...(roaster ? [roasterMark(roaster.label), roaster.label] : ['Roaster']));
  $('#roaster-stats').replaceChildren();
  if (!list.length) {
    $('#roaster-lede').textContent = brews.length ? 'No brews from this roaster yet.' : '';
    return;
  }
  const [last, first] = [formatDate(list[0].date), formatDate(list.at(-1).date)];
  $('#roaster-lede').textContent = `${plural(list.length, 'brew')}, ${first === last ? last : `${first} to ${last}`}`;

  const summary = totals(list);
  const all = Object.assign(el('button', 'btn outline sm panel-action', 'Show brews'), { type: 'button' });
  all.addEventListener('click', () => showBrews({ roaster: roaster.key }));
  summary.append(all);

  // Worked: recommended. Didn't: "Not for me", or an off taste in a brew that wasn't recommended anyway.
  const liked = list.filter(isLiked);
  const missed = list.filter((b) => b.recommend === 'no' || (!isLiked(b) && tasteOf(b).some(isOff)));
  const misses = missed.map((b) => {
    const box = recipe(b.coffee, [b.method, formatDate(b.date)].filter(Boolean).join(', '), [b]);
    const off = tasteOf(b).filter(isOff);
    if (off.length) box.append(el('p', 'panel-sub', `Tasted ${off.join(' and ').toLowerCase()}. Next time: ${nextTime(off)}.`));
    if (b.notes) box.append(el('p', 'notes', b.notes));
    return box;
  });
  const tasted = list.filter(hasGoodTaste);

  const tried = [
    ['Coffees', (b) => b.coffee, (g) => showBrews({ roaster: roaster.key }, g.label)],
    ['Processes', FACETS.process, (g) => showBrews({ roaster: roaster.key, process: g.key })],
    ['Methods', FACETS.method, (g) => showBrews({ roaster: roaster.key, method: g.key })],
  ].flatMap(([title, value, show]) => {
    const groups = groupBy(list, value);
    return groups.length ? [el('h3', '', title), ranking(groups, show)] : [];
  });

  $('#roaster-stats').replaceChildren(
    summary,
    panel('What worked', liked.length ? 'Typical settings of the recommended brews, by method.' : 'Nothing recommended yet.', ...recipesByMethod(liked)),
    panel("What didn't", missed.length ? 'Brews that were not for me or tasted off.' : 'No misses so far.', ...misses),
    ...(tasted.length ? [panel('Taste', `How ${plural(tasted.length, 'brew')} tasted.`, ranking(goodTastes(tasted)))] : []),
    panel('What I tried', 'Tap one to see those brews.', ...tried),
  );
}

// ---------- Owner sign-in (public site) ----------
// Saves go straight to GitHub using a fine-grained key that can only write to this repo. The key stays
// in this browser, and GitHub checks it on every save. There's no server here for bots to attack.
const REPO_API = 'https://api.github.com/repos/saifmandour/coffee-journal/contents/';
const BREWS = 'brews.json';
const LOGOS = 'roasters.json';
const KEY_STORE = 'coffee-journal:github-key';
let githubKey = LOCAL ? null : localStorage.getItem(KEY_STORE);
let shas = {}; // GitHub's version id per file. A save is refused if the file changed elsewhere first.
const canEdit = () => LOCAL || !!githubKey;

const github = (key, file, options = {}) => fetch(REPO_API + file, {
  ...options,
  cache: 'no-store',
  headers: { Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
}).catch(() => null);
const toBase64 = (text) => {
  let bin = '';
  for (const byte of new TextEncoder().encode(text)) bin += String.fromCharCode(byte);
  return btoa(bin);
};
const fromBase64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

// Signed in: read straight from GitHub, so you see your latest save before Pages republishes.
async function load(file, fallback) {
  if (githubKey) {
    const res = await github(githubKey, file);
    if (res?.ok) {
      const { sha, content } = await res.json();
      shas[file] = sha;
      return JSON.parse(fromBase64(content));
    }
    if (res?.status === 401) signOut(); // key expired or revoked
  }
  const res = await fetch(file, { cache: 'no-store' }).catch(() => null);
  return res?.ok ? res.json() : fallback;
}
const loadBrews = () => load(BREWS, []);
const loadLogos = () => load(LOGOS, {}).then((data) => { roasterBook = data; render(); });

function applyEditMode() {
  $('#new-brew').hidden = !canEdit();
  $('#owner').hidden = !githubKey;
  render();
}
function signOut() {
  githubKey = null;
  shas = {};
  localStorage.removeItem(KEY_STORE);
  applyEditMode();
}

const signin = $('#signin');
const signinForm = $('#signin-form');
function openSignin() {
  signinForm.reset();
  $('#signin-error').hidden = true;
  signin.showModal();
}
signinForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  const fail = (message) => { $('#signin-error').textContent = message; $('#signin-error').hidden = false; };
  const key = signinForm.elements.key.value.trim();
  const res = await busy(signinForm, () => github(key, BREWS));
  if (!res) return fail("Couldn't reach GitHub. Check your connection and try again.");
  if (!res.ok) return fail("That key didn't work. Check you copied all of it and that it has access to coffee-journal.");
  const file = await res.json();
  githubKey = key;
  localStorage.setItem(KEY_STORE, key);
  shas[BREWS] = file.sha;
  loadLogos();
  brews = JSON.parse(fromBase64(file.content));
  applyEditMode();
  signin.close();
});
// The installed phone app has no address bar for #signin, so: press and hold a page title for a second.
// Not shown anywhere, and it does nothing without your key.
document.querySelectorAll('.display').forEach((title) => {
  let hold;
  title.addEventListener('pointerdown', () => {
    hold = setTimeout(() => { if (!LOCAL && !githubKey) openSignin(); }, 800);
  });
  for (const type of ['pointerup', 'pointerleave', 'pointercancel']) title.addEventListener(type, () => clearTimeout(hold));
});
$('#signout').addEventListener('click', () => {
  if (confirm("Sign out on this device? You'll need your GitHub key to sign in again.")) signOut();
});

// Disable a form's Save button while it works, so a double-tap can't save twice.
async function busy(formEl, work) {
  const button = formEl.querySelector('[type=submit]');
  button.disabled = true;
  try { return await work(); } finally { button.disabled = false; }
}

// ---------- Add / edit sheet (owner only) ----------
function updateHints() {
  const { dose, water, grind, grinder } = form.elements;
  $('#ratio-hint').textContent = dose.value > 0 && water.value > 0 ? `Ratio 1:${fmt(water.value / dose.value)}` : '';
  $('#grind-hint').textContent = grind.value !== '' ? equivalent(+grind.value, grinder.value) : '';
}
form.addEventListener('input', updateHints);

// Time: just type the digits and the colon goes in by itself (245 → 2:45, 1045 → 10:45).
// Phones show the number pad for this field, which has no colon key.
const timeField = form.elements.time;
timeField.addEventListener('input', () => {
  const digits = timeField.value.replace(/\D/g, '').slice(0, 4);
  const formatted = digits.length > 2 ? `${Number(digits.slice(0, -2))}:${digits.slice(-2)}` : digits;
  if (formatted !== timeField.value) timeField.value = formatted;
});
// Leaving the field with only one or two digits means seconds: 28 → 0:28, 75 → 1:15.
timeField.addEventListener('change', () => {
  if (!/^\d{1,2}$/.test(timeField.value)) return;
  const seconds = Number(timeField.value);
  timeField.value = `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
});

const verdictButtons = document.querySelectorAll('[data-recommend]');
const syncVerdict = () => {
  verdictButtons.forEach((b) => b.setAttribute('aria-pressed', b.dataset.recommend === form.elements.recommend.value));
  placeThumbs();
};
verdictButtons.forEach((b) => b.addEventListener('click', () => {
  const field = form.elements.recommend;
  field.value = field.value === b.dataset.recommend ? '' : b.dataset.recommend;
  syncVerdict();
}));

// Taste words: tap to choose, tap again to clear, as many as fit.
for (const box of document.querySelectorAll('[data-words]')) {
  for (const word of box.dataset.words === 'off' ? Object.keys(OFF_TASTES) : GOOD_TASTES) {
    const chip = Object.assign(el('button', 'chip', word), { type: 'button' });
    chip.addEventListener('click', () => {
      chip.setAttribute('aria-pressed', chip.getAttribute('aria-pressed') !== 'true');
      showTip();
    });
    box.append(chip);
  }
}
const chips = document.querySelectorAll('.chip');
const chosenTastes = () => [...chips].filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.textContent);
function showTip() {
  const tip = nextTime(chosenTastes());
  $('#taste-tip').textContent = tip && `Next time: ${tip}.`;
}

// ---------- Suggestions: a dropdown under the fields that repeat from brew to brew ----------
// It opens when you tap the field and narrows as you type. Typing something new is always fine.
// What you've used before comes first, most used on top, then the common ones.
function suggestions(field) {
  const used = field === 'roaster' ? allRoasters() : groupBy(newestFirst(), (b) => b[field]);
  const known = new Set(used.map((g) => g.key));
  const common = { process: PROCESSES, method: METHODS }[field] || [];
  return [...used, ...common.filter((label) => !known.has(fold(label))).map((label) => ({ key: fold(label), label, brews: [] }))];
}
function suggest(input) {
  const field = input.name;
  const list = Object.assign(el('ul', 'menu'), { id: `${field}-options`, hidden: true });
  list.setAttribute('role', 'listbox');
  list.setAttribute('aria-label', 'Suggestions');
  input.after($('#chevron').content.cloneNode(true), list);
  for (const [name, value] of Object.entries({ role: 'combobox', 'aria-autocomplete': 'list', 'aria-expanded': false, 'aria-controls': list.id })) input.setAttribute(name, value);

  let active = -1; // the highlighted row
  function highlight(i) {
    active = i;
    [...list.children].forEach((row, n) => row.setAttribute('aria-selected', n === i));
    if (i < 0) return input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-activedescendant', list.children[i].id);
    list.children[i].scrollIntoView({ block: 'nearest' });
  }
  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', false);
    highlight(-1);
  }
  function choose(value) {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true })); // updates the logo and hints
    close();
  }
  function open(typed = '') {
    const query = fold(typed.trim());
    const rank = ({ key }) => (key === query ? 2 : key.startsWith(query) ? 1 : 0); // best match on top
    const found = suggestions(field).filter(({ key }) => key.includes(query)).sort((a, b) => rank(b) - rank(a));
    const rows = found.map(({ label, brews }) => {
      const row = el('li', 'option');
      if (field === 'roaster') row.append(roasterMark(label));
      row.append(el('span', '', label));
      if (brews.length) row.append(el('span', 'count', brews.length));
      row.addEventListener('click', () => choose(label));
      return row;
    });
    if (field === 'roaster' && query && !found.some(({ key }) => key === query)) { // not in the list yet
      const row = el('li', 'option');
      row.append($('#plus').content.cloneNode(true), el('span', '', `Add “${typed.trim()}”`));
      row.addEventListener('click', () => { choose(typed.trim()); $('#logo-add').focus(); });
      rows.push(row);
    }
    if (!rows.length) return close();
    rows.forEach((row, i) => { row.id = `${list.id}-${i}`; row.setAttribute('role', 'option'); });
    list.replaceChildren(...rows);
    list.hidden = false;
    input.setAttribute('aria-expanded', true);
    list.scrollIntoView({ block: 'nearest' });
    list.scrollTop = 0;
    highlight(query ? 0 : -1); // while typing, Enter takes the best match
  }

  input.addEventListener('focus', () => open());
  input.addEventListener('click', () => { if (list.hidden) open(); });
  input.addEventListener('input', () => open(input.value));
  input.addEventListener('blur', close);
  list.addEventListener('mousedown', (e) => e.preventDefault()); // keep the field focused while tapping or scrolling the list
  input.addEventListener('keydown', (e) => {
    if (e.isComposing) return;
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) {
      e.preventDefault();
      if (list.hidden) return open();
      const count = list.children.length;
      highlight(active < 0 && step < 0 ? count - 1 : (active + step + count) % count);
    } else if (!list.hidden && (e.key === 'Enter' || e.key === 'Escape')) {
      e.preventDefault(); // Enter picks instead of saving the brew, Escape closes the list and not the form
      e.stopPropagation();
      if (e.key === 'Enter' && active >= 0) list.children[active].click();
      else close();
    }
  });
}
document.querySelectorAll('.combo > input').forEach(suggest);

// Roaster logo: tap the square to pick a picture, or paste one into the form. It's saved together with the brew.
let newLogo = null;
const logoPick = $('#logo-pick');
const logoIcon = logoPick.firstElementChild;
const roasterField = form.elements.roaster;
function showLogo() {
  const name = roasterField.value.trim();
  const picture = newLogo || logoOf(name);
  logoPick.replaceChildren(name && picture ? roasterMark(name, picture) : logoIcon);
  logoPick.disabled = !name;
  logoPick.setAttribute('aria-label', `${picture ? 'Change' : 'Add'} logo${name ? ` for ${name}` : ''}`);
  // No saved logo: offer to add a picture, right where a new roaster was typed
  $('#logo-row').hidden = !name || !!logoOf(name);
  $('#logo-add').textContent = newLogo ? 'Change picture' : 'Add picture';
  $('#logo-hint').textContent = newLogo ? 'Saved together with this brew.'
    : allRoasters().some((r) => r.key === logoKey(name)) ? 'No logo yet. You can skip this.' : 'New roaster. You can skip this.';
}
async function useLogo(file) {
  if (!file || !roasterField.value.trim()) return;
  try {
    newLogo = await toLogo(file);
    showLogo();
  } catch { $('#logo-hint').textContent = "Couldn't read that picture. Try a PNG or JPG."; }
}
roasterField.addEventListener('input', () => {
  if (logoOf(roasterField.value)) newLogo = null; // switched to a roaster that has its own logo
  showLogo();
});
for (const button of [logoPick, $('#logo-add')]) button.addEventListener('click', () => $('#logo-file').click());
$('#logo-file').addEventListener('change', (e) => { useLogo(e.target.files[0]); e.target.value = ''; });
form.addEventListener('paste', (e) => {
  const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
  if (file) { e.preventDefault(); useLogo(file); }
});

function openSheet(brew) {
  for (const el of form.elements) if (el.name && el.type !== 'radio') el.value = brew[el.name] ?? '';
  form.elements.grinder.value = brew.grinder || 'k6';
  syncVerdict();
  newLogo = null;
  showLogo();
  chips.forEach((c) => c.setAttribute('aria-pressed', tasteOf(brew).includes(c.textContent)));
  showTip();
  $('#sheet-title').textContent = brew.id ? 'Edit brew' : 'New brew';
  $('#delete').hidden = !brew.id;
  $('#form-error').hidden = true;
  updateHints();
  sheet.showModal();
}

async function saveLocal(file, next) {
  const res = await fetch(file, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(next),
  }).catch(() => null);
  if (res?.ok) return '';
  if (!res) return "Couldn't reach the local server. Start it with npm start, then open http://localhost:8080.";
  if ([404, 405, 501].includes(res.status)) {
    return "This page isn't running on the journal's own server, so it can't save. Run npm start and open http://localhost:8080.";
  }
  return `Couldn't save (error ${res.status}): ${(await res.text()).slice(0, 120)}`;
}

async function saveToGitHub(file, next, message) {
  const content = toBase64(JSON.stringify(next, null, 2) + '\n');
  const res = await github(githubKey, file, { method: 'PUT', body: JSON.stringify({ message, content, sha: shas[file] }) });
  if (res?.ok) {
    shas[file] = (await res.json()).content.sha;
    return '';
  }
  if (!res) return "Couldn't reach GitHub. Check your connection and try again.";
  if (res.status === 401) {
    signOut();
    return 'Your GitHub key has expired or was revoked. Sign in again with a new one.';
  }
  if (res.status === 409 || res.status === 422) { // changed on another device since this page loaded
    if (file === LOGOS) await loadLogos();
    else { brews = await loadBrews(); render(); }
    return 'The journal changed on another device. Reloaded the latest version, so press Save again.';
  }
  return "This key can't save to the journal. On GitHub, give it Contents: Read and write for coffee-journal.";
}

// Returns '' when saved, otherwise what went wrong.
const save = (file, next, message) => (LOCAL ? saveLocal(file, next) : saveToGitHub(file, next, message));
async function saveFile(file, next, message) {
  const error = await save(file, next, message);
  if (error) {
    $('#form-error').textContent = error;
    $('#form-error').hidden = false;
  }
  return !error;
}

// Returns true when saved. On failure the sheet stays open with an explanation.
async function persist(next, message) {
  if (!(await saveFile(BREWS, next, message))) return false;
  brews = next;
  render();
  return true;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const brew = { ...brews.find((b) => b.id === form.elements.id.value) }; // keep any fields the form doesn't show
  for (const [name, value] of new FormData(form)) {
    brew[name] = form.elements[name].type === 'number' ? (value === '' ? null : +value) : value.trim();
  }
  brew.taste = chosenTastes();
  const message = `${brew.id ? 'Edit' : 'Log'} brew: ${brew.coffee}`;
  brew.id ||= crypto.randomUUID();
  const saved = await busy(form, async () => {
    if (newLogo && brew.roaster) { // a new logo first, once per roaster
      const next = { ...roasterBook, [logoKey(brew.roaster)]: { name: brew.roaster, logo: newLogo } };
      if (!(await saveFile(LOGOS, next, `Logo: ${brew.roaster}`))) return false;
      roasterBook = next;
      newLogo = null;
    }
    return persist([...brews.filter((b) => b.id !== brew.id), brew], message);
  });
  if (saved) sheet.close();
});

$('#delete').addEventListener('click', async () => {
  if (!confirm("Delete this brew? This can't be undone.")) return;
  const { id, coffee } = form.elements;
  const saved = await busy(form, () => persist(brews.filter((b) => b.id !== id.value), `Delete brew: ${coffee.value}`));
  if (saved) sheet.close();
});

$('#new-brew').addEventListener('click', () => {
  openSheet({ date: today() }); // everything else starts empty
});
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => {
  if (e.target === d) d.close(); // tap the dimmed area
}));

// ---------- Roaster list (owner only): add roasters, and add, change or remove logos. Each change saves right away ----------
const roasterList = $('#roaster-list');
const roasterFile = $('#roaster-file');
let pickingFor = null; // the roaster whose picture is being chosen
// Everyone you've brewed (most brews first), then the ones you only added
function allRoasters() {
  const brewed = groupBy(newestFirst(), (b) => b.roaster);
  const known = new Set(brewed.map((g) => g.key));
  const added = Object.entries(roasterBook).filter(([key]) => !known.has(key)).map(([key, r]) => ({ key, label: r.name, brews: [] }));
  return [...brewed, ...added.sort((a, b) => a.label.localeCompare(b.label))];
}
function openRoasters() {
  roasterError('');
  renderRoasters();
  roasterList.showModal();
}
function renderRoasters() {
  $('#roaster-rows').replaceChildren(...allRoasters().map((g) => {
    const has = !!logoOf(g.label);
    const text = el('span', 'roaster-text', g.label);
    text.append(el('span', 'roaster-sub', g.brews.length ? plural(g.brews.length, 'brew') : 'No brews yet'));
    const add = Object.assign(el('button', `btn sm ${has ? 'ghost' : 'outline'}`, has ? 'Change' : 'Add logo'), { type: 'button' });
    add.setAttribute('aria-label', `${add.textContent} for ${g.label}`);
    add.addEventListener('click', () => { pickingFor = g; roasterFile.click(); });
    const row = el('li', 'roaster-row');
    row.append(roasterMark(g.label), text);
    if (has || !g.brews.length) { // with brews: removes the logo. Without: removes the roaster
      const remove = Object.assign(el('button', 'btn sm destructive', 'Remove'), { type: 'button' });
      remove.setAttribute('aria-label', g.brews.length ? `Remove logo for ${g.label}` : `Remove ${g.label} from the list`);
      remove.addEventListener('click', () => {
        const { [g.key]: gone, ...rest } = roasterBook;
        saveRoasters(rest, `Remove ${g.brews.length ? 'logo' : 'roaster'}: ${g.label}`);
      });
      row.append(remove);
    }
    row.append(add);
    return row;
  }));
}
function roasterError(message) {
  $('#roaster-error').textContent = message;
  $('#roaster-error').hidden = !message;
}
async function saveRoasters(next, message) {
  roasterError('');
  roasterList.inert = true; // one change at a time
  const error = await save(LOGOS, next, message);
  if (!error) { roasterBook = next; render(); }
  roasterList.inert = false;
  renderRoasters();
  roasterError(error.replace('press Save again', 'please try again'));
  return !error;
}
async function saveLogo({ key, label }, file) {
  const logo = await toLogo(file).catch(() => null);
  if (!logo) return roasterError("Couldn't read that picture. Try a PNG or JPG.");
  return saveRoasters({ ...roasterBook, [key]: { name: label, logo } }, `Logo: ${label}`);
}
$('#roaster-add').addEventListener('submit', async (e) => {
  e.preventDefault();
  const field = e.target.elements.name;
  const name = field.value.trim().replace(/\s+/g, ' ');
  if (!name) return;
  const known = allRoasters().find((g) => g.key === logoKey(name));
  if (known) return roasterError(`${known.label} is already in your list.`);
  if (await saveRoasters({ ...roasterBook, [logoKey(name)]: { name } }, `Add roaster: ${name}`)) field.value = '';
  field.focus();
});
roasterFile.addEventListener('change', () => {
  const file = roasterFile.files[0];
  if (file) saveLogo(pickingFor, file);
  roasterFile.value = ''; // so the same picture can be chosen again
});

// ---------- Tabs: the highlight slides to the selected option (Watermelon's animated Tabs) ----------
const tabGroups = document.querySelectorAll('.segmented');
function placeThumbs() {
  for (const group of tabGroups) {
    const active = [...group.children].find((el) => el.matches('[aria-current], [aria-pressed="true"], :has(:checked)'));
    if (active && !active.offsetWidth) continue; // hidden right now: placed once it shows (ResizeObserver)
    group.classList.toggle('has-thumb', !!active);
    if (active) {
      group.style.setProperty('--thumb-x', `${active.offsetLeft}px`);
      group.style.setProperty('--thumb-w', `${active.offsetWidth}px`);
    }
  }
  requestAnimationFrame(() => tabGroups.forEach((g) => g.classList.add('placed'))); // slide only after the first placement
}
const tabResize = new ResizeObserver(() => placeThumbs());
tabGroups.forEach((g) => tabResize.observe(g));
document.addEventListener('change', placeThumbs); // radio tabs: grinder, Stock / Red Clix

// ---------- Appearance menu (colours are in style.css; `look` and applyLook in theme.js) ----------
for (const name of Object.keys(look)) {
  document.querySelectorAll(`[name=${name}]`).forEach((r) => {
    r.checked = r.value === look[name];
    r.addEventListener('change', () => {
      look[name] = r.value;
      localStorage.setItem(`coffee-journal:${name}`, r.value);
      applyLook();
    });
  });
}

// ---------- Navigation & chrome ----------
let view = null; // the page showing now
let cameFrom = null; // where a roaster page was opened from: { view, scroll }
function route() {
  if (location.hash === '#signin') { // the private sign-in address
    history.replaceState(null, '', location.pathname + location.search); // don't reopen on refresh
    if (!LOCAL && !githubKey) openSignin();
  }
  const last = view;
  view = { '#grinder': 'grinder', '#stats': 'stats' }[location.hash] || (location.hash.startsWith('#roaster/') ? 'roaster' : 'brews');
  if (view === 'roaster' && last && last !== 'roaster') cameFrom = { view: last, scroll: scrollY };
  for (const name of ['brews', 'stats', 'grinder', 'roaster']) $(`#view-${name}`).hidden = view !== name;
  document.querySelectorAll('[data-view]').forEach((a) => {
    if (a.dataset.view === view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  placeThumbs();
  if (view === 'roaster') {
    $('#roaster-from').textContent = cameFrom?.view === 'stats' ? 'Stats' : 'Brews';
    renderRoaster();
    scrollTo(0, 0);
  } else if (last === 'roaster') { // back where you were in the list, or at the top of a different page
    scrollTo(0, cameFrom?.view === view ? cameFrom.scroll : 0);
    cameFrom = null;
  }
}
addEventListener('hashchange', route);
$('#roaster-back').addEventListener('click', () => { if (cameFrom) history.back(); else location.hash = '#brews'; });

route();
convert();
applyEditMode();
loadBrews().then((data) => { brews = data; render(); });
loadLogos();
