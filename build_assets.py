"""
Extract pixel-accurate stem/foliage layer and individual flower RGBA layers
from the source flower photograph, and bundle them into flower_data.js
so index.html works 100% offline with zero CORS issues (even via file://).
"""
import base64
import json
import os
import cv2
import numpy as np

SRC_PATH = r"C:/Users/Asus/.gemini/antigravity/brain/22f4c645-c34b-4108-a7b5-4240d8c1379f/.user_uploaded/media_1797873127119_b1aaa47a.jpg"
OUT_DIR = r"d:/Project/2026/Flower"
SCRATCH_DIR = r"C:/Users/Asus/.gemini/antigravity/brain/22f4c645-c34b-4108-a7b5-4240d8c1379f/scratch"

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(SCRATCH_DIR, exist_ok=True)

# Flower metadata (normalized coordinates [0..1] on 736x1313 source image)
# Layer order: back -> front
FLOWERS = [
    {
        "id": "f0",
        "name": "Crown",
        "cx": 0.382, "cy": 0.148,
        "rx": 0.125, "ry": 0.056,
        "crop": [0.22, 0.08, 0.54, 0.215],
        # Screen-space petal split angles in degrees (0=right, 90=down, 180=left, 270=up)
        "splits": [210, 272, 332, 35, 130],
        # Direction the flower faces when open (used for bud fold axis)
        "faceAngle": 270,
        "tilt": 0.65,        # 0 = flat facing viewer, 1 = side profile
        "stemAnchor": [0.395, 0.200],
        "bloomStart": 2.9,
        "bloomDur": 2.4,
        "glowColor": [0.86, 0.94, 1.00],
        "warmCore": 0.18,
    },
    {
        "id": "f1",
        "name": "Upper Left",
        "cx": 0.335, "cy": 0.222,
        "rx": 0.135, "ry": 0.082,
        "crop": [0.18, 0.14, 0.49, 0.31],
        "splits": [195, 255, 322, 30, 120],
        "faceAngle": 205,
        "tilt": 0.55,
        "stemAnchor": [0.405, 0.240],
        "bloomStart": 2.5,
        "bloomDur": 2.6,
        "glowColor": [0.84, 0.93, 1.00],
        "warmCore": 0.20,
    },
    {
        "id": "f2",
        "name": "Upper Right Hero",
        "cx": 0.614, "cy": 0.342,
        "rx": 0.168, "ry": 0.098,
        "crop": [0.44, 0.24, 0.79, 0.445],
        "splits": [188, 255, 296, 12, 118],
        "faceAngle": 20,
        "tilt": 0.18,
        "stemAnchor": [0.555, 0.388],
        "bloomStart": 1.9,
        "bloomDur": 2.9,
        "glowColor": [0.90, 0.96, 1.00],
        "warmCore": 0.42,
    },
    {
        "id": "f3",
        "name": "Middle Left",
        "cx": 0.268, "cy": 0.486,
        "rx": 0.142, "ry": 0.080,
        "crop": [0.11, 0.40, 0.415, 0.568],
        "splits": [182, 248, 320, 42, 118],
        "faceAngle": 195,
        "tilt": 0.52,
        "stemAnchor": [0.322, 0.514],
        "bloomStart": 1.15,
        "bloomDur": 2.6,
        "glowColor": [0.84, 0.94, 1.00],
        "warmCore": 0.22,
    },
    {
        "id": "f4",
        "name": "Center Hero",
        "cx": 0.556, "cy": 0.552,
        "rx": 0.180, "ry": 0.108,
        "crop": [0.375, 0.44, 0.745, 0.662],
        "splits": [156, 250, 332, 38, 102],
        "faceAngle": 0,
        "tilt": 0.08,
        "stemAnchor": [0.470, 0.610],
        "bloomStart": 1.35,
        "bloomDur": 3.2,
        "glowColor": [1.00, 0.87, 0.86],
        "warmCore": 0.85,
    },
    {
        "id": "f5",
        "name": "Lower",
        "cx": 0.576, "cy": 0.742,
        "rx": 0.150, "ry": 0.084,
        "crop": [0.41, 0.658, 0.725, 0.828],
        "splits": [162, 238, 298, 355, 86],
        "faceAngle": 282,
        "tilt": 0.44,
        "stemAnchor": [0.565, 0.808],
        "bloomStart": 0.45,
        "bloomDur": 2.6,
        "glowColor": [0.87, 0.95, 1.00],
        "warmCore": 0.28,
    },
]

