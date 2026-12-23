"""Bake clean tennis outfits in the GLB bind pose, including hidden surfaces.

    python -B tools/bake-outfit.py TennisV8/models/VoltHuman.glb scratch/VoltHuman.png

Use the original projected athlete. The texture is sRGB and keeps the input UVs
and resolution. Run before pose corrections so all distances are bind-space
distances. No bone, weight, vertex, animation or source design is rewritten.
"""
import argparse
import io
from pathlib import Path
import runpy

import numpy as np
from PIL import Image

projection = runpy.run_path(str(Path(__file__).with_name("project-squad.py")))
glb = projection["skin"]
fade = glb["fade"]
SIZE = projection["SIZE"]
SKIN = {
    "Ember": (249, 168, 103),
    "Volt": (223, 137, 73),
    "Frost": (251, 185, 135),
    "Mint": (251, 181, 125),
    "Vesper": (249, 170, 118),
    "Nova": (225, 142, 82),
}
IVORY = (255, 244, 225)
WHITE = (248, 248, 255)
INK = (54, 45, 53)
RED = (224, 28, 37)
GOLD = (255, 213, 8)
BLUE = (17, 78, 227)
CYAN = (24, 209, 244)
GREEN = (24, 182, 52)
VIOLET = (81, 32, 102)
ORCHID = (209, 75, 244)
SUN = (255, 191, 9)


def rgb(c):
    return np.asarray(c, dtype=np.float32)


def mix(lo, hi, amount):
    lo = rgb(lo)
    return lo + (rgb(hi) - lo) * amount[:, None]


def band(v, low, high, edge=0.004):
    return fade(v, low - edge, low + edge) * fade(v, high + edge, high - edge)


def arms(name, y):
    # Wrap every wrist instead of copying a blurred front view onto the
    # underside of the arm. Keep the palm a single matte skin material.
    skin = SKIN[name]
    top, edge, stripe = {
        "Ember": (0.976, IVORY, IVORY),
        "Volt": (1.015, INK, GOLD),
        "Frost": (1.055, WHITE, BLUE),
        "Mint": (1.026, GREEN, GOLD),
        "Vesper": (0.970, VIOLET, ORCHID),
        "Nova": (1.031, IVORY, SUN),
    }[name]
    bottom = 0.708
    height = (y - bottom) / (top - bottom)
    center = fade(height, 0.545, 0.568) if name == "Nova" else band(height, 0.31, 0.69, 0.012)
    wrist = mix(edge, stripe, center)
    colour = mix(skin, wrist, band(y, bottom, top))
    if name == "Vesper":
        sleeve = mix(ORCHID, VIOLET, fade(y, 1.284, 1.295))
        colour = mix(colour, sleeve, fade(y, 1.158, 1.170))
    # Gentle contact occlusion at the two glove openings.
    cuff = band(height, 0.0, 1.0, 0.035)
    crease = np.exp(-((height + 0.012) / 0.068) ** 2) + np.exp(-((height - 1.015) / 0.062) ** 2)
    return colour * (1.0 - 0.15 * crease + 0.017 * cuff)[:, None]


