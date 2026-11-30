# Asset licensing inventory

## The Ketterdam scenes (current)

`public/models/canal.glb`, `public/models/room.glb`, their lightmaps under
`public/lightmaps/` and `public/hdri/` are built locally by the scripts in
`tools/` from **CC0-1.0** Poly Haven assets plus original procedural geometry:

- `tools/polyhaven/fetch_assets.py` downloads every asset below and writes
  `assets/source/polyhaven/manifest.json` (source URL, authors, licence).
- `tools/blender/build_canal.py` / `build_room.py` model the canal houses, quays,
  bridge, room shell and card table from scratch and place the Poly Haven props.
- `tools/blender/bake_export.py` bakes Cycles lightmaps and exports the GLBs;
  `scripts/build-web-assets.mjs` compresses them (WebP textures, meshopt).
- `tools/textures/make_textures.py` generates the original lit-window atlas,
  Crow Club sign, poker-chip and water-ripple textures; `make_posters.py` prints
  the four original wall posters (system fonts rendered to pixels; artwork from
  the crow silhouettes rendered by `tools/blender/render_crow_silhouette.py`);
  `make_crow_mask.py` builds the title-card crow (`public/crow-mask.svg`) from
  procedural feather shapes (original artwork).

### Non-Poly Haven sources (all CC0-1.0)

| Asset | Used for | Source | Author | Licence |
|---|---|---|---|---|
| Raven ("raven 0") | Source of the crow silhouettes printed on the wall posters (`tools/blender/build_crow.py`, `render_crow_silhouette.py`) | <https://opengameart.org/content/raven-0> | Teh_Bucket | CC0 |
| CharacterCreator generated bodies, trenchcoat, jacket, shirt, dress, jeans, boots, shoes, hairstyles and idle clips (MakeHuman system assets) | Every figure: the crowd in the hall and on the quays, and the two animated speakers (`tools/blender/build_figures.py`; hats, cane, cards and tankard modelled there) | `tools/vendor/CharacterCreator/output/` (see its `LICENSE-NOTES.md`) | Kasper Olesen / MakeHuman | CC0 |

Poly Haven licence: <https://polyhaven.com/license> (CC0, no attribution required;
credited here anyway).

### Models

