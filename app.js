// Same grind on both grinders: KINGrinder K6 clicks ↔ Comandante C40 clicks (stock), both counted
// from zero (burrs touching). Two straight parts that meet at K6 80 = C40 25:
//   fine,   K6 0–80: 3.2 K6 clicks per C40 click. Puts Comandante's espresso range (7–13) at K6 22–42,
//                    in line with K6 espresso settings published online (22–45).
//   coarse, K6 80+:  6 K6 clicks per C40 click, fitted to my taste notes (80 ≈ 25, 100 ≈ 28, 110 ≈ 30).
//                    Puts Comandante's French press range (26–37) at K6 86–152, matching published K6
//                    French press settings (82–154, KINGrinder: 150).
// A single ratio can't fit both: 3.2 misses the notes at 110 by 4 clicks, and 6 makes espresso far too coarse.
const BEND = { k6: 80, c40: 25 };
const K6_PER_C40 = { fine: 3.2, coarse: 6 };
// Burr travel per click (µm), from the spec sheets. For reference only: the burrs differ,
// so equal travel is NOT an equal grind.
const TRAVEL_UM = { k6: 16, stock: 30, redclix: 15 };

const $ = (sel, root = document) => root.querySelector(sel);
const fmt = (n) => +n.toFixed(1);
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

const scale = () => (redClix() ? 2 : 1);
const toC40 = (k6) =>
  (k6 <= BEND.k6 ? k6 / K6_PER_C40.fine : BEND.c40 + (k6 - BEND.k6) / K6_PER_C40.coarse) * scale();
function toK6(c40) {
  const c = c40 / scale();
  return c <= BEND.c40 ? c * K6_PER_C40.fine : BEND.k6 + (c - BEND.c40) * K6_PER_C40.coarse;
}
// K6 clicks per Comandante click at a given K6 setting: how much to turn when dialing in.
const stepAt = (k6) => (k6 < BEND.k6 ? K6_PER_C40.fine : K6_PER_C40.coarse) / scale();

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
  const k6 = parseFloat(cv.k6.value);
  $('#cv-step').textContent = isNaN(k6) ? ''
    : `Around here, 1 ${redClix() ? 'Red Clix' : 'Comandante'} click ≈ ${fmt(stepAt(k6))} K6 clicks.`;
}
for (const [key, input] of Object.entries(cv)) input.addEventListener('input', () => convert(key));

const savedC40 = $(`[name=c40][value="${localStorage.getItem('c40')}"]`);
if (savedC40) savedC40.checked = true;
document.querySelectorAll('[name=c40]').forEach((r) => r.addEventListener('change', () => {
  localStorage.setItem('c40', r.value);
  convert();
  render(); // cards show the Comandante equivalent too
}));

