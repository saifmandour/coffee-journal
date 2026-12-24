# Coffee Journal

A log of my specialty coffee experiments: coffee, roaster, water, temperature, grinder and grind, dose, method, time and tasting notes.
Each brew can have taste words (Sweet, Fruity, Bright…). Off tastes such as Sour or Bitter come with a tip for next time. The **Stats** tab turns the log into totals,
typical settings of the brews you recommend, your taste profile, and your most-used roasters, processes and methods.
It also has a KINGrinder K6 → Comandante C40 grind converter.

The palette button in the header sets the look: light, dark or auto (follows the device), and neutral or **pink**, matched to my drippers.
The choice is remembered in that browser. The colours are at the top of `style.css`.

## Log a brew

```sh
npm start   # then open http://localhost:8080
```

On your own computer you get a **New brew** button. Entries are saved to `brews.json`, and roaster logos to `roasters.json`.
Add roasters and logos under **Stats → Roasters → Edit roasters**.
Tap a roaster on a card or in Stats to open its page: what you tried, what worked and what didn't.
Tap a tag on a card (V60 Switch, Natural, Recommended…) to filter by it, and again to undo.
No dependencies are needed, only Node.

## Edit from your phone or any browser

Everyone sees the journal read-only. You sign in once per device at the private address
**https://saifmandour.github.io/coffee-journal/#signin**. It isn't linked anywhere on the site. Bookmark it.

You'll need a GitHub key (fine-grained personal access token):

1. GitHub → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**
2. **Name:** `coffee-journal` · **Expiration:** your choice (e.g. 1 year)
3. **Repository access:** *Only select repositories* → `coffee-journal`
4. **Permissions → Repository permissions → Contents: Read and write.** Leave everything else alone.
5. Generate it, and save the key in your password manager. GitHub shows it only once.

Paste the key on the sign-in page. It stays in that browser, so you're signed in until you tap **Sign out**.
Every save becomes a commit, and the public site updates in about a minute.

**Security:** the site has no server or login form to attack. Saves go straight to GitHub, which checks the key every time.
The key only works for this one repo, and you can cancel it on GitHub at any time, for example if you lose your phone.
A security rule on the page only allows its own code and GitHub's API, which keeps injected scripts away from the key.
After editing online, run `git pull` before working locally.

## Publish

Live at **https://saifmandour.github.io/coffee-journal/**. The repo is public.

1. **Turn on GitHub Pages, once:** repo → **Settings → Pages → Build and deployment → Source: GitHub Actions.**
2. **Deploys are automatic:** `.github/workflows/pages.yml` publishes the site on every push to `main`, and every brew
   saved online is also a push. Progress is in the repo's **Actions** tab, and a deploy takes about a minute.
   Only the website files are published. `server.js`, `package.json` and the README stay out. If you add a new file the
   site needs, add it to the list in that workflow.

## On your phone

- **Install it:** open the site. On iPhone, tap Safari → Share → **Add to Home Screen**. On Android, tap Chrome → ⋮ → **Install app / Add to Home screen**.
  You get the coffee-cup icon, and the site opens full-screen like an app.
- **Sign in inside the installed app:** it has no address bar for `#signin`, so **press and hold the big page title** ("Brews") for a second.
  On iPhone, the installed app keeps its own storage, separate from Safari, so you sign in once there as well.

## Grind conversion

**1 C40 click ≈ 3.625 K6 clicks** (stock axle), at any setting. Each grinder is counted from its own zero:
the K6 where the dial stops at 0, the C40 where the handle stops falling under its own weight. Red Clix doubles the C40 number.

It's the ratio of vertical burr travel per click:

| | µm per click | Source |
|---|---|---|
| K6 | 16 | KINGrinder's spec, assumed to be vertical travel |
| C40 with Red Clix | 29 | "Vertical burr pitch" on the [RX35 data sheet](https://homebaristashop.ch/wp-content/uploads/2018/07/Information-Red-Clix-Drivetrain.pdf) |
| C40 stock | 58 | One stock click is two Red Clix clicks |

The 30 µm usually quoted for the C40 (15 µm with Red Clix) is the change in particle size, not burr travel.

Checked against my taste notes: K6 100 ≈ 28 and 110 ≈ 30 fit. 80 ≈ 25 doesn't, the ratio gives 22.

Checked against both makers' settings ([K6 manual](https://www.kingrinder.com/manual),
[Comandante UK](https://comandantegrinder.co.uk/blogs/news/your-first-week-with-a-comandante)):

| Method | K6 manual | → C40 (this conversion) | Comandante range |
|---|---|---|---|
| Turkish | 20 | 5.5 | 3–8 |
| Espresso | 40 | 11 | 7–13 |
| Moka pot | 65 | 18 | 14–20 |
| Pour-over | 100 | 27.6 | 18–35 |
| French press | 120 | 33 | 25–35 |

Treat it as a starting point, within about 2 C40 clicks. I found no lab particle measurements for either grinder,
and Honest Coffee Guide's ranges come out nearer 3.2. To change it, edit `TRAVEL_UM` at the top of `app.js`.