| Asset | ID | Authors | Res |
|---|---|---|---|
| [Antique Estoc](https://polyhaven.com/a/antique_estoc) | `antique_estoc` | James Ray Cock, Ulan Cabanilla | 1k |
| [Arm Chair 01](https://polyhaven.com/a/ArmChair_01) | `ArmChair_01` | Kirill Sannikov | 2k |
| [Bolt Action Rifle 7.62](https://polyhaven.com/a/bolt_action_rifle_7_62) | `bolt_action_rifle_7_62` | Mateusz Sadek | 1k |
| [Brass Candleholders](https://polyhaven.com/a/brass_candleholders) | `brass_candleholders` | Tina | 1k |
| [Brass Goblets](https://polyhaven.com/a/brass_goblets) | `brass_goblets` | Tina | 2k |
| [Caged Hanging Light](https://polyhaven.com/a/caged_hanging_light) | `caged_hanging_light` | Ulan Cabanilla | 2k |
| [Chandelier 03](https://polyhaven.com/a/Chandelier_03) | `Chandelier_03` | Kirill Sannikov | 1k |
| [Cigarette Case](https://polyhaven.com/a/cigarette_case) | `cigarette_case` | Michał Wiśniewski | 1k |
| [Classic Console 01](https://polyhaven.com/a/ClassicConsole_01) | `ClassicConsole_01` | Kirill Sannikov | 1k |
| [Dutch Ship Large 01](https://polyhaven.com/a/dutch_ship_large_01) | `dutch_ship_large_01` | James Ray Cock, Rico Cilliers, Nicolò Zubbini | 1k |
| [Fancy Picture Frame 01](https://polyhaven.com/a/fancy_picture_frame_01) | `fancy_picture_frame_01` | Rob Tuytel, Rico Cilliers | 1k |
| [Fish Knife](https://polyhaven.com/a/fish_knife) | `fish_knife` | Mateusz Sadek | 1k |
| [Gothic Cabinet 01](https://polyhaven.com/a/GothicCabinet_01) | `GothicCabinet_01` | Kirill Sannikov | 1k |
| [Green Chair 01](https://polyhaven.com/a/GreenChair_01) | `GreenChair_01` | Kirill Sannikov | 2k |
| [Metal Jug](https://polyhaven.com/a/metal_jug) | `metal_jug` | Anzor Lezhava | 1k |
| [Modular Wooden Pier](https://polyhaven.com/a/modular_wooden_pier) | `modular_wooden_pier` | Rico Cilliers | 1k |
| [Ornate Medieval Dagger](https://polyhaven.com/a/ornate_medieval_dagger) | `ornate_medieval_dagger` | Sofia Pahaoja | 1k |
| [Ornate Mirror 01](https://polyhaven.com/a/ornate_mirror_01) | `ornate_mirror_01` | James Ray Cock | 1k |
| [Painted Wooden Chair 02](https://polyhaven.com/a/painted_wooden_chair_02) | `painted_wooden_chair_02` | Kirill Sannikov | 1k |
| [Painted Wooden Stool](https://polyhaven.com/a/painted_wooden_stool) | `painted_wooden_stool` | Kirill Sannikov | 1k |
| [Ship Pinnace](https://polyhaven.com/a/ship_pinnace) | `ship_pinnace` | James Ray Cock, Rico Cilliers, Nicolò Zubbini, Yann Kervran | 1k |
| [Street Lamp 01](https://polyhaven.com/a/street_lamp_01) | `street_lamp_01` | Josh Dean | 1k |
| [Street Lamp 02](https://polyhaven.com/a/street_lamp_02) | `street_lamp_02` | Josh Dean | 1k |
| [Treasure Chest](https://polyhaven.com/a/treasure_chest) | `treasure_chest` | Rico Cilliers | 1k |
| [Vintage Pocket Watch](https://polyhaven.com/a/vintage_pocket_watch) | `vintage_pocket_watch` | Tal Swicegood | 2k |
| [Wine Barrel 01](https://polyhaven.com/a/wine_barrel_01) | `wine_barrel_01` | James Ray Cock | 1k |
| [Wine Bottles 01](https://polyhaven.com/a/wine_bottles_01) | `wine_bottles_01` | Rico Cilliers, Jurita Burger | 1k |
| [Wooden Candlestick](https://polyhaven.com/a/wooden_candlestick) | `wooden_candlestick` | Josh Dean | 1k |
| [Wooden Crate 01](https://polyhaven.com/a/wooden_crate_01) | `wooden_crate_01` | James Ray Cock | 1k |
| [Wooden Handle Saber](https://polyhaven.com/a/wooden_handle_saber) | `wooden_handle_saber` | Ulan Cabanilla | 1k |
| [Wooden Lantern 01](https://polyhaven.com/a/wooden_lantern_01) | `wooden_lantern_01` | James Ray Cock | 1k |
| [Wooden Stool 01](https://polyhaven.com/a/wooden_stool_01) | `wooden_stool_01` | Kuutti Siitonen | 1k |

### Textures

| Asset | ID | Authors | Res |
|---|---|---|---|
| [Brick Wall 10](https://polyhaven.com/a/brick_wall_10) | `brick_wall_10` | Dimitrios Savva | 2k |
| [Brown Leather](https://polyhaven.com/a/brown_leather) | `brown_leather` | Rob Tuytel | 1k |
| [Cobblestone Floor 08](https://polyhaven.com/a/cobblestone_floor_08) | `cobblestone_floor_08` | Rob Tuytel | 2k |
| [Dark Brick Wall](https://polyhaven.com/a/dark_brick_wall) | `dark_brick_wall` | Dario Barresi, Dimitrios Savva | 2k |
| [Dark Paneled Wood](https://polyhaven.com/a/dark_paneled_wood) | `dark_paneled_wood` | Dimitrios Savva | 2k |
| [Dark Wooden Planks](https://polyhaven.com/a/dark_wooden_planks) | `dark_wooden_planks` | Amal Kumar | 1k |
| [Large Red Bricks](https://polyhaven.com/a/large_red_bricks) | `large_red_bricks` | Rob Tuytel | 2k |
| [Medieval Red Brick](https://polyhaven.com/a/medieval_red_brick) | `medieval_red_brick` | Rob Tuytel | 2k |
| [Old Wood Floor](https://polyhaven.com/a/old_wood_floor) | `old_wood_floor` | Guillaume Monsergent | 2k |
| [Plastered Wall 04](https://polyhaven.com/a/plastered_wall_04) | `plastered_wall_04` | Rob Tuytel | 1k |
| [Quatrefoil Jacquard Fabric](https://polyhaven.com/a/quatrefoil_jacquard_fabric) | `quatrefoil_jacquard_fabric` | colormass, Rico Cilliers | 2k |
| [Red Brick 03](https://polyhaven.com/a/red_brick_03) | `red_brick_03` | Rob Tuytel | 2k |
| [Roof Slates 02](https://polyhaven.com/a/roof_slates_02) | `roof_slates_02` | Rob Tuytel | 2k |
| [Rosewood Veneer1](https://polyhaven.com/a/rosewood_veneer1) | `rosewood_veneer1` | Jenelle van Heerden | 2k |
| [Rough Wood](https://polyhaven.com/a/rough_wood) | `rough_wood` | Rob Tuytel | 1k |
| [Seaworn Stone Tiles](https://polyhaven.com/a/seaworn_stone_tiles) | `seaworn_stone_tiles` | Dimitrios Savva | 2k |
| [Velour Velvet](https://polyhaven.com/a/velour_velvet) | `velour_velvet` | colormass, Rico Cilliers | 2k |
| [Whitewashed Brick](https://polyhaven.com/a/whitewashed_brick) | `whitewashed_brick` | Charlotte Baglioni | 2k |
| [Wood Peeling Paint Weathered](https://polyhaven.com/a/wood_peeling_paint_weathered) | `wood_peeling_paint_weathered` | Rob Tuytel, Dimitrios Savva | 1k |
| [Wood Shutter](https://polyhaven.com/a/wood_shutter) | `wood_shutter` | Dimitrios Savva | 1k |
| [Wood Table Worn](https://polyhaven.com/a/wood_table_worn) | `wood_table_worn` | Dimitrios Savva, Rico Cilliers | 2k |

### HDRIs

| Asset | ID | Authors | Res |
|---|---|---|---|
| [Qwantani Night (Pure Sky)](https://polyhaven.com/a/qwantani_night_puresky) | `qwantani_night_puresky` | Greg Zaal, Jarod Guest | 2k |
| [Rogland Moonlit Night](https://polyhaven.com/a/rogland_moonlit_night) | `rogland_moonlit_night` | Greg Zaal | 1k |
| [Warm Bar](https://polyhaven.com/a/warm_bar) | `warm_bar` | Greg Zaal, Jarod Guest | 1k |

## Superseded assets (no longer loaded by the site)

- `public/models/strategist.glb` (CC0, assembled from kblood/CharacterCreator
  MakeHuman output; see `tools/blender/create_strategist_cc0.py`).
- `public/models/gambling-room.glb`, `public/models/port-city.glb` and
  `public/textures/generated/*` (original procedural assets).

The upstream GPL CharacterCreator scripts remain under `tools/vendor` for audit only.
