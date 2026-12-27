"""Bind a chibi tennis player's Hunyuan3D A-pose to the matching mascot.

python tools/skin-human.py shape.glb bound.glb --rig TennisV8/models/Ember.glb --projection

Requires numpy and Pillow. The mesh should be one player, no racket, +Y up,
+Z facing the camera. --projection preserves the aligned, undeformed A-pose
in bound.npy alongside the intermediate GLB for the turnaround texture pass.
--sheet is only for reproducing the original V-neck Ember vertex colours.
The matching game GLB supplies the bind matrices, racket and 23 animations.
"""
import argparse
import hashlib
import heapq
import json
import struct
from pathlib import Path

import numpy as np
from PIL import Image


ROOT = Path(__file__).resolve().parents[1]
DTYPE = {5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}
SIZE = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}
STROKES = {'Drive', 'Backhand', 'Serve', 'Volley', 'Smash', 'Dive', 'Jump', 'Land', 'Block'}
RIG = {'Base', 'Pelvis', 'Spine', 'Chest', 'Head', 'Racket', 'Tail', 'TailMid', 'TailTip'}
RIG.update(part + suffix for suffix in 'RL' for part in
           ('Eye', 'Ear', 'EarTip', 'Arm', 'Elbow', 'Wrist', 'Hip', 'Knee', 'Shoe'))


def read_glb(path):
    data = path.read_bytes()
    magic, version, length, n, kind = struct.unpack_from('<4sIII4s', data)
    if (magic, version, length, kind) != (b'glTF', 2, len(data), b'JSON'):
        raise ValueError(f'Expected binary glTF 2.0: {path}')
    obj = json.loads(data[20:20+n])
    size, kind = struct.unpack_from('<I4s', data, 20+n)
    if kind != b'BIN\0' or len(obj['buffers']) != 1:
        raise ValueError('Use one embedded binary buffer.')
    return obj, data[28+n:28+n+size]


def attribute(doc, buf, index):
    src = doc['accessors'][index]
    view = doc['bufferViews'][src['bufferView']]
    dtype, cols = np.dtype(DTYPE[src['componentType']]), SIZE[src['type']]
    a = np.ndarray((src['count'], cols), buffer=buf, dtype=dtype,
                   offset=view.get('byteOffset', 0) + src.get('byteOffset', 0),
                   strides=(view.get('byteStride', dtype.itemsize * cols), dtype.itemsize))
    if src.get('normalized') and dtype.kind in ('u', 'i'):
        return a / np.iinfo(dtype).max
    return a


def strip_animal_texture(doc, prim):
    # The current mascot exporter embeds an atlas. The human uses vertex
    # colours, so drop both the old UV stream and the mascot's albedo.
    uv = prim['attributes'].pop('TEXCOORD_0', None)
    if uv is None:
        return
    doc['materials'][prim['material']]['pbrMetallicRoughness'].pop('baseColorTexture', None)
    discard = {doc['accessors'][uv]['bufferView']}
    for img in doc.pop('images', []):
        if 'bufferView' in img:
            discard.add(img['bufferView'])
    doc.pop('textures', None)
    doc.pop('samplers', None)
    views = [i for i in range(len(doc['bufferViews'])) if i not in discard]
    remap = {v: i for i, v in enumerate(views)}
    doc['bufferViews'] = [doc['bufferViews'][i] for i in views]
    del doc['accessors'][uv]
    for acc in doc['accessors']:
        acc['bufferView'] = remap[acc['bufferView']]
    for mesh in doc['meshes']:
        for p in mesh['primitives']:
            for key, i in p['attributes'].items():
                p['attributes'][key] = i - (i > uv)
            if 'indices' in p and p['indices'] > uv:
                p['indices'] -= 1
    for skin in doc['skins']:
        if skin['inverseBindMatrices'] > uv:
            skin['inverseBindMatrices'] -= 1
    for clip in doc['animations']:
        for sampler in clip['samplers']:
            for key in ('input', 'output'):
                if sampler[key] > uv:
                    sampler[key] -= 1


def save_glb(path, doc, buf, edits):
    # GLTFExporter gives each attribute a dedicated view. Repack the binary
    # chunk so the original animal mesh consumes no space in the new file.
    views = doc['bufferViews']
    replace = {}
    for index, (array, component) in edits.items():
        acc = doc['accessors'][index]
        array = np.ascontiguousarray(array, dtype=DTYPE[component]).reshape(-1, SIZE[acc['type']])
        replace[acc['bufferView']] = array.tobytes()
        views[acc['bufferView']].pop('byteStride', None)
        acc.pop('normalized', None)
        acc.update(count=len(array), componentType=component, byteOffset=0,
                   min=array.min(axis=0).tolist(), max=array.max(axis=0).tolist())
    binary = bytearray()
    for k, view in enumerate(views):
        off = view.get('byteOffset', 0)
        chunk = replace.get(k, buf[off:off+view['byteLength']])
        view.update(byteOffset=len(binary), byteLength=len(chunk))
        binary.extend(chunk)
        binary.extend(bytes(-len(binary) % 4))
    doc['buffers'][0]['byteLength'] = len(binary)
    meta = json.dumps(doc, ensure_ascii=False, separators=(',', ':')).encode()
    meta += b' ' * (-len(meta) % 4)
    header = struct.pack('<4sIII4s', b'glTF', 2, 28 + len(meta) + len(binary), len(meta), b'JSON')
    path.write_bytes(header + meta + struct.pack('<I4s', len(binary), b'BIN\0') + binary)