img_bgr = cv2.imread(SRC_PATH)
H, W = img_bgr.shape[:2]
rgb = cv2.cvtColor(img_bgr, cv2.COLOR_BGR2RGB).astype(np.float32)
R, G, B = rgb[:, :, 0], rgb[:, :, 1], rgb[:, :, 2]

# Pixel luminance & color metrics
lum = 0.299 * R + 0.587 * G + 0.114 * B
max_c = np.maximum(np.maximum(R, G), B)
min_c = np.minimum(np.minimum(R, G), B)
sat = np.where(max_c > 1, (max_c - min_c) / np.maximum(max_c, 1.0), 0)

# Foreground probability (pure black bg -> crisp soft alpha with ZERO dark halo fringe!)
# Raise threshold slightly so anti-aliased near-black pixels don't darken any glow behind petals
fg_alpha = np.clip((max_c - 12.0) / 30.0, 0.0, 1.0)
fg_alpha = fg_alpha * fg_alpha * (3.0 - 2.0 * fg_alpha)

# Distinguish cool/bright petals & warm peach/gold centers from olive-green stems & leaves
# Notice on foliage: G > B + 6, and luminance is lower than bright petals.
# Golden stamens inside flower centers are bright (lum > 145) AND sit inside the core ellipse.
yy, xx = np.mgrid[0:H, 0:W]
xn = xx / float(W)
yn = yy / float(H)

# Build raw foliage mask (stem + leaves + calyx)
# Green-dominant pixels (excluding super-bright inner stamen halos)
foliage_score = np.clip(((G - B) - 4.0) / 18.0, 0.0, 1.0)
# Also catch dark warm-brown stem shadows
warm_stem = np.clip(((R - B) - 10.0) / 22.0, 0.0, 1.0) * np.clip((145.0 - lum) / 55.0, 0.0, 1.0)
raw_foliage = np.clip(np.maximum(foliage_score * np.clip((175.0 - lum) / 60.0, 0.0, 1.0), warm_stem), 0.0, 1.0)

# Keep golden stamens & flower cores strictly belonging to flowers (NOT foliage)
core_protect = np.zeros((H, W), dtype=np.float32)
for f in FLOWERS:
    dx = (xn - f["cx"]) / (f["rx"] * 0.48)
    dy = (yn - f["cy"]) / (f["ry"] * 0.48)
    d = np.sqrt(dx * dx + dy * dy)
    core_protect = np.maximum(core_protect, np.clip(1.0 - (d - 0.55) / 0.45, 0.0, 1.0))

# Also ensure pure outer petal halo isn't mistaken for foliage (far from stems)
# A petal pixel is cool/white (B >= G - 6) OR bright (lum > 165) OR inside core_protect
flower_prob_global = np.clip(
    np.maximum(
        np.clip((B - G + 10.0) / 20.0, 0.0, 1.0),
        np.clip((lum - 145.0) / 40.0, 0.0, 1.0),
    ),
    0.0,
    1.0,
)
# Protect the frost bud at (0.358, 0.578) as part of the stem/base layer (it breathes gently on stem)
bud_d = np.sqrt(((xn - 0.358) / 0.072) ** 2 + ((yn - 0.578) / 0.045) ** 2)
bud_keep_stem = np.clip(1.0 - (bud_d - 0.65) / 0.35, 0.0, 1.0)

# Protect the small lower-left leaf & buds right next to f5_lower
foliage_mask = raw_foliage * (1.0 - core_protect * 0.95)
# Smooth anti-aliasing slightly
foliage_mask = cv2.GaussianBlur(foliage_mask, (3, 3), 0.7)