def legs(name, x, y, z):
    # Coordinates are shared by the left and right shoe. An oblique local
    # axis follows the instep, so a strap never turns into a stripe on the
    # sides or back. The sole wraps under the entire foot, including the heel.
    base, trim, rubber, collar, upper, lower, width = {
        "Ember": (RED, IVORY, INK, 0.428, 0.381, 0.249, 0.140),
        "Volt": (INK, GOLD, INK, 0.434, 0.397, 0.248, 0.145),
        "Frost": (BLUE, WHITE, (8, 61, 194), 0.451, 0.397, 0.256, 0.148),
        "Mint": (GREEN, (255, 235, 20), (9, 149, 65), 0.427, 0.424, 0.278, 0.139),
        "Vesper": ((116, 29, 159), ORCHID, (90, 25, 124), 0.401, 0.244, None, 0.145),
        "Nova": ((74, 56, 57), SUN, INK, 0.397, 0.407, 0.265, 0.138),
    }[name]
    sx = np.abs(x - 0.232)
    sock = np.broadcast_to(rgb(IVORY if name in ("Ember", "Nova") else WHITE), (len(x), 3))
    stripe = {
        "Volt": (0.458, 0.494, GOLD),
        "Vesper": (0.447, 0.476, (162, 48, 216)),
        "Nova": (0.405, 0.474, INK),
    }.get(name)
    if stripe:
        lo, hi, dye = stripe
        sock = mix(sock, dye, band(y, lo, hi))
    leg = mix(sock, SKIN[name], fade(y, 0.520, 0.527))
    # A short red sock cuff is part of the Ember boot.
    if name == "Ember":
        leg = mix(leg, SKIN[name], fade(y, 0.422, 0.434))
    heel = fade(z, 0.0, -0.128)
    toe = fade(z, 0.183, 0.334)
    rim = collar + 0.059 * toe - 0.026 * heel + 0.014 * fade(sx, 0.078, 0.134)
    if name == "Ember":
        rim += 0.085 * fade(z, 0.090, 0.148) * fade(sx, 0.184, 0.099)
    at_shoe = fade(y, rim + 0.005, rim - 0.005)
    tongue = y - 0.67 * (z - 0.25) + 0.29 * sx**2
    across = fade(z, 0.112, 0.154)
    boot = np.broadcast_to(rgb(base), (len(x), 3))
    if name == "Volt":
        cap = fade(z, 0.346 + 0.58 * sx**2, 0.358 + 0.58 * sx**2)
        boot = mix(boot, GOLD, cap)
    if name == "Nova":
        cap = fade(z, 0.285 + 0.80 * sx**2, 0.296 + 0.80 * sx**2)
        boot = mix(boot, IVORY, cap)
    for centre in (upper, lower):
        if centre is None:
            continue
        # Rounded rectangular patches with a 1-texel antialiasing fringe.
        du = np.maximum(sx - width + 0.030, 0)
        dv = np.maximum(np.abs(tongue - centre) - 0.017, 0)
        dist = np.hypot(du, dv)
        # Model the lip and occluded groove around each fastening.
        fastener = fade(dist, 0.035, 0.028)
        shadow = np.exp(-((dist - 0.033) / 0.010) ** 2)
        leather = mix(boot, trim, fastener)
        local = 1.0 - 0.24 * shadow + 0.05 * fastener
        boot = mix(boot, leather * local[:, None], across)
    if name in ("Volt", "Nova"):
        patch = band(y, rim - 0.085, rim + 0.006) * fade(z, -0.050, -0.128)
        boot = mix(boot, trim, patch)
    midsole = 0.110 + 0.032 * toe + 0.009 * heel
    tread = 0.049 + toe * 0.024 + 0.013 * heel
    if name == "Nova":
        tread += 0.072 * fade(z, 0.36 + 2 * sx**2, 0.375 + 2 * sx**2)
        rubber = mix(INK, SUN, fade(y, 0.039, 0.049))
    boot = mix(boot, WHITE if name == "Frost" else IVORY, fade(y, midsole + 0.004, midsole - 0.004))
    boot = mix(boot, rubber, fade(y, tread + 0.004, tread - 0.004))
    arch = 0.085 * np.exp(-((y - rim) / 0.018) ** 2)
    seam = 0.1 * np.exp(-((y - midsole) / 0.008) ** 2)
    return mix(leg, boot, at_shoe) * (1.0 - arch - seam)[:, None]