def mesh_instances(doc):
    """Resolve Y-up glTF transforms, including wrapper nodes from exporters."""
    def local(node):
        if 'matrix' in node:
            return np.asarray(node['matrix'], dtype=float).reshape(4, 4).T
        m = np.eye(4)
        if 'rotation' in node:
            x, y, z, w = node['rotation']
            m[:3,:3] = [[1-2*(y*y+z*z), 2*(x*y-z*w), 2*(x*z+y*w)],
                         [2*(x*y+z*w), 1-2*(x*x+z*z), 2*(y*z-x*w)],
                         [2*(x*z-y*w), 2*(y*z+x*w), 1-2*(x*x+y*y)]]
        m[:3,:3] *= node.get('scale', 1.)
        m[:3,3] = node.get('translation', 0.)
        return m

    def visit(i, parent):
        node = doc['nodes'][i]
        transform = parent @ local(node)
        if 'skin' in node:
            raise ValueError('Use the unrigged A-pose without a racket.')
        if 'mesh' in node:
            yield doc['meshes'][node['mesh']], transform
        for child in node.get('children', []):
            yield from visit(child, transform)

    for i in doc['scenes'][doc.get('scene', 0)]['nodes']:
        yield from visit(i, np.eye(4))


def shape(path, yaw):
    doc, buf = read_glb(path)
    pos, tri, colours = [], [], []
    start = 0
    for mesh, matrix in mesh_instances(doc):
        for prim in mesh['primitives']:
            if prim.get('mode', 4) != 4:
                raise ValueError('Triangulate before binding.')
            attrs = prim['attributes']
            xyz = attribute(doc, buf, attrs['POSITION']).astype(float)
            xyz = xyz @ matrix[:3, :3].T + matrix[:3, 3]
            pbr = doc['materials'][prim['material']].get('pbrMetallicRoughness', {}) if 'material' in prim else {}
            rgb = np.ones_like(xyz) * pbr.get('baseColorFactor', [1, 1, 1, 1])[:3]
            if 'COLOR_0' in attrs:
                rgb *= attribute(doc, buf, attrs['COLOR_0'])[:, :3]
            indices = attribute(doc, buf, prim['indices']).astype(int).ravel() if 'indices' in prim else np.arange(len(xyz))
            pos.append(xyz)
            if indices.min() < 0 or indices.max() >= len(xyz):
                raise ValueError('A-pose index outside vertex range.')
            triangles = indices.reshape(-1, 3)
            if np.linalg.det(matrix[:3,:3]) < 0:
                triangles = triangles[:, ::-1]
            tri.append(triangles + start)
            colours.append(rgb)
            start += len(xyz)
    if not pos:
        raise ValueError('Missing source mesh.')
    p = np.vstack(pos)
    f = np.vstack(tri)
    keep, remap = np.unique(f.ravel(), return_inverse=True)
    p, f, colour = p[keep], remap.reshape(-1, 3), np.vstack(colours)[keep]
    # The source UVs are not used. Weld coincident seam vertices before
    # painting weights so that seams cannot tear when a joint bends.
    _, first, weld = np.unique(p, axis=0, return_index=True, return_inverse=True)
    if len(first) < len(p):
        p, colour, f = p[first], colour[first], weld.ravel()[f]
        f = f[(f[:,0] != f[:,1]) & (f[:,1] != f[:,2]) & (f[:,2] != f[:,0])]
    c, s = np.cos(np.deg2rad(yaw)), np.sin(np.deg2rad(yaw))
    p[:, [0, 2]] = p[:, [0, 2]] @ [[c, -s], [s, c]]
    if not np.isfinite(p).all() or np.ptp(p[:, 1]) < 1e-7:
        raise ValueError('Invalid source positions.')
    # A generated display plinth may be fused to both soles. In that
    # case it is part of the same component and would be skinned as feet.
    height = np.ptp(p[:, 1])
    base = p[p[:, 1] < p[:, 1].min() + height*.03]
    if len(base) > .2*len(p) and np.ptp(base[:, [0, 2]], axis=0).max() > .8*height:
        raise ValueError('Platform fused to the soles. Regenerate a freestanding figure before binding.')
    # Reflections from intermediate coordinate-system conversions sometimes
    # invert all faces without changing winding in the GLB.
    a, b, c = (p[f] - p.mean(axis=0)).transpose(1, 0, 2)
    if np.einsum('ij,ij->', a, np.cross(b, c)) < 0:
        f = f[:, ::-1]
    return p, f, colour


def fade(x, a, b):
    t = np.clip((x-a)/(b-a), 0., 1.)
    return t*t*(3.-2.*t)


def normals(p, f):
    a, b, c = p[f].transpose(1, 0, 2)
    face = np.cross(b-a, c-a)
    n = np.zeros_like(p)
    for col in f.T:
        np.add.at(n, col, face)
    lengths = np.linalg.norm(n, axis=1)
    n[lengths < 1e-12] = (0, 1, 0)
    return n / np.linalg.norm(n, axis=1)[:, None]