# For each flower, compute an exclusive region mask (so overlapping flowers cleanly separate!)
# Start with elliptical soft envelopes, then assign overlapping pixels to the closer/front flower cleanly.
envelopes = []
# Enlarge flower envelopes slightly so faint glowing outer tips belong strictly to the flower (never left behind on stem!)
for i, f in enumerate(FLOWERS):
    dx = (xn - f["cx"]) / (f["rx"] * 1.12)
    dy = (yn - f["cy"]) / (f["ry"] * 1.12)
    d = np.sqrt(dx * dx + dy * dy)
    env = np.clip(1.0 - (d - 0.86) / 0.16, 0.0, 1.0)
    env = env * env * (3.0 - 2.0 * env)
    envelopes.append(env)

# Hard-ish Voronoi-like separation between overlapping pairs:
# 1) f0 (top crown) vs f1 (upper-left): split cleanly along smooth curve slightly above f1 frost tuft
y_split_01 = 0.176 - 0.14 * (xn - 0.36)
w_0_over_1 = np.clip((y_split_01 - yn) / 0.018 + 0.5, 0.0, 1.0)
envelopes[0] *= w_0_over_1
envelopes[1] *= (1.0 - w_0_over_1)
# Keep f0's right-side bud/petals out of f1, keep f1's stem out of f0
envelopes[1] *= (1.0 - bud_keep_stem)

# 2) f3 (middle-left) vs bud_frost (0.358, 0.578)
envelopes[3] *= (1.0 - bud_keep_stem)

# 3) f4 (center hero) vs bud_frost (0.358, 0.578) — keep frost tuft intact on base layer
envelopes[4] *= np.clip(1.0 - bud_keep_stem * 0.92, 0.0, 1.0)

# 4) f4 (center hero) vs f5 (lower): smooth separation around y=0.658
y_split_45 = 0.658
w_4_over_5 = np.clip((y_split_45 - yn) / 0.022 + 0.5, 0.0, 1.0)
envelopes[4] *= w_4_over_5
envelopes[5] *= (1.0 - w_4_over_5)

# 5) f4 (center hero) vs f2 (upper-right): smooth separation around y=0.440
y_split_24 = 0.440
w_2_over_4 = np.clip((y_split_24 - yn) / 0.020 + 0.5, 0.0, 1.0)
envelopes[2] *= w_2_over_4
envelopes[4] *= (1.0 - w_2_over_4)

# Also remove faint stem overlap from f3 right corner (the petiole attaching to f3)
# and f5 lower-left leaf & bottom calyx
any_flower_raw = np.zeros((H, W), dtype=np.float32)
flower_masks = []
for i, f in enumerate(FLOWERS):
    # A pixel belongs to this flower if it's inside the envelope, visible foreground, AND not foliage
    m = envelopes[i] * (1.0 - foliage_mask * 0.95)
    # Keep faint feathering only where bright flower pixels exist
    m = np.clip(m, 0.0, 1.0)
    # Special manual cleanup for tiny stray foliage flecks near f4 lower edge & f5 leaf
    if f["id"] == "f0":
        # Remove olive bud/stem flecks just right of f0 center
        stem_f0 = ((xn > 0.415) & (yn > 0.165) & (G > B - 4) & (lum < 165)).astype(np.float32)
        m *= (1.0 - cv2.GaussianBlur(stem_f0, (5, 5), 1.0))
    if f["id"] == "f1":
        # Remove right-side green calyx behind f1
        stem_f1 = ((xn > 0.39) & (yn > 0.19) & (G > B - 3) & (lum < 165)).astype(np.float32)
        m *= (1.0 - cv2.GaussianBlur(stem_f1, (5, 5), 1.0))
    if f["id"] == "f2":
        # Stem curving down from f2 around (0.55, 0.40) and stray dark stem on far left
        stem_f2 = (((xn < 0.58) & (yn > 0.37) & (G > B - 2) & (lum < 145)) | ((xn < 0.485) & (yn < 0.33) & (lum < 110))).astype(np.float32)
        stem_f2 = cv2.GaussianBlur(stem_f2, (5, 5), 1.0)
        m *= (1.0 - stem_f2)
    if f["id"] == "f3":
        # Keep ONLY the olive-green curved petiole on bottom-right of f3 on the stem layer!
        petiole_f3 = ((xn > 0.298) & (yn > 0.506) & ((G - B) > -10) & (lum < 210) & (R > B - 12)).astype(np.float32)
        petiole_f3 = cv2.GaussianBlur(petiole_f3, (5, 5), 1.2)
        m *= (1.0 - petiole_f3)
    if f["id"] == "f4":
        # Small olive calyx/stem right edge of bud_frost & upper-left main stem passing behind f4
        stem_f4 = (
            ((xn < 0.432) & (yn > 0.545) & (G > B - 4) & (lum < 155))
            | ((xn < 0.480) & (yn < 0.490) & (lum < 105))
        ).astype(np.float32)
        stem_f4 = cv2.GaussianBlur(stem_f4, (5, 5), 1.0)
        m *= (1.0 - stem_f4)
    if f["id"] == "f5":
        # Preserve the entire lower-left green leaf & main stem to the left of f5!
        leaf_zone = ((xn < 0.495) & (yn > 0.705) & (G > B - 6) & (lum < 165)).astype(np.float32)
        leaf_zone = cv2.GaussianBlur(leaf_zone, (7, 7), 1.5)
        m *= (1.0 - leaf_zone)

    flower_masks.append(m)
    any_flower_raw = np.clip(any_flower_raw + m, 0.0, 1.0)