def torso(name, x, y, z, arm, sample):
    # Recover the authored insignia from the projected colour separations.
    # This keeps the flame seams, visor-team chevron and star shapes without
    # baking their old shadows into the stadium lighting a second time.
    r, g, b = sample.T
    if name == "Ember":
        diagonal = np.maximum(fade(b, 79, 170) * fade(y, 1.098, 1.137), fade(x, 0.211, 0.192) * fade(y - 0.64 * x, 1.352, 1.373))
        cloth = mix(RED, IVORY, diagonal)
        crest = fade(g - b, 73, 162) * (z > 0.114) * (x < 0.29) * band(y, 1.116, 1.424)
        cloth = mix(cloth, GOLD, crest)
        cloth = mix(INK, cloth, fade(y, 0.835, 0.846))
        neck = fade(y, 1.480 + 1.2 * x**2, 1.493 + 1.2 * x**2)
    if name == "Volt":
        gold = fade(g - b, 48, 139) * fade(g, 65, 145)
        cloth = mix(INK, GOLD, gold)
        neck = fade(y, 1.482 + 1.0 * x**2, 1.493 + 1.0 * x**2)
    if name == "Frost":
        chevron = fade(r, 65, 170) * fade(g, 132, 195)
        shirt = mix(BLUE, WHITE, chevron)
        # Keep the white hem stripe inside the cyan pleats on all sides.
        fold = fade(g, 95, 181) * fade(y, 0.737, 0.781)
        panel = mix(CYAN, WHITE, band(y, 0.800, 0.850))
        skirt = mix(BLUE, panel, fold)
        cloth = mix(skirt, shirt, fade(y, 1.095, 1.112))
        cloth = mix(cloth, CYAN, band(y, 1.060, 1.151))
        neck = fade(y, 1.454 + 0.71 * x, 1.467 + 0.71 * x)
    if name == "Mint":
        v = y - 0.70 * x
        shirt = mix(GREEN, IVORY, band(v, 1.351, 1.438))
        pleat = fade(r, 85, 181)
        skirt = mix(GREEN, (221, 245, 27), pleat)
        cloth = mix(skirt, shirt, fade(y, 1.13, 1.15))
        belt = np.maximum(band(y, 1.082, 1.194), fade(z, 0.302, 0.316) * band(y, 1.052, 1.212))
        cloth = mix(cloth, GOLD, belt)
        neck = fade(v, 1.434, 1.444)
    if name == "Vesper":
        ink = fade(r, 111, 182) * fade(b, 145, 215)
        shirt = mix(VIOLET, ORCHID, ink)
        hem = mix((76, 28, 91), ORCHID, ink * (x > 0.16))
        cloth = mix(hem, shirt, fade(y, 0.831, 0.845))
        button = fade(np.hypot(x, y - 1.376), 0.025, 0.019) * (z > 0.145)
        cloth = mix(cloth, (131, 58, 148), button)
        neck = fade(y, 1.463 + 1.03 * x, 1.474 + 1.03 * x) * (z > 0)
    if name == "Nova":
        star = fade(g - b, 62, 139) * fade(g, 109, 157)
        shirt = mix(IVORY, SUN, star)
        theta = np.arctan2(x * 0.797, np.abs(z))
        ribbon = fade(np.abs(np.sin(5 * theta)), 0.54, 0.63)
        skirt = mix(SUN, IVORY, ribbon * fade(y, 0.754, 0.773))
        cloth = mix(skirt, shirt, fade(y, 1.104, 1.135))
        cloth = mix(cloth, SUN, band(y, 1.051, 1.150))
        neck = fade(y, 1.481 + 1.43 * x**2, 1.491 + 1.43 * x**2)
    # Reuse actual armhole boundaries from the artwork. Interpolated
    # shoulder weights identify the limb, but do not follow jersey piping.
    if name != "Vesper":
        sleeve = {
            "Ember": fade(g, 69, 135) * fade(b, 171, 139),
            "Volt": fade(r, 135, 193) * fade(b, 36, 62),
            "Frost": fade(r, 102, 188) * fade(g - b, 3, 30),
            "Mint": fade(r, 129, 186) * fade(b, 205, 148),
            "Nova": fade(b, 39, 72) * fade(b, 175, 133) * fade(r, 151, 200),
        }[name]
        if name == "Nova":
            sleeve = np.maximum(sleeve, fade(arm, 0.127, 0.203))
            sleeve = np.maximum(sleeve, fade(x, 0.301, 0.317) * fade(y, 1.292, 1.331))
        sleeve *= fade(x, 0.221, 0.260) * fade(y, 1.201, 1.237)
        if name in ("Frost", "Mint"):
            neck *= fade(z, -0.032, 0.032)
        neck = np.maximum(neck, sleeve)
    # The shirt and belt overhang throw a narrow contact shadow. Avoid
    # painting the directional light or highlights into the base colour.
    seam = {"Ember": 0.842, "Volt": 0.876, "Vesper": 0.839,
            "Frost": 1.064, "Mint": 1.081, "Nova": 1.051}[name]
    shadow = np.exp(-((y - seam + 0.006) / 0.021) ** 2)
    # Keep the underskirt fabric distinct from the pleated outer panels.
    if name in ("Frost", "Mint", "Nova"):
        lining = {"Frost": (16, 59, 180), "Mint": (11, 138, 43), "Nova": (232, 150, 8)}[name]
        cloth = mix(lining, cloth, fade(y, 0.714, 0.756))
    return mix(cloth, SKIN[name], neck) * (1.0 - 0.153 * shadow)[:, None]