def subdivisions(p, f, rgb):
    # Refine colour boundaries on the existing surface only. Each edge is
    # split on both incident triangles, including the edge of the detail area.
    for _ in range(3):
        pairs = np.sort(f[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2), axis=1)
        edges, remap = np.unique(pairs, axis=0, return_inverse=True)
        a, b = edges.T
        mid = (p[a] + p[b]) * .5
        x, y, z = mid.T
        face = (z > 42) & (abs(x) < 100) & (y > 212) & (y < 369)
        chest = (z > 20) & (abs(x) < 110) & (y > 397) & (y < 540)
        span = np.linalg.norm(p[a]-p[b], axis=1)
        facial_marks = ((abs(x) > 16) & (y > 222) & (y < 331)) | ((abs(x) < 51) & (y > 330))
        sleeve = (abs(x) > 75) & (abs(x) < 177) & (y > 440) & (y < 569)
        shorts = (abs(x) < 137) & (y > 598) & (y < 709)
        seam = (span > 18.) & (sleeve | shorts)
        split = (face & facial_marks & (span > 7.1)) | (chest & (span > 12.5)) | seam
        if not split.any():
            break
        ids = np.where(split, len(p)-1 + split.cumsum(), -1)[remap.reshape(-1, 3)]
        rgb = np.vstack([rgb, (rgb[a[split]] + rgb[b[split]])*.5])
        p = np.vstack([p, mid[split]])
        counts = (ids >= 0).sum(axis=1)
        parts = [f[counts == 0], ids[counts == 3]]
        for i in range(3):
            u, v, w = np.roll(f, -i, axis=1).T
            m, n, k = np.roll(ids, -i, axis=1).T
            one = (counts == 1) & (m >= 0)
            two = (counts == 2) & (m >= 0) & (n >= 0)
            for mask, triangle in [(one, (u,m,w)), (one, (m,v,w)),
                                   (two, (m,v,n)), (two, (u,m,n)), (two, (u,n,w)),
                                   (counts == 3, (u,m,k))]:
                parts.append(np.column_stack(triangle)[mask])
        f = np.vstack(parts)
    return p, f, rgb


def extent(x, y, rows, window=8, domain=None):
    """Smooth silhouette section extents; missing sections interpolate."""
    lo, hi, valid = [], [], []
    for level in rows:
        use = np.abs(y - level) <= window
        if domain is not None:
            use &= domain
        if use.sum() < 4:
            continue
        valid.append(level)
        low, high = np.percentile(x[use], [1, 99])
        lo.append(low)
        hi.append(high)
    if len(valid) < 2:
        raise ValueError('A-pose landmark is missing; check mesh orientation.')
    return np.interp(y, valid, lo), np.interp(y, valid, hi)


def calibrate(p, neck_at=None):
    # Work in reference pixels until the final bind-space conversion.
    p = (p - p.min(axis=0)) * (861. / np.ptp(p[:, 1]))
    p[:, 1] = 874. - p[:, 1]
    x, y, z = p.T
    # A single offset for the whole body. Centre on both shoes, not the
    # extremities of a swept crest, visor or ponytail.
    feet = y > 740
    x -= np.mean(np.percentile(x[feet], [.5, 99.5]))
    trunk = (y > 505) & (y < 636) & (abs(x) < 61)
    if trunk.sum() < 12:
        raise ValueError('Expected an upright, centred torso; check the source axes.')
    z -= np.mean(np.percentile(z[trunk], [1, 99]))
    if neck_at is not None:
        neck = 13 + 861 * neck_at
    else:
        # Score the narrowest section from the front. Exclude hanging
        # back hair when measuring the shoulder-to-chin transition.
        levels = np.arange(278., 535., 3.)
        widths = []
        for level in levels:
            use = (abs(y-level) <= 9.) & (z > -72)
            if use.sum() < 8:
                widths.append(np.inf)
                continue
            width = np.diff(np.percentile(x[use], [4, 96]))[0]
            widths.append(width + .11 * abs(440-level))
        if not np.isfinite(widths).any():
            raise ValueError('Could not locate the neck. Specify --neck as a fraction of height from the top.')
        neck = levels[np.argmin(widths)]
    # Coordinates in this frame keep the reference landmarks independent
    # of the hairstyle's height. Never use this warp for texture projection.
    y[:] = np.interp(y, [13., neck, 874.], [13., 405., 874.])
    return p


def graph_distances(p, f, seeds):
    """Shortest surface paths from all seed vertices simultaneously."""
    links = [[] for _ in p]
    pairs = np.sort(f[:, [[0, 1], [1, 2], [2, 0]]].reshape(-1, 2), axis=1)
    edges = np.unique(pairs, axis=0)
    lengths = np.linalg.norm(p[edges[:, 0]] - p[edges[:, 1]], axis=1)
    for (a, b), length in zip(edges.tolist(), lengths.tolist()):
        links[a].append((b, length))
        links[b].append((a, length))
    result = []
    for seed in seeds:
        queue = [(0., i) for i in np.flatnonzero(seed).tolist()]
        if not queue:
            raise ValueError('No accessible landmark on the A-pose surface.')
        distance = np.where(seed, 0., np.inf).tolist()
        while queue:
            dist, i = heapq.heappop(queue)
            if dist > distance[i]:
                continue
            for j, length in links[i]:
                next_dist = dist + length
                if next_dist < distance[j]:
                    distance[j] = next_dist
                    heapq.heappush(queue, (next_dist, j))
        result.append(np.asarray(distance))
    return result


