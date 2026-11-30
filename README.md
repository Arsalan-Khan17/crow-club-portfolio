# The Crow Club: a portfolio you walk into

A developer portfolio set in Ketterdam, the city of Leigh Bardugo's *Six of
Crows*. Instead of a page of cards, the visitor flies along a canal into the
Crow Club, where a merchant hires you at a card table, and your career is
what you put on it.

- **`/`, the story:** a scroll-driven 3D scene in six acts. You show your
  tools (skills), open the ledger (jobs), name your schooling, unroll the
  plans of past work (projects), and leave your card and your CV.
- **`/table`, the table:** everything left on the table afterwards, to pick
  up and read: the ledger, the tool roll, the plans, the visiting card (turn
  it over), and the sealed dossier that downloads your CV.
- **`/brief`, the short version:** a notice board for anyone short on time,
  on one page. Red string runs from each skill to the work that used it. It
  prints cleanly too.

It ships with a made-up person, **Alex Morgan**, so you can see where
everything goes. Replace them with yourself.

Built with Next.js, React Three Fiber and three.js. The scenes, the figures
and most of the props were modelled and lit in Blender, with the lighting
baked into textures, so it runs on ordinary laptops and phones.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
npm run build      # a static export in out/
```

Node 20 or later.

## Make it yours

Everything about the person lives in `src/data/`. Edit these, in this order:

| File | What it holds |
|---|---|
| `src/data/profile.ts` | Your name, role, tagline, where you work from, the site's description, and your CV's file name. **Start here:** every page, card and texture that names you reads it from this file. |
| `src/data/dossier.ts` | Your jobs (the ledger), schooling, languages, contact lines, and four projects (the plans). |
| `src/data/skills.ts` | Your eight skills: name, discipline, a description and a one-line note. |
| `src/data/plans.ts` | The plan sheets. The middle sheet is a drawing of the *inside* of your first project: the gate (how people get in) and the rooms (what runs behind it). Rewrite its notes for your project. |
| `src/data/story.ts` | The script: what the merchant asks and what you answer, act by act. Rewrite your lines to match your record. The timings (`at(…)`, `plan(…)`) can stay as they are. |
| `public/files/cv.pdf` | Your CV, downloaded from the dossier on every page. Keep your phone number off it: the site is public. |
| `src/app/opengraph-image.jpg`, `twitter-image.jpg` | The picture shown when your link is shared (1200 × 630). A screenshot of your `/brief` page works well. Update the matching `.alt.txt` files too. |

### What is fixed, and why

Some numbers are built into the 3D models and the story's choreography:

- **Eight skills.** The tool roll is a modelled object with eight pockets,
  and each skill's name and icon are burned into its pocket. You can rewrite
  the descriptions and notes freely. To change the skill *names*, rebuild
  the roll in Blender (see below), or the pockets will show the old names.
- **Four jobs** in the ledger, one page each, most recent first.
- **Four projects**, two to a sheet. The first is the one whose inside is
  drawn on the middle sheet. Mark it `locked: true` if its address only
  shows a sign-in page.
- **One school** entry in the ledger's schooling page.

### Rebuilding the 3D assets (optional)

You only need this to change the models themselves, for example the skill
names on the tool roll. It needs Blender and Python, and downloads the
source assets from Poly Haven (CC0):

1. `python tools/polyhaven/fetch_assets.py`: fetches the source models, textures and HDRIs into `assets/source/`.
2. With `npm run dev` running: `node scripts/make-tool-marks.mjs` draws the pocket marks from `src/data/skills.ts`. Icons for other skill names go in `tools/blender/tool_marks.json` as SVG paths ([Simple Icons](https://simpleicons.org) has most).
3. `blender --background --python tools/blender/build_toolroll.py`, then the other `build_*.py` scripts and `bake_export.py` as needed.
4. `node scripts/build-web-assets.mjs` compresses the results into `public/models/`.

The story's figures came from MakeHuman's CC0 assets through
CharacterCreator, which is not included. The built figures in
`public/models/actors.glb` are, so you only need it to remodel them.

## Deploy (free)

The site builds to plain static files, so any static host works.

**Cloudflare Workers (static assets).** Requests for static files are free
and not metered on the free plan.

1. Push your copy to GitHub.
2. In the Cloudflare dashboard: Workers & Pages → Create → Import a repository.
3. Build command `npx next build`, deploy command `npx wrangler deploy`.
4. Rename the Worker in `wrangler.jsonc` (`name`) to match the one in the dashboard.
5. Add a build variable `NEXT_PUBLIC_SITE_URL` with your site's address (for example `https://portfolio.your-name.workers.dev`), then redeploy. Without it, shared links show no preview image.

Cache rules for the 3D assets are in `public/_headers`.

**Vercel** also works out of the box (`vercel.json` holds the same cache rules).

## Licences and credits

- **Code:** MIT, see [`LICENSE`](LICENSE).
- **3D assets, textures and HDRIs:** CC0, from Poly Haven and others, listed
  with their authors in [`ASSET_LICENSES.md`](ASSET_LICENSES.md).
- **Music:** "Lost Time" by Kevin MacLeod (incompetech.com), licensed under
  [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The credit is
  shown on the table's sign-off sheet; keep it if you keep the music.
- **Fonts:** Google Fonts, under the SIL Open Font Licence.
- ***Six of Crows*** and Ketterdam belong to Leigh Bardugo. This is an
  unofficial fan homage, not affiliated with or endorsed by the author or
  her publishers. Keep the notice the site shows on arrival.

Originally built by Arsalan Khan for his own portfolio:
<https://portfolio.arsalankhan17.workers.dev>.