# Dilate flower claim slightly when erasing non-foliage pixels from stem layer
# so zero ghostly white-blue petal outlines remain on the bare stem!
kernel_clean = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))
any_flower_clean = cv2.dilate(any_flower_raw, kernel_clean, iterations=1)
any_flower_clean = cv2.GaussianBlur(any_flower_clean, (7, 7), 1.8)
stem_alpha_raw = fg_alpha * np.clip(1.0 - any_flower_clean * 1.15, 0.0, 1.0)

# Strengthen actual green stem, leaves & bud_frost pixels so stem is 100% intact
stem_alpha = np.clip(np.maximum(stem_alpha_raw, fg_alpha * foliage_mask), 0.0, 1.0)
stem_alpha = np.clip(np.maximum(stem_alpha, fg_alpha * bud_keep_stem * 0.98), 0.0, 1.0)

# Remove very faint residual blue halo left on stem layer from outside the petals
stem_bgr = img_bgr.copy().astype(np.float32)
# Draw subtle continuous stem bridge behind f5/f4/f2 attachment points using actual sampled stem color!
# First check what stem_alpha looks like before inpainting any gaps
stem_rgba_pre = np.dstack([
    np.clip(stem_bgr, 0, 255).astype(np.uint8),
    np.clip(stem_alpha * 255.0, 0, 255).astype(np.uint8),
])
cv2.imwrite(os.path.join(SCRATCH_DIR, "stem_only_pre.png"), stem_rgba_pre)

# Exact real main-stem path (measured directly from stem_only_pre.png — ZERO parallel wire loop!)
stem_spine_pts = [
    (0.432, 0.998, 7),
    (0.496, 0.885, 6),
    (0.482, 0.815, 5),
    (0.464, 0.755, 5),
    (0.466, 0.695, 5),
    (0.444, 0.625, 5),
    (0.418, 0.562, 5),
    (0.456, 0.490, 5),
    (0.515, 0.418, 5),
    (0.532, 0.372, 4),
    (0.482, 0.312, 4),
    (0.425, 0.256, 4),
    (0.398, 0.205, 3),
]
# Short natural pedicel twigs branching from the real main stem to f5 and f4 bud bases
pedicel_branches = [
    [(0.548, 0.822), (0.566, 0.790), (0.574, 0.758)],  # f5 short right twig
    [(0.432, 0.585), (0.478, 0.572), (0.525, 0.560)],  # f4 short center twig
    [(0.528, 0.388), (0.568, 0.365), (0.598, 0.350)],  # f2 short upper-right twig
]
# Use pure authentic olive-green stem bridges (zero petal bleed!) where flowers overlap the stem
# Smooth organic Catmull-Rom spline for continuous stem bridges behind flowers
def catmull_rom_chain(pts, steps_per_seg=12):
    out = []
    n = len(pts)
    for i in range(n - 1):
        p0 = np.array(pts[max(0, i - 1)], dtype=np.float32)
        p1 = np.array(pts[i], dtype=np.float32)
        p2 = np.array(pts[i + 1], dtype=np.float32)
        p3 = np.array(pts[min(n - 1, i + 2)], dtype=np.float32)
        for s in range(steps_per_seg):
            t = s / float(steps_per_seg)
            t2, t3 = t * t, t * t * t
            val = 0.5 * (
                (2.0 * p1)
                + (-p0 + p2) * t
                + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * t2
                + (-p0 + 3.0 * p1 - 3.0 * p2 + p3) * t3
            )
            out.append(val)
    out.append(np.array(pts[-1], dtype=np.float32))
    return out