def armhole(name, colour, fitted):
    """Cut a continuous armhole in the final A pose, clear of the cuffs.

    In the original bind mesh the shoulder collapsed into the side, so an
    influence or silhouette boundary there would zigzag when raising the
    racket. Evaluate the piping and skin in the actual fitted surface.
    """
    sx, y, z = fitted.T
    x = np.abs(sx)
    along = (x - 0.392) * 0.724 - (y - 1.40) * 0.690
    centre = 0.310 + 0.068 * (1.35 - y) + 0.068 * fade(y, 1.257, 1.137)
    side = x - centre
    if name == "Vesper":
        # The polo sleeve extends below the armpit. Its band runs across
        # the arm in local space, not along the interpolated arm weight.
        region = fade(x, 0.337, 0.409) * fade(along, 0.383, 0.338)
        upper = mix(VIOLET, ORCHID, fade(along, 0.121, 0.133))
        sleeve = mix(upper, SKIN[name], fade(along, 0.237, 0.248))
        return mix(colour, sleeve, region)
    # Keep the artwork in the centre of the garment. Only the piping
    # itself and the narrow edge of the sleeve require re-registration.
    base = {
        "Ember": RED, "Volt": GOLD, "Frost": BLUE, "Mint": GREEN, "Nova": SUN,
    }[name]
    if name == "Frost":
        edge = mix(BLUE, WHITE, band(y - 0.461 * x, 1.276, 1.376))
    else:
        edge = np.broadcast_to(rgb(base), colour.shape)
    inside = fade(side, -0.071, -0.064)
    if name == "Frost":
        inside = fade(x + fade(y, 1.506, 1.427), 0.125, 0.23)
        neck = fade(y - 0.71 * x, 1.454, 1.467) * fade(z, -0.032, 0.032)
        edge = mix(edge, SKIN[name], neck)
    elif name == "Ember":
        # Reconstruct a continuous bib around the original flame stamp.
        diagonal = fade(y - sx * 0.622 * np.sign(z), 1.319, 1.326)
        bib = mix(RED, IVORY, diagonal)
        panel = fade(side, -0.061, -0.055)
        edge = mix(bib, RED, panel)
        neck = fade(y - 1.2 * x**2, 1.48, 1.493)
        edge = mix(edge, SKIN[name], neck)
        crest = fade(colour[:, 1] - colour[:, 2], 72, 125)
        inside = 1.0 - crest
    skin = fade(side, -0.008, 0.008)
    sleeve = mix(edge, SKIN[name], skin)
    sleeve *= (1.0 - 0.078 * np.exp(-(side / 0.014) ** 2))[:, None]
    # At the underarm the arm and torso are separate surfaces. The lower
    # fade must not leave a patch of shoulder dye on the shirt side seam.
    under = fade(y + 0.43 * np.maximum(side, 0), 1.122, 1.178)
    region = inside * under * fade(along, 0.358, 0.305)
    return mix(colour, sleeve, region)


