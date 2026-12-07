#!/usr/bin/env python3
"""
Stage 1 Smart Spritesheet Slicer for Riftwater Cove (spritesheet v2).
Source: public/Gemini_Generated_Image_47.jpeg (solid #FFFFFF background, non-uniform grid).

Features:
1. Exterior-only BFS flood fill (never punches holes in beard, eyes, lotus petals, mushroom spots).
2. Dark-outline-gated interior background pocket removal (clears tree branch / fern / reed gaps only).
3. JPEG white-halo defringing (strips outer 1px white bleed and unmixes semi-bright outline pixels).
4. Zero-seam square extraction for all 9 Row-2 terrain tiles (trimmed of 1px JPEG edge bleed -> 74x74).
5. Connected-component extraction for Rows 1, 3, 4 with exact seam split on the two touching lilypads
   and distance-based grouping for the tiny mini-lilypad cluster.
6. Outputs individual transparent PNGs to public/assets/sprites_v2/ + manifest.json + debug_sprites.html.
"""

from collections import deque
import json
import os
from PIL import Image
import numpy as np

SRC_PATH = "public/Gemini_Generated_Image_47.jpeg"
OUT_DIR = "public/assets/sprites_v2"
MANIFEST_PATH = os.path.join(OUT_DIR, "manifest.json")
DEBUG_HTML_PATH = "public/debug_sprites.html"