smooth_spine = catmull_rom_chain(stem_spine_pts, steps_per_seg=10)
# Draw smooth anti-aliased polyline bridge (zero dotted artifacts!)
pts_px = np.array([[int(x * W), int(y * H)] for x, y, _ in smooth_spine], dtype=np.int32)
bridge_canvas = np.zeros((H, W, 3), dtype=np.float32)
bridge_mask = np.zeros((H, W), dtype=np.float32)
stem_color_dark = (30, 50, 36)
stem_color_mid = (52, 82, 60)
cv2.polylines(bridge_canvas, [pts_px], False, stem_color_dark, 8, cv2.LINE_AA)
cv2.polylines(bridge_canvas, [pts_px], False, stem_color_mid, 4, cv2.LINE_AA)
cv2.polylines(bridge_mask, [pts_px], False, 1.0, 6, cv2.LINE_AA)
for branch in pedicel_branches:
    b_smooth = catmull_rom_chain([(x, y, 4) for x, y in branch], steps_per_seg=8)
    b_px = np.array([[int(x * W), int(y * H)] for x, y, _ in b_smooth], dtype=np.int32)
    cv2.polylines(bridge_canvas, [b_px], False, stem_color_dark, 6, cv2.LINE_AA)
    cv2.polylines(bridge_canvas, [b_px], False, stem_color_mid, 3, cv2.LINE_AA)
    cv2.polylines(bridge_mask, [b_px], False, 0.92, 5, cv2.LINE_AA)
bridge_mask = cv2.GaussianBlur(bridge_mask, (7, 7), 1.4) * 0.92

# Fill ONLY where the real stem is missing along our exact spine & short pedicels
missing_stem = np.clip(1.0 - stem_alpha * 1.6, 0.0, 1.0)
fill_weight = bridge_mask * missing_stem
fill_color_blend = np.clip(fill_weight * 1.8, 0.0, 1.0)

# Guarantee zero petal color bleeding into transparent areas around stem bridge
stem_out_bgr = np.where(
    (stem_alpha < 0.08)[:, :, None],
    bridge_canvas,
    stem_bgr * (1.0 - fill_color_blend[:, :, None]) + bridge_canvas * fill_color_blend[:, :, None],
)
stem_out_alpha = np.clip(stem_alpha + fill_weight * 0.95, 0.0, 1.0)

# Notice: we reconstruct with bridge strictly UNDER flowers; at bloom=1 flowers cover the bridge completely!
# Save pure premultiplied preview for easy inspection

# Save stem layer (full image RGBA PNG -> WebP for tiny size)
stem_rgba = np.dstack([
    np.clip(stem_out_bgr, 0, 255).astype(np.uint8),
    np.clip(stem_out_alpha * 255.0, 0, 255).astype(np.uint8),
])
# Also save on pure black RGB preview
stem_vis = (stem_out_bgr * stem_out_alpha[:, :, None]).astype(np.uint8)
cv2.imwrite(os.path.join(SCRATCH_DIR, "stem_layer_vis.jpg"), stem_vis)