// ---------- Brew list ----------
function card(b) {
  const li = $('#brew-card').content.firstElementChild.cloneNode(true);
  $('.coffee', li).textContent = b.coffee;
  $('.roaster', li).textContent = b.roaster || '';
  const date = $('.date', li);
  date.dateTime = b.date;
  date.textContent = formatDate(b.date);
  const verdict = $('.verdict', li);
  verdict.textContent = VERDICTS[b.recommend] || '';
  if (VERDICTS[b.recommend]) verdict.classList.add(b.recommend);
  const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text });
  const grinder = b.grinder || 'k6'; // brews logged before the grinder choice existed were K6

  // Bubbles: how it was brewed, how the coffee was processed, which grinder
  $('.tags', li).replaceChildren(...[b.method, b.process, GRINDER_NAMES[grinder]].filter(Boolean)
    .map((text) => el('span', 'badge outline', text)));

  // The four numbers that matter, big; units small and grey so the numbers read first
  const stat = (name, value, unit) => {
    const dd = $(`.${name}`, li);
    if (value == null || value === '') return dd.parentElement.remove();
    dd.textContent = value;
    if (unit) dd.append(el('span', 'unit', unit));
  };
  stat('temp', b.temp, '°C');
  stat('grind', b.grind);
  stat('dose', [b.dose, b.water].filter((g) => g != null).join(' → '), 'g');
  stat('time', b.time);
  $('.notes', li).textContent = b.notes || '';

  // Secondary details, only on request
  const extras = [
    b.dose && b.water && ['Ratio', `1:${fmt(b.water / b.dose)}`],
    b.grind != null && [GRINDER_NAMES[otherGrinder(grinder)], `≈ ${onOtherGrinder(b.grind, grinder)} clicks`],
    b.waterType && ['Water', b.waterType],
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

// Overall impression: tap one to choose, tap it again to clear. Stored as 'yes', 'no' or ''.
const VERDICTS = { yes: 'Recommended', no: 'Not for me' };

const formatDate = (iso) => new Date(`${iso}T00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

// ---------- Search ----------
// Matches everything written on a card. Every word must match, and accents don't matter ("cafe" finds "Café").
const fold = (text) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
function matches(b, query) {
  const text = fold([b.coffee, b.roaster, b.process, b.method, b.waterType, b.notes, VERDICTS[b.recommend], GRINDER_NAMES[b.grinder || 'k6'],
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
  recommend: (b) => VERDICTS[b.recommend],
};
const chosen = { roaster: new Set(), process: new Set(), recommend: new Set() }; // folded keys
const filterMenus = document.querySelectorAll('.filter');
const passesFilters = (b) => Object.entries(chosen).every(([facet, keys]) => !keys.size || keys.has(fold(FACETS[facet](b) || '')));

// Rebuild each menu's options (with counts) from the brews you've logged.
function buildFilters() {
  for (const menu of filterMenus) {
    const facet = menu.dataset.facet;
    const options = new Map(); // folded key → { label, count }
    if (facet === 'recommend') Object.values(VERDICTS).forEach((v) => options.set(fold(v), { label: v, count: 0 }));
    for (const b of newestFirst()) {
      const value = FACETS[facet](b);
      if (!value) continue;
      const option = options.get(fold(value)) ?? options.set(fold(value), { label: value, count: 0 }).get(fold(value));
      option.count++;
    }
    for (const key of chosen[facet]) if (!options.has(key)) chosen[facet].delete(key); // value no longer logged
    const list = [...options].sort(([, a], [, b]) => facet === 'recommend' ? 0 : a.label.localeCompare(b.label));
    const rows = list.map(([key, { label, count }]) => {
      const row = document.createElement('label');
      row.className = 'option';
      const box = Object.assign(document.createElement('input'), { type: 'checkbox', value: key, checked: chosen[facet].has(key) });
      box.addEventListener('change', () => {
        if (box.checked) chosen[facet].add(key); else chosen[facet].delete(key);
        render();
      });
      row.append(box, Object.assign(document.createElement('span'), { textContent: label }),
        Object.assign(document.createElement('span'), { className: 'count', textContent: count }));
      return row;
    });
    const empty = Object.assign(document.createElement('p'), { className: 'menu-empty', textContent: 'None logged yet.' });
    $('.menu', menu).replaceChildren(...(rows.length ? rows : [empty]));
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
filterMenus.forEach((d) => d.addEventListener('toggle', () => {
  if (d.open) filterMenus.forEach((other) => { if (other !== d) other.open = false; });
}));
document.addEventListener('click', (e) => filterMenus.forEach((d) => { if (d.open && !d.contains(e.target)) d.open = false; }));
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  filterMenus.forEach((d) => { if (d.open) { d.open = false; $('summary', d).focus(); } });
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
  // Roasters you've used before show up as suggestions in the Roaster field.
  const roasters = [...new Set(brews.map((b) => b.roaster).filter(Boolean))].sort((a, b) => a.localeCompare(b));
  $('#roasters').replaceChildren(...roasters.map((r) => new Option(r)));
  // Processes: the common list, then any of your own that aren't in it (ignoring case and accents).
  const known = new Set(PROCESSES.map(fold));
  const own = [...new Set(brews.map((b) => b.process).filter((p) => p && !known.has(fold(p))))].sort((a, b) => a.localeCompare(b));
  $('#processes').replaceChildren(...[...PROCESSES, ...own].map((p) => new Option(p)));
}

// ---------- Owner sign-in (public site) ----------
// Saves go straight to GitHub using a fine-grained key that can only write to this repo. The key stays
// in this browser, and GitHub checks it on every save. There's no server here for bots to attack.
const FILE_API = 'https://api.github.com/repos/saifmandour/coffee-journal/contents/brews.json';
const KEY_STORE = 'coffee-journal:github-key';
let githubKey = LOCAL ? null : localStorage.getItem(KEY_STORE);
let fileSha = null; // GitHub's version id for brews.json. A save is refused if it changed elsewhere first.
const canEdit = () => LOCAL || !!githubKey;

const github = (key, options = {}) => fetch(FILE_API, {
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
async function loadBrews() {
  if (githubKey) {
    const res = await github(githubKey);
    if (res?.ok) {
      const file = await res.json();
      fileSha = file.sha;
      return JSON.parse(fromBase64(file.content));
    }
    if (res?.status === 401) signOut(); // key expired or revoked
  }
  const res = await fetch('brews.json', { cache: 'no-store' }).catch(() => null);
  return res?.ok ? res.json() : [];
}

function applyEditMode() {
  $('#new-brew').hidden = !canEdit();
  $('#owner').hidden = !githubKey;
  render();
}
function signOut() {
  githubKey = null;
  fileSha = null;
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
  const res = await busy(signinForm, () => github(key));
  if (!res) return fail("Couldn't reach GitHub. Check your connection and try again.");
  if (!res.ok) return fail("That key didn't work. Check you copied all of it and that it has access to coffee-journal.");
  const file = await res.json();
  githubKey = key;
  localStorage.setItem(KEY_STORE, key);
  fileSha = file.sha;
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

function openSheet(brew) {
  for (const el of form.elements) if (el.name && el.type !== 'radio') el.value = brew[el.name] ?? '';
  form.elements.grinder.value = brew.grinder || 'k6';
  syncVerdict();
  $('#sheet-title').textContent = brew.id ? 'Edit brew' : 'New brew';
  $('#delete').hidden = !brew.id;
  $('#form-error').hidden = true;
  updateHints();
  sheet.showModal();
}

async function saveLocal(next) {
  const res = await fetch('brews.json', {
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

async function saveToGitHub(next, message) {
  const content = toBase64(JSON.stringify(next, null, 2) + '\n');
  const res = await github(githubKey, { method: 'PUT', body: JSON.stringify({ message, content, sha: fileSha }) });
  if (res?.ok) {
    fileSha = (await res.json()).content.sha;
    return '';
  }
  if (!res) return "Couldn't reach GitHub. Check your connection and try again.";
  if (res.status === 401) {
    signOut();
    return 'Your GitHub key has expired or was revoked. Sign in again with a new one.';
  }
  if (res.status === 409 || res.status === 422) { // changed on another device since this page loaded
    brews = await loadBrews();
    render();
    return 'The journal changed on another device. Reloaded the latest version, so press Save again.';
  }
  return "This key can't save to the journal. On GitHub, give it Contents: Read and write for coffee-journal.";
}

// Returns true when saved. On failure the sheet stays open with an explanation.
async function persist(next, message) {
  const error = LOCAL ? await saveLocal(next) : await saveToGitHub(next, message);
  if (error) {
    $('#form-error').textContent = error;
    $('#form-error').hidden = false;
    return false;
  }
  brews = next;
  render();
  return true;
}

form.addEventListener('submit', async (e) => {
  e.preventDefault();
  const brew = {};
  for (const [name, value] of new FormData(form)) {
    brew[name] = form.elements[name].type === 'number' ? (value === '' ? null : +value) : value.trim();
  }
  const message = `${brew.id ? 'Edit' : 'Log'} brew: ${brew.coffee}`;
  brew.id ||= crypto.randomUUID();
  const saved = await busy(form, () => persist([...brews.filter((b) => b.id !== brew.id), brew], message));
  if (saved) sheet.close();
});

$('#delete').addEventListener('click', async () => {
  if (!confirm("Delete this brew? This can't be undone.")) return;
  const { id, coffee } = form.elements;
  const saved = await busy(form, () => persist(brews.filter((b) => b.id !== id.value), `Delete brew: ${coffee.value}`));
  if (saved) sheet.close();
});

// New brews start from your latest recipe, since an experiment usually changes one thing.
$('#new-brew').addEventListener('click', () => {
  openSheet({ ...newestFirst()[0], id: '', date: today(), notes: '', recommend: '' }); // a verdict belongs to one cup
});
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => {
  if (e.target === d) d.close(); // tap the dimmed area
}));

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

// ---------- Navigation & chrome ----------
function route() {
  if (location.hash === '#signin') { // the private sign-in address
    history.replaceState(null, '', location.pathname + location.search); // don't reopen on refresh
    if (!LOCAL && !githubKey) openSignin();
  }
  const view = location.hash === '#grinder' ? 'grinder' : 'brews';
  $('#view-brews').hidden = view !== 'brews';
  $('#view-grinder').hidden = view !== 'grinder';
  document.querySelectorAll('[data-view]').forEach((a) => {
    if (a.dataset.view === view) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  placeThumbs();
}
addEventListener('hashchange', route);

route();
convert();
applyEditMode();
loadBrews().then((data) => { brews = data; render(); });