def material(name, point, source, fitted=None):
    x, y, z, arm = point.T
    x = np.abs(x)
    # Separate even the almost touching cuffs, hips, skirt and thighs by
    # bone influence on the unmodified rig. Split UV islands stay aligned.
    hand = arm >= (0.5 if name == "Vesper" else 0.46)
    leg_cut = {
        "Ember": 0.582, "Volt": 0.595, "Frost": 0.646,
        "Mint": 0.642, "Vesper": 0.565, "Nova": 0.647,
    }[name]
    if fitted is None:
        hem = y - leg_cut - np.abs(x - 0.118) * 0.116
    else:
        fx, fy, fz = fitted.T
        # Evaluate one smooth hem on the outside and underside of each
        # thigh. A continuous scalar field avoids splits at the inseam.
        hem = fy - leg_cut - 0.118 * (np.abs(fx) - 0.195) ** 2
        if name in ("Ember", "Volt", "Vesper"):
            hem += 0.008
    limb = (hem < 0.006) & ~hand
    shirt = ~hand & (hem > -0.006)
    colour = np.zeros_like(source)
    if hand.any():
        colour[hand] = arms(name, y[hand])
    if limb.any():
        colour[limb] = legs(name, x[limb], y[limb], z[limb])
    if shirt.any():
        cells = torso(name, x[shirt], y[shirt], z[shirt], arm[shirt], source[shirt])
        colour[shirt] = mix(colour[shirt], cells, fade(hem[shirt], -0.006, 0.006))
    if fitted is not None:
        upper = fitted[:, 1] > 1.04
        colour[upper] = armhole(name, colour[upper], fitted[upper])
    colour *= (1.0 - 0.12 * np.exp(-((hem + 0.012) / 0.039) ** 2) * ~hand)[:, None]
    return np.clip(colour + 0.5, 0, 255).astype(np.uint8)


def bake(path, output, fitted=None):
    name = path.stem.removesuffix("Human")
    if name not in SKIN or output.suffix.lower() != ".png":
        raise ValueError("Expected a named human athlete and separate PNG destination")
    doc, buf = glb["read_glb"](path)
    prim = next(p for m in doc["meshes"] for p in m["primitives"] if "JOINTS_0" in p["attributes"])
    attrs = {key: glb["attribute"](doc, buf, index) for key, index in prim["attributes"].items()}
    f = glb["attribute"](doc, buf, prim["indices"]).reshape(-1, 3)
    names = [doc["nodes"][i]["name"] for i in doc["skins"][0]["joints"]]

    def weight(prefix):
        joints = [i for i, name in enumerate(names) if name.startswith(prefix)]
        return (np.isin(attrs["JOINTS_0"], joints) * attrs["WEIGHTS_0"]).sum(axis=1)

    view = doc["bufferViews"][doc["images"][0]["bufferView"]]
    start = view.get("byteOffset", 0)
    source = np.asarray(Image.open(io.BytesIO(buf[start:start + view["byteLength"]])).convert("RGB"))
    if source.shape != (SIZE, SIZE, 3):
        raise ValueError("Expected a 2048-square albedo")
    colour = source.copy()
    head = weight(("Head", "Eye", "Ear"))
    arms = weight(("Arm", "Elbow", "Wrist"))
    fields = np.column_stack((attrs["POSITION"], arms, head)).astype(np.float32)
    if fitted is not None:
        rig, data = glb["read_glb"](fitted)
        mesh = next(p for m in rig["meshes"] for p in m["primitives"] if "JOINTS_0" in p["attributes"])
        coords = glb["attribute"](rig, data, mesh["attributes"]["POSITION"])
        uv2 = glb["attribute"](rig, data, mesh["attributes"]["TEXCOORD_0"])
        if not np.array_equal(uv2, attrs["TEXCOORD_0"]) or not np.isfinite(coords).all():
            raise ValueError("Fitted A-pose must preserve UV and vertex order")
        fields = np.column_stack((fields, coords)).astype(np.float32)
    uv = attrs["TEXCOORD_0"] * SIZE - 0.5
    occupied = np.zeros((SIZE, SIZE), bool)
    count = 0
    for x, y, ids, bary in projection["fragments"](uv, f, SIZE):
        samples = np.einsum("ij,ijk->ik", bary, fields[ids])
        body = samples[:, 4] < 0.5
        xx, yy = x[body], y[body]
        occupied[y, x] = True
        if len(xx):
            target = samples[body, 5:] if fitted is not None else None
            colour[yy, xx] = material(name, samples[body, :4], source[yy, xx].astype(np.float32), target)
            count += len(xx)
    projection["nearest"](occupied, colour)
    output.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(colour).save(output, compress_level=5)
    print(f"{name}: {count} body texels, {output.stat().st_size} bytes", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--fitted", type=Path, help="Optional corrected A-pose with the same UVs")
    args = parser.parse_args()
    bake(args.model, args.output, args.fitted)

