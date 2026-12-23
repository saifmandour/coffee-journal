// Appearance: neutral or pink, in light or dark. Dark/light follows the device until you pick one.
// Loaded in <head> before the page draws, so saved choices never flash the wrong colours first.
const BAR_COLOURS = { // browser bar on phones: same as --background in style.css
  neutral: { light: '#ffffff', dark: '#0a0a0a' },
  pink: { light: '#fff5f6', dark: '#140b0d' },
};
const darkDevice = matchMedia('(prefers-color-scheme: dark)');
const look = {
  theme: localStorage.getItem('coffee-journal:theme') || 'neutral', // 'neutral' | 'pink'
  mode: localStorage.getItem('coffee-journal:mode') || 'auto', // 'light' | 'dark' | 'auto'
};

function applyLook() {
  const mode = look.mode === 'auto' ? (darkDevice.matches ? 'dark' : 'light') : look.mode;
  Object.assign(document.documentElement.dataset, { theme: look.theme, mode });
  document.querySelector('meta[name="theme-color"]').content = BAR_COLOURS[look.theme][mode];
}
applyLook();
darkDevice.addEventListener('change', applyLook);
