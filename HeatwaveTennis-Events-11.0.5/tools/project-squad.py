"""Bake a white-background front / left profile / rear sheet on a Hunyuan athlete.

python -B tools/skin-human.py raw.glb bound.glb --projection
python -B tools/project-squad.py bound.glb textured.glb --sheet turnaround.png

Requires numpy, Pillow, opencv-python-headless, scipy and xatlas. The temporary
bound.npy is the pre-bind A pose. It keeps the image projection independent of
both the animated model's pose and the rig's proportions. All UV islands share
one embedded 2048-square sRGB map. This utility does not alter any weight,
transform, face, normal, racket, bone or animation key.
"""

import argparse
import io
import runpy
from pathlib import Path

import cv2
import numpy as np
import xatlas
from PIL import Image
from scipy.spatial import cKDTree

skin = runpy.run_path(str(Path(__file__).with_name("skin-human.py")))
skin["SIZE"]["VEC2"] = 2
fade = skin["fade"]
SIZE = 2048
CAM = 1024
BORDER = 36
HEIGHT = CAM - BORDER * 2


def nearest(mask, image, radius=None):
    """Extend exact edge colours into the bleed area, never white or transparent."""
    dist, labels = cv2.distanceTransformWithLabels(
        (~mask).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL
    )
    fill = ~mask if radius is None else (~mask & (dist < radius))
    table = np.empty((labels.max() + 1, 3), np.uint8)
    table[labels[mask]] = image[mask]
    image[fill] = table[labels[fill]]


def read_turnaround(sheet):
    raw = Image.open(sheet).convert("RGBA")
    bg = Image.new("RGBA", raw.size, "white")
    bg.alpha_composite(raw)
    rgb = np.asarray(bg.convert("RGB"))
    h, w = rgb.shape[:2]
    paper = np.median(np.vstack((rgb[0], rgb[-1], rgb[:, 0], rgb[:, -1])), axis=0)
    mask = np.max(np.abs(rgb.astype(np.float32) - paper), axis=2) > 20.0
    # Ignore pale neutral shadows directly under the shoes.
    base = int(0.94 * h)
    mask[base:] &= (rgb[base:].min(axis=2) < 157) | (np.ptp(rgb[base:], axis=2) > 22)
    mask = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    count, labels, stats, _ = cv2.connectedComponentsWithStats(mask, connectivity=8)
    parts = [i for i in range(1, count) if stats[i, 3] > 0.62 * h and stats[i, 4] > w * h * 0.025]
    if len(parts) != 3:
        raise ValueError(f"{sheet}: expected three isolated full-height characters, found {len(parts)}")
    views = []
    for i in sorted(parts, key=lambda j: stats[j, 0]):
        x, y, width, height, _ = stats[i]
        shape = (labels == i).astype(np.uint8)
        contours = cv2.findContours(shape, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)[0]
        cv2.drawContours(shape, contours, -1, 1, cv2.FILLED)
        # The white fringe at the silhouette is matte contamination, not fabric.
        safe = cv2.erode(shape, np.ones((5, 5), np.uint8)) > 0
        colour = rgb.copy()
        nearest(safe, colour, 48)
        crop = np.s_[y : y + height, x : x + width]
        cw = round(width * HEIGHT / height)
        left = (CAM - cw) // 2
        if left < 1:
            raise ValueError("The projected character must be taller than it is wide.")
        region = np.s_[BORDER : BORDER + HEIGHT, left : left + cw]
        silhouette = np.zeros((CAM, CAM), np.uint8)
        silhouette[region] = cv2.resize(shape[crop], (cw, HEIGHT), interpolation=cv2.INTER_NEAREST)
        pixels = np.zeros((CAM, CAM, 3), np.uint8)
        pixels[region] = cv2.resize(colour[crop], (cw, HEIGHT), interpolation=cv2.INTER_LANCZOS4)
        nearest(silhouette > 0, pixels, 90)
        # Denoise light grain, keeping fine edges and eye highlights at source resolution.
        pixels = cv2.bilateralFilter(pixels, 5, 14.0, 2.5)
        views.append((silhouette, pixels))
    return views