def brush(p, f, arm, t):
    """Separate hands from hips and the ends of long hair from the arms.

    A front silhouette alone cannot tell these apart. Limits on *surface*
    distance propagate shoulder blends around the back and through short
    sleeves while leaving the outer arm and shirt sides independent.
    """
    x, y, z = p.T
    scan = (y > 440) & (y < 690) & (abs(z) < 94)
    spans = [np.percentile(abs(x[scan & (sign*x > 0)]), 99.5) for sign in (-1, 1)]
    span = np.where(x < 0, spans[0], spans[1])
    # Seed only the *outer* fist. A flared tennis skirt can be as wide
    # as a player's elbows and would otherwise be pulled into the wrists.
    hand = scan & (abs(x) > span*.775) & (t > .4) & (y > 460)
    core = ((y > 424) & (abs(x) < 62) & (z > -76)) | (y > 721)
    head = y < 377
    dh, dc, df = graph_distances(p, f, [hand, core, head])
    # Some reconstructions separate the head or even individual cuffs.
    # The arm/trunk boundary stays valid if the head is a different island.
    connected = np.isfinite(dh) & np.isfinite(dc)
    hair = np.isfinite(df) & (y > 398)
    dh, dc, df = (np.where(np.isfinite(a), a, 1.e6) for a in (dh, dc, df))
    edge = np.minimum(dc, df + 29.) - dh + .274*span
    painted = fade(edge, -48, 48)
    # Keep the top of the shoulder soft, then trust the armpit edge cut.
    blend = np.where(connected, .52 + .48 * fade(y, 448, 503), 0.)
    arm += (painted - arm) * blend
    arm *= fade(y, 404, 444)
    neck = fade(y, 422, 398)
    by_scalp = fade(np.minimum(dc, dh)-df, -7, 49)
    neck[hair] = np.maximum(neck[hair], by_scalp[hair]*fade(z[hair], -32, -73))
    arm *= 1 - neck
    return arm.clip(0., 1.), neck


def limbs(p):
    """Find sleeve axes and fist centres separately on each side."""
    x, y, z = p.T
    arm = np.zeros(len(p))
    length = np.zeros(len(p))
    lateral = np.zeros(len(p))
    depth = np.zeros(len(p))
    for sign in [-1, 1]:
        side = sign*x
        arm_zone = (y > 425) & (y < 700) & (side > 132) & (abs(z) < 98)
        if arm_zone.sum() < 20:
            raise ValueError('Expected a clear A pose with both arms away from the torso.')
        # Detect the shirt edge across the clear space under each arm.
        edges = []
        for level in range(494, 595, 9):
            adjacent = (abs(y-level) < 10) & (side > 0) & (abs(z) < 91)
            row = np.sort(side[adjacent])
            if len(row) < 12:
                continue
            gaps = np.diff(row)
            valid = (row[:-1] > 53) & (row[:-1] < 146) & (row[1:] < 235)
            k = np.argmax(gaps * valid)
            if gaps[k] > 17 and valid[k]:
                edges.append(row[k])
        pivot_x = np.clip(np.median(edges) - 6., 72., 114.) if edges else 97.
        pivot_y = 450.
        dx, dy = side-pivot_x, y-pivot_y
        angle = .72
        for _ in range(3):
            a, b = np.sin(angle), np.cos(angle)
            u, v = dx*a+dy*b, dx*b-dy*a
            shaft = arm_zone & (u > 86) & (abs(v) < 86)
            if shaft.sum() < 10:
                raise ValueError('Could not separate a hand; check front-facing rotation.')
            arm_end = np.percentile(u[shaft], 99.7)
            palm = shaft & (u > arm_end-80)
            offset = np.mean(np.percentile(v[palm], [2, 98]))
            angle += np.arctan2(offset, arm_end-42)
        # Place the wrist joint in the centre of the mitten, not at the
        # end of the sleeve. Both palms need a stable grip during IK.
        palm_width = np.diff(np.percentile(v[palm], [2, 98]))[0]
        L = arm_end - np.clip(.49 * palm_width, 27., 56.)
        length[side > 0] = (u/L)[side > 0]
        lateral[side > 0] = v[side > 0]
        zlo, zhi = extent(z, u, np.arange(45, L+24, 15), 15, arm_zone & (abs(v) < 56))
        depth[side > 0] = (z-(zlo+zhi)*.5)[side > 0]
        # A strip through the armpit blends upper arm and shoulder. Below
        # the sleeve the hand is completely independent of hips and spine.
        edge = pivot_x + np.interp(y, [408, 453, 485, 525, 540, 610], [19, 3, 2, 5, 9, 52])
        width = np.interp(y, [408, 457, 494, 530, 542], [39, 43, 26, 9, 10])
        arm += fade(side-edge, -width, width)*fade(y, 398, 438)*fade(y, 704, 672)*fade(abs(z), 113, 83)
    return arm, length, lateral, depth