def build_clean_rgba(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """
    Removes white background ONLY from exterior + dark-outline-enclosed true background pockets,
    then defringes JPEG white halo along transparent boundaries.
    Returns (rgba uint8 HxWx4, fg_mask bool HxW).
    """
    h, w, _ = rgb.shape
    r = rgb[:, :, 0].astype(np.int16)
    g = rgb[:, :, 1].astype(np.int16)
    b = rgb[:, :, 2].astype(np.int16)
    cmin = np.minimum(np.minimum(r, g), b)
    cmax = np.maximum(np.maximum(r, g), b)
    sat = cmax - cmin
    lum = (r + g + b) / 3.0

    # Primary near-white background candidate (handles JPEG ringing near #FFFFFF)
    is_white = (cmin >= 220) & (sat <= 26)

    # 1. Exterior 4-connected BFS Flood Fill from all 4 image borders
    bg = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if is_white[0, x] and not bg[0, x]:
            bg[0, x] = True
            q.append((0, x))
        if is_white[h - 1, x] and not bg[h - 1, x]:
            bg[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_white[y, 0] and not bg[y, 0]:
            bg[y, 0] = True
            q.append((y, 0))
        if is_white[y, w - 1] and not bg[y, w - 1]:
            bg[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and not bg[cy - 1, cx] and is_white[cy - 1, cx]:
            bg[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and not bg[cy + 1, cx] and is_white[cy + 1, cx]:
            bg[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and not bg[cy, cx - 1] and is_white[cy, cx - 1]:
            bg[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and not bg[cy, cx + 1] and is_white[cy, cx + 1]:
            bg[cy, cx + 1] = True
            q.append((cy, cx + 1))

    # 2. Enclosed white pockets: clear ONLY pockets surrounded by dark outline (protects lotus petals,
    #    yellow flower centers, Barnaby's beard, eyes, and red mushroom white spots!)
    enc = is_white & (~bg)
    vis = np.zeros((h, w), dtype=bool)
    for y in range(h):
        for x in range(w):
            if enc[y, x] and not vis[y, x]:
                pq = deque([(y, x)])
                vis[y, x] = True
                pts = []
                while pq:
                    cy, cx = pq.popleft()
                    pts.append((cy, cx))
                    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and enc[ny, nx] and not vis[ny, nx]:
                            vis[ny, nx] = True
                            pq.append((ny, nx))

                # Inspect immediate non-white boundary around this pocket
                border_lums = []
                dark_count = 0
                for cy, cx in pts:
                    for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                        ny, nx = cy + dy, cx + dx
                        if 0 <= ny < h and 0 <= nx < w and not is_white[ny, nx]:
                            bl = float(lum[ny, nx])
                            border_lums.append(bl)
                            if bl < 115.0:
                                dark_count += 1
                if not border_lums:
                    continue
                mean_bl = sum(border_lums) / len(border_lums)
                dark_ratio = dark_count / len(border_lums)
                # True background pocket trapped between dark outlines (branches, reeds, ferns, stems)
                if mean_bl < 158.0 and dark_ratio >= 0.22:
                    for cy, cx in pts:
                        bg[cy, cx] = True

    # 3. Expand into 1-2px JPEG anti-aliased bright neutral/cream fringes directly touching bg
    for thresh_lum, thresh_sat in ((220.0, 48), (190.0, 28), (158.0, 32)):
        padded = np.pad(bg, 1, mode="constant", constant_values=True)
        touches_bg = (
            padded[:-2, 1:-1] | padded[2:, 1:-1] | padded[1:-1, :-2] | padded[1:-1, 2:]
        )
        # Also protect Row 2 tile band (handled separately with crisp square edge trimming)
        fringe = (~bg) & touches_bg & (lum >= thresh_lum) & (sat <= thresh_sat)
        fringe[280:368, :] = False
        bg |= fringe

    # 4. Defringe / de-halo the remaining outer 1px outline ring adjacent to transparency:
    #    Unmix any light-grey/washed JPEG outline pixel toward its darkest neighboring interior outline pixel
    out_rgb = rgb.copy()
    alpha = np.where(bg, 0, 255).astype(np.uint8)

    padded_bg = np.pad(bg, 1, mode="constant", constant_values=True)
    outer_ring = (~bg) & (
        padded_bg[:-2, 1:-1]
        | padded_bg[2:, 1:-1]
        | padded_bg[1:-1, :-2]
        | padded_bg[1:-1, 2:]
        | padded_bg[:-2, :-2]
        | padded_bg[:-2, 2:]
        | padded_bg[2:, :-2]
        | padded_bg[2:, 2:]
    )
    outer_ring[280:368, :] = False

    ys, xs = np.where(outer_ring)
    for y, x in zip(ys, xs):
        pl = float(lum[y, x])
        ps = float(sat[y, x])
        # Find darkest non-bg neighbor in 3x3 window
        y0, y1 = max(0, y - 1), min(h, y + 2)
        x0, x1 = max(0, x - 1), min(w, x + 2)
        nb_mask = ~bg[y0:y1, x0:x1]
        nb_lums = lum[y0:y1, x0:x1][nb_mask]
        min_nb_lum = float(nb_lums.min()) if nb_lums.size else pl

        # If this outer pixel is clearly bleached by JPEG white bleed next to a dark outline:
        if pl > 142.0 and ps < 42.0 and min_nb_lum < 110.0:
            alpha[y, x] = 0
            bg[y, x] = True
        elif pl > 95.0 and ps < 45.0 and min_nb_lum < 85.0:
            # Darken washed edge pixel to match crisp dark outline (eliminates grey/white halo on dark grass!)
            nb_rgbs = rgb[y0:y1, x0:x1][nb_mask]
            darkest_idx = int(np.argmin(nb_lums))
            dark_col = nb_rgbs[darkest_idx].astype(np.float32)
            cur_col = out_rgb[y, x].astype(np.float32)
            # Blend 72% toward the crisp dark outline color
            blended = np.clip(cur_col * 0.28 + dark_col * 0.72, 0, 255).astype(np.uint8)
            out_rgb[y, x] = blended

    # Remove any isolated 1-2px dust specks left floating in transparency
    fg = alpha > 0
    padded_fg = np.pad(fg, 1, mode="constant", constant_values=False)
    nb_fg_count = (
        padded_fg[:-2, 1:-1].astype(np.int8)
        + padded_fg[2:, 1:-1].astype(np.int8)
        + padded_fg[1:-1, :-2].astype(np.int8)
        + padded_fg[1:-1, 2:].astype(np.int8)
    )
    isolated = fg & (nb_fg_count == 0)
    alpha[isolated] = 0
    fg[isolated] = False

    # Zero out RGB in transparent pixels for clean PNG compression & zero bilinear bleed
    out_rgb[~fg] = 0
    rgba = np.dstack([out_rgb, alpha])
    return rgba, fg


def extract_row2_tiles(rgb: np.ndarray) -> list[dict]:
    """
    Programmatically finds all 9 square tiles in Row 2, trims 1px JPEG white bleed on all 4 edges,
    and normalizes them into crisp, seamless 74x74 tiles with zero white seams.
    """
    h, w, _ = rgb.shape
    band_y0, band_y1 = 282, 367
    sub = rgb[band_y0:band_y1, :, :]
    col_dark = (sub.mean(axis=2) < 220).sum(axis=0)

    raw_cols = []
    in_t = False
    ts = 0
    for x in range(w):
        if col_dark[x] > 20 and not in_t:
            in_t = True
            ts = x
        elif col_dark[x] <= 20 and in_t:
            in_t = False
            raw_cols.append((ts, x - 1))
    if in_t:
        raw_cols.append((ts, w - 1))

    tile_specs = [
        ("tile_grass_plain", "Трава (чистая)"),
        ("tile_grass_clover", "Трава с клевером"),
        ("tile_grass_flowers", "Трава с цветами"),
        ("tile_path_left", "Дорожка (левый край)"),
        ("tile_path_right", "Дорожка (правый край)"),
        ("tile_stone_1", "Каменная плитка 1"),
        ("tile_stone_2", "Каменная плитка 2"),
        ("tile_corner_left", "Угол трава-земля (левый)"),
        ("tile_corner_right", "Угол трава-земля (правый)"),
    ]

    TARGET_SIZE = 74
    results = []
    for idx, (x0, x1) in enumerate(raw_cols):
        if idx >= len(tile_specs):
            break
        tid, label = tile_specs[idx]

        # Find exact vertical span for this tile
        col_slice = rgb[band_y0:band_y1, x0 + 2 : x1 - 1, :]
        row_dark = (col_slice.mean(axis=2) < 220).sum(axis=1)
        ys = np.where(row_dark > 20)[0]
        y0 = band_y0 + int(ys[0])
        y1 = band_y0 + int(ys[-1])

        # Trim 1px JPEG anti-aliased edge bleed on all 4 sides
        ix0 = x0 + 1
        ix1 = x1 - 1
        iy0 = y0 + 1
        iy1 = y1 - 1

        # Normalize exact square dimensions (74x74):
        # For Tile 9 (wider by 16px on the sandy left side), keep the exact right grass border
        # so Tile 8 (left grass border 24px) & Tile 9 (right grass border 25px) are symmetric!
        cur_w = ix1 - ix0 + 1
        cur_h = iy1 - iy0 + 1

        if idx == 8 and cur_w > TARGET_SIZE:
            ix0 = ix1 - TARGET_SIZE + 1
        elif cur_w > TARGET_SIZE:
            trim_l = (cur_w - TARGET_SIZE) // 2
            ix0 += trim_l
            ix1 = ix0 + TARGET_SIZE - 1
        elif cur_w < TARGET_SIZE:
            # Tile 5 is 73px interior -> pad 1px by repeating interior column (no white!)
            pass

        if cur_h > TARGET_SIZE:
            trim_t = (cur_h - TARGET_SIZE) // 2
            iy0 += trim_t
            iy1 = iy0 + TARGET_SIZE - 1

        crop_rgb = rgb[iy0 : iy1 + 1, ix0 : ix1 + 1, :]
        # If width is 73 (Tile 5), seamlessly repeat leftmost interior sand column by 1px to hit exact 74x74
        if crop_rgb.shape[1] < TARGET_SIZE:
            pad_w = TARGET_SIZE - crop_rgb.shape[1]
            crop_rgb = np.concatenate([crop_rgb[:, :pad_w, :], crop_rgb], axis=1)
        if crop_rgb.shape[0] < TARGET_SIZE:
            pad_h = TARGET_SIZE - crop_rgb.shape[0]
            crop_rgb = np.concatenate([crop_rgb, crop_rgb[-pad_h:, :, :]], axis=0)

        tile_rgba = np.dstack(
            [crop_rgb, np.full((TARGET_SIZE, TARGET_SIZE), 255, dtype=np.uint8)]
        )
        results.append(
            {
                "id": tid,
                "name": label,
                "category": "tiles",
                "row": 2,
                "anchorX": 0.5,
                "anchorY": 0.5,
                "sourceBox": [int(ix0), int(iy0), int(ix1), int(iy1)],
                "rgba": tile_rgba,
            }
        )
    return results


def find_components(mask: np.ndarray, y_min: int, y_max: int, x_min: int = 0, x_max: int | None = None):
    """8-connected components within a rectangular region of the boolean foreground mask."""
    h, w = mask.shape
    if x_max is None:
        x_max = w
    sub = mask[y_min:y_max, x_min:x_max]
    sh, sw = sub.shape
    vis = np.zeros((sh, sw), dtype=bool)
    comps = []
    for y in range(sh):
        for x in range(sw):
            if sub[y, x] and not vis[y, x]:
                q = deque([(y, x)])
                vis[y, x] = True
                pts = []
                minx = maxx = x
                miny = maxy = y
                while q:
                    cy, cx = q.popleft()
                    pts.append((cy + y_min, cx + x_min))
                    if cx < minx:
                        minx = cx
                    if cx > maxx:
                        maxx = cx
                    if cy < miny:
                        miny = cy
                    if cy > maxy:
                        maxy = cy
                    for dy in (-1, 0, 1):
                        for dx in (-1, 0, 1):
                            if dy == 0 and dx == 0:
                                continue
                            ny, nx = cy + dy, cx + dx
                            if 0 <= ny < sh and 0 <= nx < sw and sub[ny, nx] and not vis[ny, nx]:
                                vis[ny, nx] = True
                                q.append((ny, nx))
                if len(pts) >= 25:
                    comps.append(
                        {
                            "x0": x_min + minx,
                            "y0": y_min + miny,
                            "x1": x_min + maxx,
                            "y1": y_min + maxy,
                            "count": len(pts),
                            "pts": pts,
                        }
                    )
    return comps


def crop_component_rgba(rgba: np.ndarray, pts: list[tuple[int, int]], pad: int = 1) -> tuple[np.ndarray, list[int]]:
    """Extracts ONLY the exact pixels belonging to `pts` into a tight RGBA image (zero neighbor bleed!)."""
    ys = [p[0] for p in pts]
    xs = [p[1] for p in pts]
    y0, y1 = min(ys), max(ys)
    x0, x1 = min(xs), max(xs)
    ch = (y1 - y0 + 1) + pad * 2
    cw = (x1 - x0 + 1) + pad * 2
    out = np.zeros((ch, cw, 4), dtype=np.uint8)
    for py, px in pts:
        out[py - y0 + pad, px - x0 + pad] = rgba[py, px]
    return out, [int(x0), int(y0), int(x1), int(y1)]


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    img = Image.open(SRC_PATH).convert("RGB")
    rgb = np.array(img)
    h, w, _ = rgb.shape
    print(f"Loaded {SRC_PATH} ({w}x{h})")

    rgba, fg = build_clean_rgba(rgb)

    sprites = []

    # -------------------------------------------------------------------------
    # ROW 1: Cabin (y = 0..280)
    # -------------------------------------------------------------------------
    r1_comps = find_components(fg, 0, 280)
    # Merge all parts of cabin (in case of detached chimney smoke/speck)
    if r1_comps:
        all_pts = [p for c in r1_comps for p in c["pts"]]
        crop, box = crop_component_rgba(rgba, all_pts, pad=1)
        sprites.append(
            {
                "id": "cabin_v2",
                "name": "Хижина рыбака",
                "category": "buildings",
                "row": 1,
                "anchorX": 0.5,
                "anchorY": 1.0,
                "sourceBox": box,
                "rgba": crop,
            }
        )

    # -------------------------------------------------------------------------
    # ROW 2: 9 Seamless Square Terrain Tiles (y = 282..367)
    # -------------------------------------------------------------------------
    sprites.extend(extract_row2_tiles(rgb))

    # -------------------------------------------------------------------------
    # ROW 3: 10 Nature Props (4 trees, mossy log, stump, 3 bushes, fern boulder)
    # -------------------------------------------------------------------------
    r3_comps = sorted(find_components(fg, 368, 596), key=lambda c: c["x0"])
    # Merge any tiny disconnected leaf fragments within 8px of their parent object
    r3_merged = []
    for c in r3_comps:
        merged = False
        for m in r3_merged:
            if not (c["x0"] > m["x1"] + 6 or c["x1"] < m["x0"] - 6):
                m["pts"].extend(c["pts"])
                m["x0"] = min(m["x0"], c["x0"])
                m["y0"] = min(m["y0"], c["y0"])
                m["x1"] = max(m["x1"], c["x1"])
                m["y1"] = max(m["y1"], c["y1"])
                m["count"] += c["count"]
                merged = True
                break
        if not merged:
            r3_merged.append(c)
    r3_merged.sort(key=lambda c: c["x0"])

    r3_specs = [
        ("tree_pine_tall", "Высокая ель", "trees", 0.5, 1.0),
        ("tree_pine_med", "Средняя ель", "trees", 0.5, 1.0),
        ("tree_oak", "Золотисто-зелёный дуб", "trees", 0.5, 1.0),
        ("tree_autumn", "Осеннее дерево", "trees", 0.5, 1.0),
        ("prop_mossy_log", "Замшелое бревно с грибами", "nature", 0.5, 0.92),
        ("prop_stump", "Пень", "nature", 0.5, 0.95),
        ("bush_berries", "Куст с красными ягодами", "nature", 0.5, 0.95),
        ("bush_flowers", "Куст с жёлтыми цветами", "nature", 0.5, 0.95),
        ("bush_green", "Зелёный куст", "nature", 0.5, 0.95),
        ("prop_boulder_fern", "Замшелый валун с папоротником", "nature", 0.5, 0.95),
    ]
    for idx, comp in enumerate(r3_merged):
        if idx >= len(r3_specs):
            break
        sid, name, cat, ax, ay = r3_specs[idx]
        crop, box = crop_component_rgba(rgba, comp["pts"], pad=1)
        sprites.append(
            {
                "id": sid,
                "name": name,
                "category": cat,
                "row": 3,
                "anchorX": ax,
                "anchorY": ay,
                "sourceBox": box,
                "rgba": crop,
            }
        )

    # -------------------------------------------------------------------------
    # ROW 4 LEFT (x < 1035): Characters, Props & Cattail Reeds (8 sprites)
    # -------------------------------------------------------------------------
    r4_left_raw = sorted(find_components(fg, 597, 760, 0, 1035), key=lambda c: c["x0"])
    r4_left = []
    for c in r4_left_raw:
        merged = False
        for m in r4_left:
            if not (c["x0"] > m["x1"] + 6 or c["x1"] < m["x0"] - 6):
                m["pts"].extend(c["pts"])
                m["x0"] = min(m["x0"], c["x0"])
                m["y0"] = min(m["y0"], c["y0"])
                m["x1"] = max(m["x1"], c["x1"])
                m["y1"] = max(m["y1"], c["y1"])
                m["count"] += c["count"]
                merged = True
                break
        if not merged:
            r4_left.append(c)
    r4_left.sort(key=lambda c: c["x0"])

    r4_left_specs = [
        ("npc_barnaby", "NPC-рыбак Барнаби", "characters", 0.5, 1.0),
        ("player_angler", "Игрок-рыбак", "characters", 0.5, 1.0),
        ("prop_chest", "Сундук", "props", 0.5, 1.0),
        ("prop_barrels", "Пара бочек", "props", 0.5, 1.0),
        ("prop_crates", "Стопка из 3 ящиков", "props", 0.5, 1.0),
        ("prop_signpost", "Деревянный указатель", "props", 0.5, 1.0),
        ("prop_cattails_1", "Камыши (вариант 1)", "water_flora", 0.5, 1.0),
        ("prop_cattails_2", "Камыши (вариант 2)", "water_flora", 0.5, 1.0),
    ]
    for idx, comp in enumerate(r4_left):
        if idx >= len(r4_left_specs):
            break
        sid, name, cat, ax, ay = r4_left_specs[idx]
        crop, box = crop_component_rgba(rgba, comp["pts"], pad=1)
        sprites.append(
            {
                "id": sid,
                "name": name,
                "category": cat,
                "row": 4,
                "anchorX": ax,
                "anchorY": ay,
                "sourceBox": box,
                "rgba": crop,
            }
        )

    # -------------------------------------------------------------------------
    # ROW 4 RIGHT (x >= 1035): Water Lilies, Lotuses, Mushrooms & Wildflowers
    # -------------------------------------------------------------------------
    # Cleanly sever the 2px diagonal contact at (x=1198..1202, y=698..700) between
    # lilypad_large (bottom-left) and lilypad_pink_lotus (top-right) before CC labeling!
    fg_right = fg.copy()
    # In the contact bridge y=698..700, x=1197..1203: the green pad is on the left/below
    # and the pink lotus pad is on the right/above. Split cleanly along the diagonal line:
    # (y - 698) <= (x - 1197) * 0.4 -> belongs to lotus, else large pad.
    # Temporarily clear a 1px cut line ONLY on the 3 bridge pixels so CC cleanly separates them,
    # then assign those 3 bridge pixels back to their respective pad!
    bridge_cut = [(699, 1198), (699, 1199), (699, 1200), (700, 1198), (700, 1199), (700, 1200), (700, 1201)]
    saved_bridge = [(py, px) for (py, px) in bridge_cut if fg_right[py, px]]
    for py, px in saved_bridge:
        fg_right[py, px] = False

    r4_right_comps = find_components(fg_right, 597, 760, 1035, w)

    # Restore those exact few bridge outline pixels ONLY to lilypad_large (x0~1134) & lilypad_pink_lotus (x0~1195)
    for c in r4_right_comps:
        if 1125 <= c["x0"] < 1160 and c["y1"] > 725:  # lilypad_large
            for py, px in saved_bridge:
                if py >= 700 and px <= 1200:
                    c["pts"].append((py, px))
        elif c["x0"] >= 1190 and c["x1"] > 1220 and c["y0"] > 660:  # lilypad_pink_lotus
            for py, px in saved_bridge:
                if py <= 699 and px >= 1199:
                    c["pts"].append((py, px))

    # Classify each right-hand component cleanly by spatial position & group tiny micro-leaves!
    mini_leaves_pts = []
    mushrooms_pair_pts = []
    classified_right = []

    for c in r4_right_comps:
        cx = (c["x0"] + c["x1"]) * 0.5
        cy = (c["y0"] + c["y1"]) * 0.5
        if cx < 1120 and cy < 685:
            classified_right.append(("lilypad_medium", "Кувшинка (средняя)", "water_flora", 0.5, 0.5, c["pts"]))
        elif cx < 1120 and cy >= 685:
            classified_right.append(("lilypad_white_flower", "Кувшинка с белым цветком", "water_flora", 0.5, 0.5, c["pts"]))
        elif 1120 <= cx < 1190 and cy < 652:
            classified_right.append(("lilypad_small_1", "Малая кувшинка 1", "water_flora", 0.5, 0.5, c["pts"]))
        elif 1190 <= cx < 1250 and cy < 655:
            classified_right.append(("lilypad_small_2", "Малая кувшинка 2", "water_flora", 0.5, 0.5, c["pts"]))
        elif 1120 <= cx < 1190 and 652 <= cy < 692:
            classified_right.append(("lilypad_small_3", "Малая кувшинка 3", "water_flora", 0.5, 0.5, c["pts"]))
        elif 1120 <= cx < 1215 and cy >= 692:
            classified_right.append(("lilypad_large", "Большая кувшинка", "water_flora", 0.5, 0.5, c["pts"]))
        elif 1190 <= cx < 1255 and cy >= 660:
            classified_right.append(("lilypad_pink_lotus", "Кувшинка с розовым лотосом", "water_flora", 0.5, 0.5, c["pts"]))
        elif cx >= 1250 and cy < 665:
            # Group the 3 small duckweed/mini-lilypad leaves in top-right into one neat decal cluster
            mini_leaves_pts.extend(c["pts"])
        elif 1255 <= cx < 1295 and cy >= 665:
            # Keep both individual red mushrooms AND also group them if desired — let's keep each mushroom + wildflowers!
            if cy < 705:
                classified_right.append(("decal_mushroom_small", "Мухомор (малый)", "decals", 0.5, 1.0, c["pts"]))
            else:
                classified_right.append(("decal_mushroom_large", "Мухомор (крупный)", "decals", 0.5, 1.0, c["pts"]))
            mushrooms_pair_pts.extend(c["pts"])
        elif cx >= 1292 and cy >= 670:
            classified_right.append(("decal_wildflowers", "Полевые цветы (кустик)", "decals", 0.5, 1.0, c["pts"]))

    if mini_leaves_pts:
        classified_right.append(("decal_lilypad_mini_trio", "Мелкие листья кувшинок (группа)", "water_flora", 0.5, 0.5, mini_leaves_pts))

    # Stable deterministic order
    order_keys = [
        "lilypad_medium",
        "lilypad_white_flower",
        "lilypad_large",
        "lilypad_pink_lotus",
        "lilypad_small_1",
        "lilypad_small_2",
        "lilypad_small_3",
        "decal_lilypad_mini_trio",
        "decal_mushroom_small",
        "decal_mushroom_large",
        "decal_wildflowers",
    ]
    classified_right.sort(key=lambda item: order_keys.index(item[0]) if item[0] in order_keys else 999)

    for sid, name, cat, ax, ay, pts in classified_right:
        crop, box = crop_component_rgba(rgba, pts, pad=1)
        sprites.append(
            {
                "id": sid,
                "name": name,
                "category": cat,
                "row": 4,
                "anchorX": ax,
                "anchorY": ay,
                "sourceBox": box,
                "rgba": crop,
            }
        )

    # Save PNGs + build manifest JSON
    manifest_entries = []
    for sp in sprites:
        filename = f"{sp['id']}.png"
        out_path = os.path.join(OUT_DIR, filename)
        pil_img = Image.fromarray(sp["rgba"])
        pil_img.save(out_path, format="PNG", optimize=True)
        sh, sw = sp["rgba"].shape[:2]
        manifest_entries.append(
            {
                "id": sp["id"],
                "name": sp["name"],
                "category": sp["category"],
                "row": sp["row"],
                "file": f"assets/sprites_v2/{filename}",
                "width": int(sw),
                "height": int(sh),
                "anchorX": sp["anchorX"],
                "anchorY": sp["anchorY"],
                "sourceBox": sp["sourceBox"],
            }
        )

    manifest = {
        "source": SRC_PATH,
        "sourceSize": {"width": int(w), "height": int(h)},
        "count": len(manifest_entries),
        "sprites": manifest_entries,
    }
    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)

    print(f"\nExported {len(manifest_entries)} sprites to {OUT_DIR}/")
    for e in manifest_entries:
        print(f"  [Row {e['row']}] {e['id']:26s} {e['width']:3d}x{e['height']:3d}  ({e['name']})")

    write_debug_html(manifest)


def write_debug_html(manifest: dict):
    """Generates public/debug_sprites.html on dark-green #2d4a2b canvas for 5-second QA."""
    manifest_json = json.dumps(manifest, ensure_ascii=False)
    html = f"""<!DOCTYPE html>
<html lang="ru">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Debug Sprites v2 — Проверка нарезки</title>
  <style>
    * {{ box-sizing: border-box; }}
    body {{
      margin: 0;
      padding: 20px 24px 48px;
      background: #2d4a2b;
      color: #f3ead3;
      font-family: 'Segoe UI', system-ui, -apple-system, sans-serif;
    }}
    header {{
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding: 14px 18px;
      background: rgba(16, 26, 18, 0.78);
      border: 2px solid #5c4028;
      border-radius: 10px;
      margin-bottom: 20px;
    }}
    h1 {{
      margin: 0;
      font-size: 20px;
      color: #ffe39e;
    }}
    .meta {{
      font-size: 13px;
      color: #c7d9be;
      margin-top: 4px;
    }}
    .controls {{
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      align-items: center;
    }}
    button {{
      cursor: pointer;
      border: 2px solid #6b4b30;
      background: #3a2719;
      color: #f6e7c5;
      padding: 6px 11px;
      border-radius: 6px;
      font-size: 13px;
      font-weight: 600;
    }}
    button.active {{
      background: #c28538;
      border-color: #ffe299;
      color: #1f1308;
    }}
    .section-title {{
      font-size: 15px;
      font-weight: 700;
      color: #ffe39e;
      margin: 22px 0 10px;
      padding-bottom: 5px;
      border-bottom: 1px solid rgba(255, 227, 158, 0.25);
    }}
    .grid {{
      display: flex;
      flex-wrap: wrap;
      gap: 14px;
      align-items: flex-end;
    }}
    .card {{
      background: rgba(12, 22, 16, 0.42);
      border: 1px solid rgba(255, 240, 200, 0.22);
      border-radius: 8px;
      padding: 10px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      min-width: 120px;
    }}
    .stage {{
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 10px;
      border: 1px dashed rgba(255, 232, 156, 0.45);
      border-radius: 4px;
      background: var(--stage-bg, #2d4a2b);
    }}
    .stage.checker {{
      background-image:
        linear-gradient(45deg, #223820 25%, transparent 25%),
        linear-gradient(-45deg, #223820 25%, transparent 25%),
        linear-gradient(45deg, transparent 75%, #223820 75%),
        linear-gradient(-45deg, transparent 75%, #223820 75%);
      background-size: 16px 16px;
      background-position: 0 0, 0 8px, 8px -8px, -8px 0;
      background-color: #2f4d2d;
    }}
    .stage img {{
      display: block;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
      outline: 1px solid rgba(255, 102, 102, 0.42);
    }}
    .anchor-dot {{
      position: absolute;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #ff4d6d;
      border: 1px solid #ffffff;
      transform: translate(-50%, -50%);
      pointer-events: none;
    }}
    .label {{
      text-align: center;
      line-height: 1.3;
    }}
    .id {{
      font-family: ui-monospace, Consolas, monospace;
      font-size: 12px;
      color: #ffd97d;
      font-weight: 700;
    }}
    .name {{
      font-size: 12px;
      color: #e6efe0;
    }}
    .dims {{
      font-family: ui-monospace, Consolas, monospace;
      font-size: 11px;
      color: #a3c29d;
    }}
    .seam-test {{
      display: flex;
      flex-wrap: wrap;
      gap: 20px;
      margin-top: 10px;
    }}
    .seam-box {{
      background: rgba(12, 22, 16, 0.55);
      border: 1px solid rgba(255, 240, 200, 0.25);
      border-radius: 8px;
      padding: 12px;
    }}
    .seam-box h3 {{
      margin: 0 0 8px;
      font-size: 13px;
      color: #ffe39e;
    }}
    .tile-strip {{
      display: grid;
      grid-template-columns: repeat(3, 74px);
      gap: 0;
      line-height: 0;
      border: 1px solid rgba(255, 255, 255, 0.25);
    }}
    .tile-strip.pair {{
      grid-template-columns: repeat(2, 74px);
    }}
    .tile-strip img {{
      width: 74px;
      height: 74px;
      display: block;
      image-rendering: pixelated;
    }}
  </style>
</head>
<body>
  <header>
    <div>
      <h1>Проверка нарезки спрайт-листа v2 (Этап 1)</h1>
      <div class="meta">Источник: <code>{SRC_PATH}</code> · Нарезано спрайтов: <strong id="count"></strong> · Фон по умолчанию: <code>#2d4a2b</code></div>
    </div>
    <div class="controls">
      <span>Фон:</span>
      <button class="bg-btn active" data-bg="#2d4a2b">Трава #2d4a2b</button>
      <button class="bg-btn" data-bg="#162630">Тень #162630</button>
      <button class="bg-btn" data-bg="#227d96">Вода #227d96</button>
      <button class="bg-btn" data-bg="#d4be92">Песок #d4be92</button>
      <button class="bg-btn" data-bg="checker">Шахматка</button>
      <span style="margin-left:8px;">Масштаб:</span>
      <button class="zoom-btn active" data-zoom="1">1×</button>
      <button class="zoom-btn" data-zoom="2">2×</button>
      <button class="zoom-btn" data-zoom="3">3×</button>
      <button id="toggle-outline" class="active">Рамки PNG</button>
    </div>
  </header>

  <div id="root"></div>

  <div class="section-title">Тест стыковки тайлов ряда 2 (gap: 0px — проверка отсутствия белых швов 1px)</div>
  <div class="seam-test" id="seam-test"></div>

  <script>
    const MANIFEST = {manifest_json};
    document.getElementById('count').textContent = MANIFEST.count;

    const ROW_TITLES = {{
      1: 'Ряд 1 — Хижина рыбака',
      2: 'Ряд 2 — 9 квадратных тайлов земли (74×74, без белых швов)',
      3: 'Ряд 3 — Природа (4 дерева, бревно, пень, 3 куста, валун с папоротником)',
      4: 'Ряд 4 — Персонажи, пропсы, камыши, кувшинки и мелкие декали',
    }};

    const root = document.getElementById('root');
    const byRow = {{ 1: [], 2: [], 3: [], 4: [] }};
    for (const sp of MANIFEST.sprites) (byRow[sp.row] || []).push(sp);

    let zoom = 1;
    let showOutlines = true;

    for (const rowNum of [1, 2, 3, 4]) {{
      const title = document.createElement('div');
      title.className = 'section-title';
      title.textContent = `${{ROW_TITLES[rowNum]}} (${{byRow[rowNum].length}} шт.)`;
      root.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'grid';
      for (const sp of byRow[rowNum]) {{
        const card = document.createElement('div');
        card.className = 'card';

        const stage = document.createElement('div');
        stage.className = 'stage';

        const img = document.createElement('img');
        img.src = '/' + sp.file;
        img.width = sp.width;
        img.height = sp.height;
        img.dataset.w = sp.width;
        img.dataset.h = sp.height;
        img.alt = sp.id;
        stage.appendChild(img);

        const dot = document.createElement('div');
        dot.className = 'anchor-dot';
        dot.title = `Anchor (${{sp.anchorX}}, ${{sp.anchorY}})`;
        stage.appendChild(dot);

        const label = document.createElement('div');
        label.className = 'label';
        label.innerHTML = `<div class="id">${{sp.id}}</div><div class="name">${{sp.name}}</div><div class="dims">${{sp.width}}×${{sp.height}} px</div>`;

        card.appendChild(stage);
        card.appendChild(label);
        grid.appendChild(card);
      }}
      root.appendChild(grid);
    }}

    // Seamless tile-joining test blocks
    const seamRoot = document.getElementById('seam-test');
    const makeSeamBlock = (title, ids, pair = false) => {{
      const box = document.createElement('div');
      box.className = 'seam-box';
      box.innerHTML = `<h3>${{title}}</h3>`;
      const strip = document.createElement('div');
      strip.className = pair ? 'tile-strip pair' : 'tile-strip';
      for (const id of ids) {{
        const img = document.createElement('img');
        img.src = `/assets/sprites_v2/${{id}}.png`;
        strip.appendChild(img);
      }}
      box.appendChild(strip);
      seamRoot.appendChild(box);
    }};
    makeSeamBlock('Трава 3×3', [
      'tile_grass_plain', 'tile_grass_clover', 'tile_grass_plain',
      'tile_grass_flowers', 'tile_grass_plain', 'tile_grass_clover',
      'tile_grass_plain', 'tile_grass_flowers', 'tile_grass_plain',
    ]);
    makeSeamBlock('Каменная кладка 2×2', [
      'tile_stone_1', 'tile_stone_2',
      'tile_stone_2', 'tile_stone_1',
    ], true);
    makeSeamBlock('Дорожка (лево + право)', ['tile_path_left', 'tile_path_right'], true);
    makeSeamBlock('Угол трава-земля (лево + право)', ['tile_corner_left', 'tile_corner_right'], true);

    function applyZoom() {{
      document.querySelectorAll('.stage img').forEach((img) => {{
        const w = Number(img.dataset.w) * zoom;
        const h = Number(img.dataset.h) * zoom;
        img.style.width = w + 'px';
        img.style.height = h + 'px';
        img.style.outline = showOutlines ? '1px solid rgba(255, 102, 102, 0.45)' : 'none';
        const dot = img.parentElement.querySelector('.anchor-dot');
        if (dot) {{
          const sp = MANIFEST.sprites.find((s) => s.id === img.alt);
          dot.style.left = (10 + w * sp.anchorX) + 'px';
          dot.style.top = (10 + h * sp.anchorY) + 'px';
          dot.style.display = showOutlines ? 'block' : 'none';
        }}
      }});
    }}
    applyZoom();

    document.querySelectorAll('.bg-btn').forEach((btn) => {{
      btn.addEventListener('click', () => {{
        document.querySelectorAll('.bg-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        const val = btn.dataset.bg;
        document.querySelectorAll('.stage').forEach((st) => {{
          if (val === 'checker') {{
            st.classList.add('checker');
            st.style.removeProperty('--stage-bg');
          }} else {{
            st.classList.remove('checker');
            st.style.setProperty('--stage-bg', val);
          }}
        }});
        if (val !== 'checker') document.body.style.background = val;
      }});
    }});

    document.querySelectorAll('.zoom-btn').forEach((btn) => {{
      btn.addEventListener('click', () => {{
        document.querySelectorAll('.zoom-btn').forEach((b) => b.classList.remove('active'));
        btn.classList.add('active');
        zoom = Number(btn.dataset.zoom);
        applyZoom();
      }});
    }});

    document.getElementById('toggle-outline').addEventListener('click', (e) => {{
      showOutlines = !showOutlines;
      e.currentTarget.classList.toggle('active', showOutlines);
      applyZoom();
    }});
  </script>
</body>
</html>
"""
    with open(DEBUG_HTML_PATH, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"Generated {DEBUG_HTML_PATH}")


if __name__ == "__main__":
    main()