def fragments(xy, faces, size):
    """Bounded batches of pixel centres and barycentric weights for each face."""
    tri = xy[faces]
    lo = np.ceil(tri.min(axis=1)).astype(np.int32).clip(0, size - 1)
    hi = np.floor(tri.max(axis=1)).astype(np.int32).clip(0, size - 1)
    extent = (hi - lo + 1).clip(min=0)
    counts = extent[:, 0] * extent[:, 1]
    offsets = np.cumsum(counts, dtype=np.int64)
    start = 0
    while start < len(faces):
        base = int(offsets[start - 1]) if start else 0
        stop = max(start + 1, np.searchsorted(offsets, base + 340000, side="right"))
        indices = np.repeat(np.arange(start, stop, dtype=np.int32), counts[start:stop])
        start = stop
        if not len(indices):
            continue
        offset = np.arange(base, offsets[stop - 1]) - (offsets[indices] - counts[indices])
        x = (lo[indices, 0] + offset % extent[indices, 0]).astype(np.int32)
        y = (lo[indices, 1] + offset // extent[indices, 0]).astype(np.int32)
        a, b, c = tri[indices].transpose(1, 2, 0)
        dx, dy = x - a[0], y - a[1]
        b, c = b - a, c - a
        cross = b[0] * c[1] - b[1] * c[0]
        valid = np.abs(cross) > 1e-8
        cross[~valid] = 1.0
        v = (dx * c[1] - dy * c[0]) / cross
        w = (dy * b[0] - dx * b[1]) / cross
        u = 1 - v - w
        good = valid & (u >= -1e-5) & (v >= -1e-5) & (w >= -1e-5)
        yield (
            x[good],
            y[good],
            faces[indices[good]],
            np.column_stack((u[good], v[good], w[good])).astype(np.float32),
        )


def bilinear(field, xy):
    """Sample dense fields at any number of coordinates, including >32767 rows."""
    x, y = np.clip(xy, 0, CAM - 1.001).T
    i, j = x.astype(np.int32), y.astype(np.int32)
    u, v = (x - i).astype(np.float32)[:, None], (y - j).astype(np.float32)[:, None]
    upper = field[j, i] * (1 - u) + field[j, i + 1] * u
    lower = field[j + 1, i] * (1 - u) + field[j + 1, i + 1] * u
    return upper * (1 - v) + lower * v


def foreground_edge(mask):
    edge = mask - cv2.erode(mask, np.ones((3, 3), np.uint8))
    return np.argwhere(edge).astype(np.float32)[:, ::-1]


def landmarks(mask):
    widths = cv2.GaussianBlur(mask.sum(axis=1).astype(np.float32).reshape(-1, 1), (1, 19), 3).ravel()
    # Neck and inseam anchor independent vertical fits for the oversized head,
    # torso and shorter legs. A side view only requires the neck.
    neck = np.argmin(widths[360:585]) + 360
    centres = np.flatnonzero(mask[neck])
    middle = (centres[0] + centres[-1]) * 0.5 if len(centres) else CAM * 0.5
    split = np.flatnonzero(mask[646:852, int(middle) - 4 : int(middle) + 5].sum(axis=1) < 3)
    crotch = 646 + int(split[0]) if len(split) else 772
    return neck, crotch


def register(mask, target, screen, side):
    """Match corresponding silhouettes while keeping lettering and eyes planar."""
    src, dst = foreground_edge(mask), foreground_edge(target)
    ns, cs = landmarks(mask)
    nt, ct = landmarks(target)
    if abs(cs - ct) > 125 or side:
        ct = cs
    if abs(ns - nt) > 145:
        nt = ns
    k = cKDTree(dst)
    points = np.vstack((screen, src)).copy()
    points[:, 1] = np.interp(points[:, 1], [BORDER, ns, cs, CAM - BORDER], [BORDER, nt, ct, CAM - BORDER])
    # A few robust, successively finer smooth displacement fields. Distances
    # are measured on the contour only, so a shirt emblem cannot pull a limb.
    for sigma in [90, 56, 31, 17, 10]:
        shape = points[len(screen) :]
        d, idx = k.query(shape)
        delta = dst[idx] - shape
        w = np.exp(-0.5 * (d / (sigma * 1.7)) ** 2)
        layer = np.zeros((128, 128, 3), np.float32)
        ix, iy = np.clip(np.rint(shape / 8).astype(int), 0, 127).T
        np.add.at(layer, (iy, ix), np.column_stack((delta * w[:, None], w)))
        blur = cv2.GaussianBlur(layer, (0, 0), sigma / 8.0)
        vector = blur[:, :, :2] / (blur[:, :, 2:] + 0.022)
        uv = np.clip(points / 8, 0, 127)
        # cv2.remap has a signed-short image size limit, split long columns.
        for chunk in range(0, len(points), 30000):
            sl = slice(chunk, chunk + 30000)
            points[sl] += cv2.remap(vector, uv[sl].reshape(-1, 1, 2), None, cv2.INTER_LINEAR)[:, 0]
    return points[: len(screen)]


def projection(p, faces, normals, views, head, arms, legs, right_profile):
    """Per-vertex camera coordinates and view confidence, prior to UV seams."""
    # A character facing left exposes the +X side to the camera.
    direction = -1 if right_profile else 1
    xyz = p.astype(np.float32).copy()
    xyz[:, 1] = xyz[:, 1].max() - xyz[:, 1]
    xyz *= HEIGHT / np.ptp(xyz[:, 1])
    xyz[:, 1] += BORDER
    # Min/max width has almost no influence from hair in the A pose.
    for i in (0, 2):
        xyz[:, i] -= 0.5 * (xyz[:, i].min() + xyz[:, i].max())
    # Centring on the temples excludes asymmetric bangs and high ponytails.
    chin, _ = landmarks(views[0][0])
    temples = (head > 0.8) & (xyz[:, 1] > chin - 152) & (xyz[:, 1] < chin - 39)
    if not temples.any():
        raise ValueError("Could not find the skinned head at the source image height")
    centre = np.mean(np.percentile(xyz[temples], [1, 99], axis=0), axis=0)
    dx, dz = xyz[:, 0] - centre[0], xyz[:, 2] - centre[2]
    theta = np.arctan2(np.abs(dx), dz)
    # One broad, stable chart per view on the head. Using normal direction
    # there could paint a tiny profile view on the side of each eyebrow.
    left = fade(theta, 1.02, 1.29)
    right = fade(theta, 1.85, 2.12)
    head_views = (1 - left, left * (1 - right), right)
    _, _, nz = normals.T
    texcoords, scores = [], []
    for index, (target, pixels) in enumerate(views):
        side = index == 1
        orient = 1 if index == 0 else -1
        sx = -direction * xyz[:, 2] if side else orient * xyz[:, 0]
        screen = np.column_stack((CAM * 0.5 + sx, xyz[:, 1])).astype(np.float32)
        # Use depth, not just normal direction. Otherwise bangs print onto
        # the temples, sleeves onto the jersey or a distant leg on a shoe.
        depth = xyz[:, 0] * direction if side else xyz[:, 2] * orient
        z = np.full((CAM, CAM), -1e4, np.float32)
        for x, y, ids, bary in fragments(screen, faces, CAM):
            np.maximum.at(z, (y, x), np.sum(depth[ids] * bary, axis=1))
        silhouette = (z > -1e3).astype(np.uint8)
        uv = register(silhouette, target, screen, side)
        texcoords.append(uv)
        # In the mirrored side chart, sample the distance to each side's
        # own surface, so an arm on the far side does not disappear.
        if side:
            depth = np.abs(depth)
        i, j = np.clip(np.rint(screen).astype(int), 0, CAM - 1).T
        hidden = np.maximum(0.0, z[j, i] - depth)
        visible = fade(hidden, 22.0, 3.0)
        if side:
            # The profile is for temples, ears, hair and lateral shoe panels.
            # Its arm overlaps the sternum and must never be printed there.
            profile = np.abs(normals[:, 0])
            panel = legs * fade(xyz[:, 1], 805, 890) * 0.74
            score = (0.18 + profile) ** 2 * np.minimum(panel, 1.0)
        else:
            facing = np.maximum(0.0, orient * nz)
            score = (0.26 + facing) ** 2
            # A planar front projection over the eyes and mouth prevents
            # spurious extra pupils on the surfaces of raised brows.
            score *= 1 + 0.35 * arms
        # Hidden top surfaces and far temples use the matching angular
        # patch, despite small discrepancies in the generated geometry.
        score = score * visible * (1 - head) + head * head_views[index] * (0.72 + 0.28 * visible)
        scores.append(score)
    confidence = np.column_stack(scores).astype(np.float32)
    # Soften near-silhouette flips where adjacent vertex normals differ but
    # the two views actually describe the same patch of cloth.
    edges = np.vstack([faces[:, [j, (j + 1) % 3]] for j in range(3)])
    a, b = edges.T
    sums = np.maximum(1, np.bincount(a, minlength=len(p))).astype(np.float32)
    accum = np.zeros_like(confidence)
    np.add.at(accum, a, confidence[b])
    confidence = 0.68 * confidence + 0.32 * accum / sums[:, None]
    confidence = np.maximum(confidence, 0.0) ** 1.6
    valid = confidence.max(axis=1) > 0.002
    if not valid.any():
        raise ValueError("No projection camera sees this surface.")
    # A small fraction of the inner arm, crotch or sole can be occluded in
    # all three views. Borrow colour from a visible neighbour in 3D space.
    coords = np.stack(texcoords, axis=1)
    if not valid.all():
        ids = np.flatnonzero(valid)
        k = cKDTree(np.column_stack((xyz[ids], (head[ids] * 85), (arms[ids] * 68))))
        _, idx = k.query(np.column_stack((xyz[~valid], head[~valid] * 85, arms[~valid] * 68)))
        confidence[~valid] = confidence[ids[idx]]
        coords[~valid] = coords[ids[idx]]
    confidence /= np.maximum(1e-10, confidence.sum(axis=1, keepdims=True))
    print("Camera coverage %.1f%%" % (100 * valid.mean()), flush=True)
    return coords, confidence, theta * np.sign(dx) * direction


def unwrap(p, faces):
    # Split only chart boundaries. Assign seams in the untouched A pose, so
    # the arms stay separate despite their proximity in the bind pose.
    atlas = xatlas.Atlas()
    atlas.add_mesh(np.ascontiguousarray(p, dtype=np.float32), np.ascontiguousarray(faces, dtype=np.uint32))
    opts = xatlas.PackOptions()
    opts.resolution = SIZE
    opts.padding = 8
    atlas.generate(pack_options=opts)
    ids, indices, st = atlas[0]
    if (
        atlas.atlas_count != 1
        or len(ids) >= 65536
        or not np.array_equal(ids[indices], faces)
        or not np.isfinite(st).all()
        or np.any((st < 0) | (st > 1))
    ):
        raise ValueError("UV generation changed or exceeded the playable topology.")
    return ids, indices, st.astype(np.float32)


def align_band(views, coords, theta, ivory=False):
    """Register both edges of a continuous sweatband all the way around the head."""
    a = np.abs(theta)
    front = fade(a, 1.56, 0.25)
    rear = fade(a, 1.58, 2.9)
    weights = np.column_stack((front, 1 - front - rear, rear))
    edges = []
    row = np.arange(CAM)[:, None]
    for i, (silhouette, image) in enumerate(views):
        r, g, b = image.transpose(2, 0, 1).astype(np.float32)
        tone = (
            ((r > 165) & (g > 137) & (b > 98) & (r - b < 99))
            if ivory
            else ((r > 150) & (g > 100) & (g > 0.54 * r) & (b < 0.29 * g))
        )
        cloth = tone & (silhouette > 0) & (row > 185) & (row < 428)
        start = np.argmax(cloth, axis=0)
        end = CAM - 1 - np.argmax(cloth[::-1], axis=0)
        good = (end - start > 40) & (end - start < 110)
        if good.sum() < 100:
            raise ValueError("Incomplete headband silhouette")
        xx = np.flatnonzero(good)

        def smooth(y, xx=xx, good=good, i=i):
            curve = np.interp(np.arange(CAM), xx, y[good])
            curve = cv2.GaussianBlur(curve[:, None], (1, 17), 3).ravel()
            return np.interp(coords[:, i, 0], np.arange(CAM), curve)

        edges.append((smooth(start), smooth(end)))
    top, bottom = np.array(edges).transpose(1, 2, 0)
    t = (coords[:, :, 1] - top) / (bottom - top)
    q = np.sum(t * weights, axis=1)[:, None]
    influence = fade(q, -0.92, -0.12) * fade(q, 1.67, 1.12)
    coords[:, :, 1] += (q - t) * (bottom - top) * influence


def temple_mark(views, theta, coords):
    """Volt has one lightning bolt, seen from two angles on the turnaround.

    Isolate the profile graphic once and wrap it over just the marked temple.
    Sampling both photos directly would split the decal at the camera seam
    and duplicate it on the unmarked side of the head.
    """
    for index in (0, 1):
        silhouette, image = views[index]
        r, g, b = image.transpose(2, 0, 1).astype(np.int16)
        row = np.arange(CAM)[:, None]
        yellow = (r > 160) & (g > 120) & (g > 2 * b + 50) & (row < BORDER + HEIGHT * 0.26)
        mark = yellow & (silhouette > 0)
        _, x = np.where(mark)
        if len(x) < 160:
            raise ValueError("No gold temple emblem was found on Volt's sheet")
        if index == 1:
            alpha = np.clip((g.astype(np.float32) - b - 78) / 58, 0, 1)
            alpha *= cv2.dilate(mark.astype(np.uint8), np.ones((5, 5), np.uint8))
            decal = np.dstack((image * alpha[:, :, None], alpha))
            u = x.min() + (theta - 0.24) * (np.ptp(x) / 1.81)
            # The +pi/-pi angular seam at the nape may never carry gold.
            position = np.column_stack((u, coords[:, index, 1], np.sin(theta))).astype(np.float32)
        # Use hair from immediately beside the emblem. Take the contour
        # stroke and its antialiasing out with it, never the face or eyes.
        restore = cv2.dilate(yellow.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
        dark = (silhouette > 0) & (row < BORDER + HEIGHT * 0.30) & (r < 134) & (g < 91) & ~restore
        fill = image.copy()
        nearest(dark, fill)
        image[restore] = fill[restore]
    return decal, position


def wristband(out, ids, bary, heights, palette):
    # Clear stripes around the entire wrist even when the rear reference
    # misses part of the cuff behind a skirt. The coordinate is in bind
    # space, so both hands keep the same width during an elbow bend.
    h, arm = np.einsum("ij,ijk->ik", bary, heights[ids]).T
    opacity = (fade(arm, 0.62, 0.95) * fade(h, 0.59, 0.675) * fade(h, 1.141, 1.062))[:, None]
    inner, outer, skin_tone = palette
    stripe = (fade(h, 0.794, 0.802) * fade(h, 0.92, 0.912))[:, None]
    cloth = (fade(h, 0.707, 0.716) * fade(h, 1.005, 0.997))[:, None]
    base = np.array(outer) + (np.array(inner) - outer) * stripe
    rgb = skin_tone + (base - skin_tone) * cloth
    out += opacity * (rgb - out)


def cover_occlusions(rgb, ids, bary, sheet, surface):
    """Keep the colours of overlapping locks on the nearest lock only."""
    if sheet not in ("minthuman", "novahuman", "vesperhuman"):
        return
    x, y, angle, depth = np.einsum("ij,ijk->ik", bary, surface[ids]).T
    r, g, b = rgb.T

    def restore(colour, weight):
        rgb[:] += (np.asarray(colour) - rgb) * weight[:, None]

    if sheet == "minthuman":
        # The yellow hair ties sit behind the crown, not on the temple.
        # Sample the illustrated tie on each lobe only. The surrounding
        # hair tone must never modify the face or yellow star studs.
        temple = fade(depth, 0.032, -0.001) * fade(depth, -0.213, -0.175)
        hair = fade(y, 0.688, 0.719)
        stray = fade(g, 100, 145) * fade(r, 76, 151) * fade(b, 105, 64)
        shade = np.clip(125 * (y - 0.739) + 6 * np.cos(31 * x), -16, 20)
        fill = np.array([18, 177, 93]) + shade[:, None]
        restore(fill, temple * hair * np.maximum(stray, fade(g, 155, 86)))
    if sheet == "novahuman":
        # The white band disappears entirely behind the lower golden bun.
        hair = fade(angle, 1.66, 1.85) * fade(y, 0.686, 0.704)
        restore((245, 177, 14), hair * fade(b, 68, 151))
        lobe = fade(x, 0.134, 0.151) * fade(y, 0.507, 0.56) * fade(y, 0.649, 0.615) * fade(angle, 1.18, 1.57)
        restore((220, 129, 62), lobe * fade(r, 203, 141))
    if sheet == "vesperhuman":
        # The outer swept tips occlude the cheek and the frame of the glasses.
        edge = fade(x, 0.154, 0.195) * fade(y, 0.652, 0.681) * fade(angle, 0.68, 0.96)
        stain = np.maximum(fade(g, 36, 82), fade(r, 120, 183))
        restore((111, 34, 152), edge * stain)


def bake(views, uv, faces, coords, confidence, overlay, cuffs, correction):
    """Rasterize the cameras on the UV islands, then bleed their edges."""
    colour = np.zeros((SIZE, SIZE, 3), np.uint8)
    occupied = np.zeros((SIZE, SIZE), bool)
    for x, y, ids, bary in fragments(uv * SIZE - 0.5, faces, SIZE):
        out = np.zeros((len(ids), 3), np.float32)
        weights = np.einsum("ij,ijk->ik", bary, confidence[ids])
        for i, (_, image) in enumerate(views):
            use = weights[:, i] > 0.00001
            if not np.any(use):
                continue
            xy = np.einsum("ij,ijk->ik", bary[use], coords[ids[use], i])
            out[use] += bilinear(image, xy) * weights[use, i, None]
        if overlay is not None:
            decal, position = overlay
            xy = np.einsum("ij,ijk->ik", bary, position[ids])
            stamp = bilinear(decal, xy[:, :2]) * fade(xy[:, 2:], 0.19, 0.25)
            out = out * (1 - stamp[:, 3:]) + stamp[:, :3]
        if cuffs is not None:
            wristband(out, ids, bary, *cuffs)
        cover_occlusions(out, ids, bary, *correction)
        # Lighten the shadows that would otherwise be shaded a second time
        # in the stadium shader. Keep dark linework and the white glints.
        out += 8 * fade(out, 25, 90) * fade(out, 252, 165)
        colour[y, x] = np.clip(out + 0.5, 0, 255).astype(np.uint8)
        occupied[y, x] = True
    # Fill even the distant gaps with nearby garment colours. Distant-camera
    # mipmaps would otherwise mix unpainted black into court-sized athletes.
    nearest(occupied, colour)
    data = io.BytesIO()
    Image.fromarray(colour).save(data, format="PNG", compress_level=6)
    print(f"UV coverage {occupied.mean():.1%}")
    return data.getvalue()


def transfer(path, output, sheet, projection_path, right_profile=False):
    if path.resolve() == output.resolve():
        raise ValueError("Save the textured model separately from the temporary rig.")
    doc, buf = skin["read_glb"](path)
    primitive = next(p for m in doc["meshes"] for p in m["primitives"] if "JOINTS_0" in p["attributes"])
    attrs = primitive["attributes"]
    streams = {k: skin["attribute"](doc, buf, n) for k, n in attrs.items() if k != "TEXCOORD_0"}
    t = skin["attribute"](doc, buf, primitive["indices"]).reshape(-1, 3)
    p = np.load(projection_path, allow_pickle=False).astype(np.float32)
    if p.shape != streams["POSITION"].shape or not np.isfinite(p).all() or np.ptp(p[:, 1]) <= 0:
        raise ValueError("Projection file must be the matching unreposed vertex stream.")
    names = [doc["nodes"][j]["name"] for j in doc["skins"][0]["joints"]]

    def weight(prefixes):
        joints = [i for i, name in enumerate(names) if name.startswith(prefixes)]
        return (np.isin(streams["JOINTS_0"], joints) * streams["WEIGHTS_0"]).sum(axis=1)

    head = weight(("Head", "Ear", "Eye"))
    arms = weight(("Arm", "Elbow", "Wrist"))
    legs = weight(("Hip", "Knee", "Shoe"))
    views = read_turnaround(sheet)
    print(f"{sheet.name}: three isolated views", flush=True)
    normals = skin["normals"](p, t).astype(np.float32)
    coords, scores, theta = projection(p, t, normals, views, head, arms, legs, right_profile)
    ids, f, st = unwrap(p, t)
    print(f"Unwrapped {len(ids)} vertices", flush=True)
    if sheet.stem.lower() == "emberhuman":
        align_band(views, coords, theta)
        # The side camera sees the same rounded ear from behind the jaw.
        x, y = coords[:, 0].T
        ear = fade(np.abs(x - 508), 121, 157) * fade(y, 381, 417) * fade(y, 510, 464)
        coords[:, 1, 0] += ear * 23
    overlay = None
    if sheet.stem.lower() == "volthuman":
        overlay = temple_mark(views, theta[ids], coords[ids])
    # At the edge of the visor, the profile is occluded by Frost's outer
    # lock of hair. Use the visible front lock in this region.
    name = sheet.stem.lower()

    # A profile cannot also cover hair or jewellery that occludes the
    # same region in the frontal and rear camera. Each occluder uses the
    # two unobstructed views with its own transition depth.
    def paired(mask, front):
        scores[:] *= 1 - mask[:, None]
        scores[:, 0] += mask * front
        scores[:, 2] += mask * (1 - front)

    angle = np.abs(theta)
    split = fade(angle, 1.73, 1.42)
    if name == "novahuman":
        # The ponytail only exists on the -X side, and sits behind the
        # headband. Exclude it from both the band fit and mirrored profile.
        braid = fade(-p[:, 0], 0.106, 0.151) * fade(p[:, 1], 0.577, 0.638)
        before = coords.copy()
        align_band(views, coords, theta, ivory=True)
        coords[:] += braid[:, None, None] * (before - coords)
        paired(np.maximum(braid, fade(p[:, 1], 0.78, 0.87)), fade(p[:, 2], -0.08, 0.06))
    if name == "frosthuman":
        mask = fade(coords[:, 0, 1], 351, 283) * fade(np.abs(theta), 1.72, 1.50)
        scores[:, 0] += mask * scores[:, 1]
        scores[:, 1] *= 1 - mask
    if name == "minthuman":
        # The twin buns are wider than the temples and have their own
        # centre of curvature. Project the outer lobes front-to-back.
        y = coords[:, 0, 1]
        mask = fade(y, 390, 332)
        bun = p[(p[:, 1] > 0.79) & (np.abs(p[:, 0]) > 0.15), 2]
        front = fade(p[:, 2] - np.median(bun), -0.034, 0.034)
        paired(mask, front)
    if name == "vesperhuman":
        # Preserve Vesper's asymmetric fringe and only wrap the horizontal
        # lens and temples onto the bridge to the rear hairline.
        lens = fade(coords[:, 0, 1], 277, 308) * fade(coords[:, 0, 1], 364, 346)
        paired(head * (1 - lens), split)
    if name == "minthuman":
        paired(head * fade(coords[:, 0, 1], 314, 357), split)
    if name == "volthuman":
        paired(head * fade(coords[:, 0, 1], 310, 338), split)
    if name == "novahuman":
        # Recenter the profile on each earlobe so that the same stud on
        # the front and side photos does not turn into a second earring.
        chin, _ = landmarks(views[0][0])
        x, y = coords[:, 0].T
        ear = fade(np.abs(x - 512), 97, 136) * fade(y, chin - 126, chin - 75) * fade(y, chin + 6, chin - 13)
        coords[:, 1, 0] += ear * 34
    if name in ("minthuman", "vesperhuman", "novahuman", "volthuman"):
        # Keep projections strictly on their hemisphere at the nape. A
        # raised ponytail or pointed fringe can be visible from both sides.
        paired(head * fade(angle, 1.62, 1.95), np.zeros_like(angle))
    if name == "vesperhuman":
        paired(head * fade(angle, 1.18, 1.57) * fade(-normals[:, 2], 0.16, 0.52), np.zeros_like(angle))
    stripes = {
        "frosthuman": ((20, 74, 225), (243, 243, 255), (249, 182, 128)),
        "minthuman": ((249, 224, 5), (7, 176, 30), (251, 185, 134)),
    }
    cuffs = None
    if name in stripes:
        heights = np.column_stack((streams["POSITION"][:, 1], arms)).astype(np.float32)
        cuffs = (heights[ids], stripes[name])
    correction = (name, np.column_stack((np.abs(p[:, 0]), p[:, 1], angle, p[:, 2]))[ids].astype(np.float32))
    png = bake(views, st, f, coords[ids], scores[ids], overlay, cuffs, correction)
    if "TEXCOORD_0" not in attrs:
        attrs["TEXCOORD_0"] = len(doc["accessors"])
        doc["accessors"].append(
            {"bufferView": len(doc["bufferViews"]), "componentType": 5126, "count": len(ids), "type": "VEC2"}
        )
        doc["bufferViews"].append({"buffer": 0, "byteLength": 0, "target": 34962})
    if not doc.get("images"):
        doc["images"] = [{"bufferView": len(doc["bufferViews"])}]
        doc["bufferViews"].append({"buffer": 0, "byteLength": 0})
    if len(doc["images"]) != 1:
        raise ValueError("Expected a single skinned albedo compatible with the tennis exporter.")
    doc["images"][0]["mimeType"] = "image/png"
    doc["textures"] = [{"source": 0, "sampler": 0}]
    doc["samplers"] = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}]
    doc["bufferViews"][doc["images"][0]["bufferView"]].update(byteOffset=len(buf), byteLength=len(png))
    mat = doc["materials"][primitive["material"]]["pbrMetallicRoughness"]
    mat.update(baseColorTexture={"index": 0}, baseColorFactor=[1, 1, 1, 1])
    edits = {
        attrs[k]: (data[ids], doc["accessors"][attrs[k]]["componentType"]) for k, data in streams.items()
    }
    edits[attrs["TEXCOORD_0"]] = (st, 5126)
    if "COLOR_0" in attrs:
        edits[attrs["COLOR_0"]] = (np.ones((len(ids), 3), dtype=np.float32), 5126)
    edits[primitive["indices"]] = f, 5123
    skin["save_glb"](output, doc, buf + png, edits)
    print(f"{output.name}: {len(ids)} vertices, {len(f)} triangles, {SIZE}x{SIZE} PNG {len(png)} bytes")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("rig", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--sheet", type=Path, required=True)
    parser.add_argument("--projection", type=Path, help="Pre-bind .npy (default: same basename as rig)")
    parser.add_argument(
        "--right-profile", action="store_true", help="Middle view faces right instead of left"
    )
    args = parser.parse_args()
    transfer(
        args.rig, args.output, args.sheet, args.projection or args.rig.with_suffix(".npy"), args.right_profile
    )