def deform(p, f, names):
    x, y, z = p.T
    arm, t, lateral, depth = limbs(p)
    arm, neck = brush(p, f, arm, t)
    ax = abs(x)
    side = np.sign(x)
    # A skirt can be close to the initial hand-axis estimate. Once both
    # surfaces have been separated, fit the final axis through the actual
    # centre of each fist. Ease the correction all the way to the shoulder.
    for d in (-1, 1):
        palm = (x*d > 0) & (arm > .97) & (t > .845)
        if palm.sum() < 10:
            raise ValueError('Could not locate a fist clear of the torso.')
        offset = np.mean(np.percentile(lateral[palm], [1, 99]))
        if abs(offset) > 4.:
            lateral[x*d > 0] -= offset*np.clip(t[x*d > 0], 0., 1.)
    # Bring both legs directly under the hip sockets in the bind pose.
    hip = fade(y, 602, 692)
    feet = fade(y, 730, 807)
    head = neck
    torso = np.column_stack((
        x * .00375,
        np.interp(y, [13, 405, 453, 590, 630, 722, 811, 874],
                  [3.10, 1.56, 1.40, .912, .77, .46, .16, 0]),
        z * .00372))
    mid = (y > 248) & (y < 347)
    face_x = np.clip(np.mean(np.percentile(x[mid], [1, 99])), -10., 10.)
    face_z = np.clip(np.mean(np.percentile(z[mid], [1, 99])), -13., 13.)
    torso[:, 0] += head*((x-face_x)*.00389 - torso[:, 0])
    torso[:, 2] += head*((z-face_z)*.00389 - torso[:, 2])
    for d in (-1, 1):
        leg = (d*x > 0) & (arm < .1) & (y > 630)
        shoe = leg & (y > 774)
        left, right = np.percentile(ax[shoe], [.5, 99.5])
        foot_x = .5*(left + right)
        ankle_x = np.mean(np.percentile(ax[leg & (y > 695) & (y < 750)], [1, 99]))
        shin_x = np.interp(y, [630, 721, 790], [58, ankle_x, foot_x])
        z0 = np.mean(np.percentile(z[leg & (y > 688) & (y < 750)], [1, 99]))
        zlo, zhi = np.percentile(z[shoe], [.2, 99.8])
        # The bulky court shoes have an overhanging toe. Preserve their
        # shape rather than projecting toe vertices onto the mascot sole.
        # Shift the sole out slightly to retain a gap between the two feet.
        half_width = np.clip((right-left)*.00156, .183, .224)
        toe = np.clip((zhi-zlo)*.00308, .45, .564)
        heel = -.155 + toe*(z-zlo)/max(zhi-zlo, 1.)
        leg_x = d*(.195 + (ax-shin_x)*.00315)
        shoe_x = d*(half_width + .022 + half_width*(ax-foot_x)/max((right-left)/2, 1.))
        leg_x += feet*(shoe_x-leg_x)
        leg_z = (z-z0)*.00306*(1-feet) + feet*heel
        torso[leg, 0] += (hip*(leg_x-torso[:, 0]))[leg]
        torso[leg, 2] += (hip*(leg_z-torso[:, 2]))[leg]
        bottom = np.min(torso[shoe, 1])
        torso[leg, 1] -= bottom*feet[leg]
        # A shallow rounded tread keeps the lowest vertex near the ankle
        # during rolls. The runtime samples actual shoe vertices for support.
        local = torso[shoe] - [d*.195, 0., .068]
        floor = .014*(local[:,0]/.2)**2 + .029*(local[:,2]/.312)**2
        torso[shoe,1] = np.maximum(torso[shoe,1], floor)
        torso[shoe,1] -= torso[shoe,1].min()
    # Racket pivot is at the palm. A rigidly weighted fist keeps the knuckles
    # wrapped around its grip, even under the wrist twist of the live IK pass.
    arms = np.column_stack((side*(.392+.00332*lateral), 1.40-.86*t, depth*.00325))
    # Do not apply the arm-length correction to the mitten as well. Shape
    # it around the fixed grip pivot and leave the proximal wristband intact.
    for d in (-1, 1):
        hand = (x*d > 0) & (arm > .97) & (arms[:,1] < .674)
        palm = arms[hand] - [d*.392, .54, 0.]
        radii = np.diff(np.percentile(palm[:,[0,2]], [1,99], axis=0), axis=0)[0]/2
        radius = np.clip(radii.mean(), .136, .164)
        extent = -palm[:,1].min()
        if extent < .04 or radii.min() < .025:
            raise ValueError('Missing fingertip or degenerate wrist cross-section.')
        feather = fade(palm[:,1], .134, .02)[:,None]
        factor = np.array([radius/radii[0], radius/extent, radius/radii[1]])
        arms[hand] += feather*palm*(factor - 1.)
    bind = torso + arm[:, None]*(arms-torso)

    W = np.zeros((len(p), len(names)))
    def weight(name, values):
        W[:, names.index(name)] = values

    # Weight the neck, chest, spine and pelvis in a nested partition;
    # hair behind the shoulders must never receive negative torso weight.
    chest = fade(y, 544, 453)
    spine = fade(y, 612, 543)
    leg = fade(y, 599, 682)
    # The middle of the pleated skirt follows the pelvis. Let the hem
    # pick up each thigh gradually instead of pulling a centre seam
    # apart when the airborne leg moves in the opposite direction.
    waist = (arm < .1) & (abs(y-543) < 13)
    hem = (arm < .1) & (abs(y-632) < 16)
    skirt = (waist.any() and hem.any() and
             np.percentile(ax[hem], 98) > np.percentile(ax[waist], 98)*1.28)
    if skirt:
        leg *= 1. - fade(y, 699, 656)*(.53 + .37*fade(ax, 80, 22))
    knee = fade(y, 684, 752)
    ankle = fade(y, 722, 773)
    # A small secondary motion on hair tips only. Keep brows and the
    # sweatband attached to the rigid part of the head throughout a swing.
    tuft = .09*fade(y, 115, 28)*fade(abs(x), 0, 44)
    body = 1-arm
    weight('Head', body*neck*(1-tuft))
    trunk = body*(1-neck)
    weight('Chest', trunk*chest)
    weight('Spine', trunk*(spine-chest))
    weight('Pelvis', trunk*(1-spine)*(1-leg))
    elbow, wrist = fade(t, .318, .655), fade(t, .695, .868)
    for d, suffix in [(-1, 'R'), (1, 'L')]:
        half = x*d >= 0 if d == 1 else x*d > 0
        a = arm*half
        if skirt:
            seam = .001 + 44.*fade(y, 694, 660)
            half_leg = fade(d*x, -seam, seam)
        else:
            half_leg = half
        l = trunk*(1-spine)*leg*half_leg
        weight('EarTip'+suffix, body*neck*tuft*half)
        weight('Arm'+suffix, a*(1-elbow))
        weight('Elbow'+suffix, a*(elbow-wrist))
        weight('Wrist'+suffix, a*wrist)
        weight('Hip'+suffix, l*(1-knee))
        weight('Knee'+suffix, l*knee*(1-ankle))
        weight('Shoe'+suffix, l*knee*ankle)
    # Smooth weights on mesh edges only, avoiding exchanges between a close
    # hand and the torso and between the two sides of the shorts.
    i, j = f.ravel(), np.roll(f, 1, axis=1).ravel()
    degree = np.bincount(i, minlength=len(W))[:, None].clip(min=1)
    for _ in range(2):
        nearby = np.zeros_like(W)
        np.add.at(nearby, i, W[j])
        W = .72*W + .28*nearby/degree
    joints = np.argsort(-W, axis=1)[:, :4]
    w = np.take_along_axis(W, joints, axis=1)
    w /= w.sum(axis=1, keepdims=True)
    if not np.isfinite(bind).all() or not np.isfinite(w).all() or w.min() < 0:
        raise ValueError('Invalid deformation.')
    return bind, joints, w