# Encode stem as WebP with alpha
def encode_webp_rgba(rgba_bgra, quality=92):
    ok, buf = cv2.imencode(".webp", rgba_bgra, [cv2.IMWRITE_WEBP_QUALITY, quality])
    if not ok:
        raise RuntimeError("WebP encode failed")
    return "data:image/webp;base64," + base64.b64encode(buf.tobytes()).decode("ascii"), len(buf)

# Notice cv2 expects BGRA
stem_data_uri, stem_bytes = encode_webp_rgba(stem_rgba, quality=90)
print(f"Stem WebP: {stem_bytes/1024:.1f} KB")

# Export each flower as a tight RGBA WebP + build reconstruction verification image
recon = stem_out_bgr * stem_out_alpha[:, :, None]
flower_entries = []

for i, f in enumerate(FLOWERS):
    x0f, y0f, x1f, y1f = f["crop"]
    x0 = max(0, int(np.floor(x0f * W)))
    y0 = max(0, int(np.floor(y0f * H)))
    x1 = min(W, int(np.ceil(x1f * W)))
    y1 = min(H, int(np.ceil(y1f * H)))

    crop_bgr = img_bgr[y0:y1, x0:x1].astype(np.float32)
    crop_alpha = (fg_alpha * flower_masks[i])[y0:y1, x0:x1]

    # Remove tiny isolated alpha noise
    crop_alpha = np.where(crop_alpha < 0.012, 0.0, crop_alpha)

    crop_bgra = np.dstack([
        np.clip(crop_bgr, 0, 255).astype(np.uint8),
        np.clip(crop_alpha * 255.0, 0, 255).astype(np.uint8),
    ])
    uri, nbytes = encode_webp_rgba(crop_bgra, quality=92)
    print(f"  {f['id']} ({x1-x0}x{y1-y0}): {nbytes/1024:.1f} KB")

    # Composite onto reconstruction check
    a = crop_alpha[:, :, None]
    recon[y0:y1, x0:x1] = recon[y0:y1, x0:x1] * (1.0 - a) + crop_bgr * a

    # Save debug visualization of each cropped flower on dark magenta to inspect cutouts
    dbg = np.zeros((y1 - y0, x1 - x0, 3), dtype=np.uint8)
    dbg[:, :] = (45, 0, 45)
    dbg = (dbg.astype(np.float32) * (1.0 - a) + crop_bgr * a).astype(np.uint8)
    cv2.imwrite(os.path.join(SCRATCH_DIR, f"crop_{f['id']}.png"), dbg)

    entry = dict(f)
    entry["cropNorm"] = [x0 / float(W), y0 / float(H), x1 / float(W), y1 / float(H)]
    entry["cropPx"] = [x0, y0, x1 - x0, y1 - y0]
    entry["dataUri"] = uri
    flower_entries.append(entry)

# Save side-by-side comparison: original | reconstructed (bloom=1) | abs diff x4
diff = np.clip(np.abs(recon - img_bgr.astype(np.float32)) * 4.0, 0, 255).astype(np.uint8)
sbs = np.hstack([img_bgr, np.clip(recon, 0, 255).astype(np.uint8), diff])
cv2.imwrite(os.path.join(SCRATCH_DIR, "verify_recon.jpg"), sbs)
mean_err = np.mean(np.abs(recon - img_bgr.astype(np.float32)))
print(f"Reconstruction mean abs error: {mean_err:.2f} / 255 (lower is better!)")

# Emit flower_data.js
payload = {
    "width": W,
    "height": H,
    "aspect": W / float(H),
    "stemDataUri": stem_data_uri,
    "flowers": flower_entries,
}
js_path = os.path.join(OUT_DIR, "flower_data.js")
with open(js_path, "w", encoding="utf-8") as fp:
    fp.write("// Auto-generated by build_assets.py — embedded layers from the source flower image\n")
    fp.write("window.FLOWER_DATA = ")
    json.dump(payload, fp, separators=(",", ":"))
    fp.write(";\n")

print(f"Wrote {js_path} ({os.path.getsize(js_path)/1024:.1f} KB)")
