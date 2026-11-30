"""Download the CC0 Poly Haven assets used to build the Ketterdam scenes.

Run with:  python tools/polyhaven/fetch_assets.py

Everything lands in assets/source/polyhaven/<kind>/<id>/ and a manifest
(assets/source/polyhaven/manifest.json) records the source URL, author and
licence of every asset for ASSET_LICENSES.md. Already-downloaded files are
skipped, so re-running is cheap.
"""

from __future__ import annotations

import json
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets" / "source" / "polyhaven"
API = "https://api.polyhaven.com"
HEADERS = {"User-Agent": "crows-ledger-asset-fetch/1.0"}

# id -> resolution. Hero props seen at arm's length get 2k, the rest 1k.
MODELS = {
    # Canal
    "dutch_ship_large_01": "1k", "ship_pinnace": "1k", "street_lamp_01": "1k",
    "street_lamp_02": "1k", "wine_barrel_01": "1k", "wooden_crate_01": "1k",
    "wooden_lantern_01": "1k", "modular_wooden_pier": "1k",
    # Crow Club room
    "GreenChair_01": "2k", "ArmChair_01": "2k", "caged_hanging_light": "2k",
    "brass_goblets": "2k", "wine_bottles_01": "1k", "cigarette_case": "1k",
    "vintage_pocket_watch": "2k", "brass_candleholders": "1k", "ornate_mirror_01": "1k",
    "GothicCabinet_01": "1k", "ClassicConsole_01": "1k", "wooden_candlestick": "1k",
    "treasure_chest": "1k", "Chandelier_03": "1k", "fancy_picture_frame_01": "1k",
    # Crow Club walls: weapons
    "bolt_action_rifle_7_62": "1k", "wooden_handle_saber": "1k", "fish_knife": "1k",
    "antique_estoc": "1k", "ornate_medieval_dagger": "1k",
    # Tavern table dressing
    "painted_wooden_chair_02": "1k", "painted_wooden_stool": "1k", "wooden_stool_01": "1k", "metal_jug": "1k",
    # Tavern table (/table): the tools in the thief's roll
    "crowbar_01": "1k", "pliers": "1k", "flathead_screwdriver": "1k", "screwdriver": "1k", "screwdrivers_02": "1k",
    "rusted_hacksaw": "1k", "wooden_hammer_01": "1k", "cross_pein_hammer": "1k",
}

TEXTURES = {
    # Canal
    "brick_wall_10": "2k", "red_brick_03": "2k", "medieval_red_brick": "2k",
    "dark_brick_wall": "2k", "large_red_bricks": "2k", "whitewashed_brick": "2k",
    "roof_slates_02": "2k", "cobblestone_floor_08": "2k", "seaworn_stone_tiles": "2k",
    "plastered_wall_04": "1k", "wood_peeling_paint_weathered": "1k", "wood_shutter": "1k",
    # Room
    "quatrefoil_jacquard_fabric": "2k", "dark_paneled_wood": "2k", "old_wood_floor": "2k",
    "velour_velvet": "2k", "brown_leather": "4k", "rosewood_veneer1": "2k",  # brown_leather: the tool roll, read up close (10 px/mm)
    "dark_wooden_planks": "1k", "wood_table_worn": "2k", "rough_wood": "1k",
}
TEXTURE_MAPS = {"Diffuse": "diff", "nor_gl": "nor_gl", "Rough": "rough", "AO": "ao", "arm": "arm", "Displacement": "disp"}

HDRIS = {"qwantani_night_puresky": "2k", "rogland_moonlit_night": "1k", "warm_bar": "1k"}
# Lighter copies served to the browser for sky + reflections.
WEB_HDRIS = {"qwantani_night_puresky": "1k", "warm_bar": "1k"}
WEB_HDRI_DIR = ROOT / "public" / "hdri"


def get_json(url: str) -> dict:
    with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=60) as response:
        return json.load(response)


def download(url: str, target: Path) -> None:
    if target.exists() and target.stat().st_size > 0:
        return
    target.parent.mkdir(parents=True, exist_ok=True)
    tmp = target.with_suffix(target.suffix + ".part")
    with urllib.request.urlopen(urllib.request.Request(url, headers=HEADERS), timeout=300) as response:
        tmp.write_bytes(response.read())
    tmp.replace(target)


def plan() -> tuple[list[tuple[str, Path]], dict]:
    jobs: list[tuple[str, Path]] = []
    manifest: dict = {}
    for kind, table in (("models", MODELS), ("textures", TEXTURES), ("hdris", HDRIS)):
        for asset_id, res in table.items():
            info = get_json(f"{API}/info/{asset_id}")
            files = get_json(f"{API}/files/{asset_id}")
            folder = OUT / kind / asset_id
            if kind == "models":
                gltf = files["gltf"][res]["gltf"]
                jobs.append((gltf["url"], folder / Path(gltf["url"]).name))
                jobs += [(inc["url"], folder / rel) for rel, inc in gltf["include"].items()]
            elif kind == "textures":
                for key, short in TEXTURE_MAPS.items():
                    if key in files and res in files[key]:
                        fmt = "png" if key == "Displacement" else "jpg"
                        url = files[key][res][fmt]["url"]
                        jobs.append((url, folder / f"{asset_id}_{short}_{res}.{fmt}"))
            else:
                url = files["hdri"][res]["hdr"]["url"]
                jobs.append((url, folder / Path(url).name))
            manifest[asset_id] = {
                "kind": kind, "name": info["name"], "resolution": res,
                "authors": list(info.get("authors", {})),
                "dimensions_mm": info.get("dimensions"),
                "source": f"https://polyhaven.com/a/{asset_id}", "license": "CC0-1.0",
            }
    return jobs, manifest


def main() -> int:
    jobs, manifest = plan()
    for asset_id, res in WEB_HDRIS.items():
        url = get_json(f"{API}/files/{asset_id}")["hdri"][res]["hdr"]["url"]
        jobs.append((url, WEB_HDRI_DIR / Path(url).name))
    print(f"{len(jobs)} files across {len(manifest)} assets")
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(lambda job: download(*job), jobs))
    (OUT / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    print("done ->", OUT)
    return 0


if __name__ == "__main__":
    sys.exit(main())