def sample_sheet(p, sheet):
    """Project the supplied front/left/back renders in their original A pose.

    Use a common lighting-neutral palette so the joins do not imprint the
    turnaround's cast shadows onto the lit runtime mesh.
    """
    x, y, z = p.T
    source = np.asarray(Image.open(sheet).convert('RGB'))
    h, w = source.shape[:2]
    arm, t, lateral, _ = limbs(p)
    head = y < 406
    ax = abs(x)
    half = np.sign(x)
    facing = (y > 234) & (y < 406)
    face_x = np.mean(np.percentile(x[facing], [1, 99]))
    face_z = np.mean(np.percentile(z[facing], [1, 99]))
    depth = z-np.where(head, face_z, 0)
    # Register the silhouette independently for the trunk, each sleeve and
    # each leg. This keeps colour boundaries from drifting onto the armpits.
    hx0, hx1 = extent(x, y, np.arange(18, 404, 6), 8, head)
    hz0, hz1 = extent(z, y, np.arange(18, 404, 6), 8, head)
    face_w = np.mean((hx1-hx0)[(y > 276) & (y < 338)])
    face = (x-face_x)*(329./face_w)
    nose_zone = (abs(face) < 111) & (depth > 55) & (y > 211) & (y < 375)
    tx = np.clip((x-hx0) / np.maximum(hx1-hx0, 1.), .04, .96)
    tz = np.clip((hz1-z) / np.maximum(hz1-hz0, 1.), .04, .96)
    norm_x = x.copy()
    trunk = (arm < .37) & (y > 412) & (y < 613)
    _, width = extent(ax, y, np.arange(428, 607, 11), 10, trunk)
    target = np.interp(y, [405, 453, 525, 590], [76, 103, 91, 100])
    norm_x[trunk] = (x*target / np.maximum(width, 20.))[trunk]
    sleeve = (arm >= .37) & (y > 422)
    # The forearm stripe wraps around the entire limb, so register local
    # axes on the sheet, not just screen coordinates.
    norm_y = y.copy()
    norm_x[sleeve] = (half*(101+131*t+.75*lateral))[sleeve]
    norm_y[sleeve] = (453+152*t-.655*lateral)[sleeve]
    for sign in (-1, 1):
        leg = (sign*x > 0) & (arm < .2) & (y > 616)
        inner, outer = extent(ax, y, np.arange(625, 872, 8), 10, leg)
        outer_ref = np.interp(y, [615, 668, 691, 738, 776, 812, 862], [107,119,106,129,137,181,186])
        inner_ref = np.interp(y, [615, 655, 681, 735, 787, 862], [0,4,9,37,36,30])
        uv = np.clip((ax-inner)/np.maximum(outer-inner, 3.), .06, .94)
        norm_x[leg] = (sign*(inner_ref+(outer_ref-inner_ref)*uv))[leg]
    sy = np.clip(np.rint(norm_y*h/887.).astype(int), 0, h-1)
    # Derive true per-row image bounds from the white background. This is
    # used only for sampling the source; no intermediate images are created.
    def sample(u):
        col = np.clip(np.rint(u*w/1774.).astype(int), 0, w-1)
        return source[sy, col].astype(float)

    def head_uv(a, b, local):
        left, right = round(a*w/1774.), round(b*w/1774.)
        strip = source[:, left:right]
        opaque = (np.ptp(strip, axis=2) > 11) | (strip.max(axis=2) < 234)
        minimum = left+opaque.argmax(axis=1)
        maximum = right-1-opaque[:, ::-1].argmax(axis=1)
        return ((1-local)*minimum[sy] + local*maximum[sy]) * (1774./w)

    front_u = np.where(head, head_uv(0, 624, tx), 312+norm_x)
    front_u[nose_zone] = 312+face[nose_zone]
    rear_u = np.where(head, head_uv(1133, 1774, 1-tx), 1455-norm_x)
    side_u = head_uv(624, 1133, tz)
    front, profile, rear = sample(front_u), sample(side_u), sample(rear_u)
    angle = depth / np.maximum(1., np.hypot(x-face_x, depth))
    use_side = head & (abs(angle) < .57) & (abs(x-face_x) > 80)
    sample_rgb = np.where((depth > 0)[:, None], front, rear)
    sample_rgb[use_side] = profile[use_side]
    r, g, b = sample_rgb.T
    white = (g > 157) & (b > 119) & (r > 156) & (g > .75*r)
    navy = (r < 103) & (b > .94*r)
    red = (g < .43*r) & (b < .4*r)
    # Semantic colour classes permit front-lit and back-lit animation.
    palette = {'skin': (247,151,78), 'hair': (246,61,22), 'band': (255,239,207),
               'red': (239,35,29), 'navy': (35,39,68), 'ink': (29,19,23)}
    out = np.tile(np.array(palette['skin'], float), (len(x), 1))
    def paint(mask, mix, colour):
        d = mix[mask, None]
        out[mask] += d * (colour - out[mask])

    # The off-white fabric forms a continuous ring. Its profile heights are
    # measured from the front/side/back reference and blended around the skull.
    hair = head & ((y < 230) | (angle < -.18) | red)
    ears = (abs(x-face_x) > 130) & (y > 277) & (y < 363) & (angle > -.51)
    temples = (angle > .21) & (abs(x-face_x) > 114) & (abs(x-face_x) < 146) & (y < 311)
    forehead = (angle > .05) & (y > 192) & ~temples
    hair[ears | forehead] = False
    hair[temples & (y < 292)] = True
    out[hair] = palette['hair']
    band_top = np.interp(angle, [-1,-.54,0,.61,1], [237,229,201,172,150])
    band_base = np.interp(angle, [-1,-.54,0,.61,1], [295,283,259,232,207])
    fabric = fade(y-band_top, -9, 9) * fade(y-band_base, 9, -9)
    paint(head, fabric, palette['band'])

    # Keep the facial marks against clean skin and lift only their glints.
    brow = nose_zone & (y > 224) & (y < 272) & (r < 129) & (g < 92)
    out[brow] = (75,32,19)
    eye = nose_zone & (y > 266) & (y < 328) & (r < 117) & (g < 98)
    out[eye] = palette['ink']
    glint = nose_zone & white & (y > 272) & (y < 305)
    out[glint] = (255,255,255)
    # The smile is thinner than a low-LOD edge. Fit its centre from the
    # dark pixels in the reference's mouth patch, and antialias across it.
    sm_y, sm_x = np.where((source[:,:,1] < 102) & (source[:,:,0] < 155))
    sm_y, sm_x = sm_y*887./h, sm_x*1774./w
    ink = (sm_y > 340) & (sm_y < 362) & (sm_x > 271) & (sm_x < 357)
    if np.count_nonzero(ink) >= 4:
        x_smile = np.clip(312+face, sm_x[ink].min(), sm_x[ink].max())
        y_smile = np.polyval(np.polyfit(sm_x[ink], sm_y[ink], 2), x_smile)
        distance = np.hypot(x_smile-312-face, y_smile-y)
        paint(nose_zone, fade(distance, 6., 2.1), (82,31,16))
    detail = brow | eye | glint | (nose_zone & (y >= 327))
    # Shirt and shorts. The side view is occluded by the arm here.
    chest = (~head) & (arm < .5) & (y < 596)
    out[chest] = palette['red']
    out[chest & (y < 422) & (ax < 74)] = palette['skin']
    # Resolve the V-shaped chest in the sheet at continuous column
    # positions, rather than letting a few long triangles stair-step it.
    stripe = (source[:, :, 1] > 160) & (source[:, :, 2] > 124)
    sy0, sx0 = np.where(stripe[round(408*h/887.):round(535*h/887.),
                               round(233*w/1774.):round(391*w/1774.)])
    sy0 = sy0*887./h+408
    sx0 = np.abs(sx0*1774./w-79)
    # Both edges of the chevron follow almost the same slope.
    fitted = np.polyfit(sx0, sy0, 1)
    offset = abs(y - np.polyval(fitted, ax))
    paint(chest & (depth > 6), fade(ax, 87, 75)*fade(offset, 24, 11), palette['band'])
    out[chest & navy & (y > 421) & (y < 479) & (ax < 66)] = palette['navy']
    out[chest & (y < 447) & (g > 65) & ~white & ~red & ~navy & (ax < 37)] = palette['skin']
    out[(arm >= .5) & (t < .398)] = palette['red']
    paint(arm >= .5, fade(t,.535,.585)*fade(t,.81,.75), palette['band'])
    legs = (arm < .5) & (y >= 596)
    paint(legs, fade(y, 699, 683), palette['navy'])
    paint(legs, fade(y, 724, 739), palette['band'])
    shoe = legs & (y > 764) & (y < 845)
    paint(shoe, fade(y, 774, 787), palette['red'])
    paint(legs, fade(y, 864, 878), palette['red'])
    # Restrict the laces and tread to the actual shoe in profile.
    shoe_z = (z-np.median(z[legs & (y > 810)]))
    toe = ((ax-107)/39.)**2 + ((y-801)/13.)**2
    paint(shoe & (shoe_z > 33), fade(toe, 1.4, .55), palette['band'])
    paint(shoe, fade(y, 834, 846), palette['band'])
    # Slightly vary the base tone while preserving a legible cheek and nose.
    shaded = (y > 252) & (y < 360) & (abs(face) < 115) & (angle > .48) & ~detail
    out[shaded] = out[shaded]*.85 + sample_rgb[shaded]*.15
    srgb = out/255.
    return np.where(srgb <= .04045, srgb/12.92, ((srgb+.055)/1.055)**2.4)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    albedo = parser.add_mutually_exclusive_group()
    albedo.add_argument('--sheet', type=Path, help='Original V-neck Ember sheet only')
    albedo.add_argument('--projection', action='store_true', help='Write aligned A-pose positions next to the intermediate GLB')
    parser.add_argument('--rig', type=Path, default=ROOT/'TennisV8/models/Ember.glb')
    parser.add_argument('--yaw', type=float, default=0, help='Turn source around Y in degrees')
    parser.add_argument('--neck', type=float, help='Override neck landmark as a fraction of height from the top')
    args = parser.parse_args()
    if args.output.resolve() in [args.source.resolve(), args.rig.resolve()]:
        parser.error('Choose a separate output file.')
    if args.neck is not None and not .25 < args.neck < .65:
        parser.error('Expected --neck between 0.25 and 0.65.')
    doc, buf = read_glb(args.rig)
    skin = doc['skins'][0]
    names = [doc['nodes'][j]['name'] for j in skin['joints']]
    clips = {clip['name'] for clip in doc.get('animations', [])}
    if len(names) != 27 or set(names) != RIG or len(clips) != 23 or not STROKES <= clips:
        parser.error('Rebuild the player rig with npm run models first.')
    actor = doc['nodes'][doc['scenes'][doc.get('scene', 0)]['nodes'][0]]
    roster_id = actor['extras']['number']
    actor['extras'] = {'number': roster_id, 'look': 12 + roster_id}
    # Bind-space arms point straight down to match the common IK chain.
    # Default to the gallery's A-pose when a viewer has no animation
    # selected. All clips drive both rotations and keep their bind matrices.
    for sign, side in ((-1, 'R'), (1, 'L')):
        index = skin['joints'][names.index('Arm'+side)]
        doc['nodes'][index]['rotation'] = [0., 0., sign*np.sin(.31), np.cos(.31)]
    mesh = next(node['mesh'] for node in doc['nodes'] if node.get('skin') == 0)
    prim = doc['meshes'][mesh]['primitives'][0]
    strip_animal_texture(doc, prim)
    doc['extras'] = {'provenance': {
        'generator': 'Hunyuan3D-2.1',
        'geometrySHA256': hashlib.sha256(args.source.read_bytes()).hexdigest(),
    }}
    attr = prim['attributes']
    p, f, colour = shape(args.source, args.yaw)
    if args.projection:
        # Keep the exact original proportions. A projected texture must
        # follow the vertex order and not the deformed in-game silhouette.
        front = (p - [0., p[:, 1].min(), 0.]) / np.ptp(p[:, 1])
        feet = front[:,1] < .15
        front[:,0] -= np.mean(np.percentile(front[feet,0], [.5, 99.5]))
        belt = (front[:,1] > .295) & (front[:,1] < .39) & (abs(front[:,0]) < .075)
        front[:,2] -= np.mean(np.percentile(front[belt,2], [1, 99]))
    p = calibrate(p, args.neck)
    if args.sheet:
        p, f, colour = subdivisions(p, f, colour)
        colour = sample_sheet(p, args.sheet)
    bind, joint_ids, weights = deform(p, f, names)
    if len(p) >= 65536:
        parser.error('Reduce the unrigged mesh before binding; the game needs 16-bit indices.')
    if not np.isfinite(colour).all():
        raise ValueError('Non-finite input colours.')
    edits = {
        attr['POSITION']: (bind, 5126),
        attr['NORMAL']: (normals(bind, f), 5126),
        attr['COLOR_0']: (np.clip(colour, 0., 1.), 5126),
        attr['JOINTS_0']: (joint_ids, 5123),
        attr['WEIGHTS_0']: (weights, 5126),
        prim['indices']: (f, 5123),
    }
    save_glb(args.output, doc, buf, edits)
    if args.projection:
        np.save(args.output.with_suffix('.npy'), front.astype('<f4'), allow_pickle=False)
    print(f'{args.output}: {len(bind)} vertices, {len(f)} triangles, '
          f'{np.sum(weights[:, 1] > .01)} blended vertices, {len(names)} bones, '
          f'{len(doc["animations"])} clips')


if __name__ == '__main__':
    main()

