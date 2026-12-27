"""Refit a textured tennis player to the 27 base joints of the court rig.

Use after project-squad.py and before npm run models. The input is one of the
A-pose human GLBs with the original arm / leg segmentation from skin-human.py.
Example: python tools/refit-human.py INPUT.glb OUTPUT.glb

NumPy + Pillow. UV seams remain separate in the file but are welded for every
surface operation. The skeleton, inverse binds and skin are updated together.
Use npm run models -- --humans DIR on the six outputs. It sets the final
neutral stance, attaches shoulder helpers and retargets the source clips.
"""
import argparse
import runpy
from pathlib import Path

import numpy as np

skin = runpy.run_path(str(Path(__file__).with_name("skin-human.py")))
fade = skin["fade"]


def ring(p, region, y, width=.037):
    """Estimate a symmetric joint by fitting slices on both limbs."""
    sample = p[region & (abs(p[:, 1] - y) < width)]
    if len(sample) < 8:
        raise ValueError("Sparse limb cross-section, check the source segmentation")
    lo, hi = np.percentile(np.column_stack((abs(sample[:, 0]), sample[:, 2])), [1, 99], axis=0)
    return (lo + hi) * .5, (hi - lo) * .5


def fit(p, arm, leg):
    y = p[:, 1]
    # Measure the unoccluded humerus and the upper edge of the deltoid.
    # Shoulder surfaces taper inward at the neck. Do not centre on that cap.
    axis, radius = ring(p, arm > .64, 1.144, .064)
    cap = np.percentile(y[arm > .2], 99.65)
    shoulder = np.clip(cap - .72 * radius[1], 1.335, 1.40)
    shoulder_x = axis[0]
    # The palm is attached to the racket socket. Locate its centre from
    # the fingertip and cross-section, leaving the wristband on the forearm.
    _, fist = ring(p, arm > .98, .524, .04)
    wrist = np.percentile(y[arm > .98], .25) + np.mean(fist)
    wrist = np.clip(wrist, .520, .564)
    # Flex just above the top of the cuff. Use a soft, weighted landmark
    # to avoid a sparse row of vertices displacing the whole elbow.
    cuff = np.linspace(.88, 1.10, 13)
    widths = np.array([np.mean(ring(p, arm > .75, v)[1]) for v in cuff])
    slope = np.maximum(-np.gradient(widths, cuff), 0.) + .01
    elbow = .50 * np.average(cuff, weights=slope) + .50 * (shoulder + wrist) / 2

    # The knee belongs in the narrow interval between shorts and shoe collar.
    # The hinge at the ankle lies inside the high top, above the sole and
    # behind the laces. These landmarks vary substantially across the set.
    calf = np.linspace(.421, .539, 13)
    centers, radii = map(np.array, zip(*(ring(p, leg > .8, v) for v in calf)))
    narrow = np.exp(-np.mean(radii, axis=1) / .018)
    knee = np.average(calf, weights=narrow)
    knee_x, knee_z = np.average(centers, weights=narrow, axis=0)
    boot = np.linspace(.29, .44, 13)
    depth = np.array([ring(p, leg > .8, v)[1][1] for v in boot])
    collar = np.average(boot, weights=.01 + np.maximum(-np.gradient(depth, boot), 0))
    ankle = np.clip(.66 * collar, .225, .263)
    top = np.percentile(y[leg > .05], 99)
    hip = np.clip(top - .064, .731, .78)
    shin_x = ring(p, leg > .9, .412)[0][0]
    hip_x = np.clip(.62 * knee_x + .38 * shin_x + .019, .181, .213)
    hip_z = np.clip(knee_z * .6, -.028, .016)
    foot = p[(y < ankle * .87) & (leg > .97)]
    lo, hi = np.percentile(np.column_stack((abs(foot[:, 0]), foot[:, 1], foot[:, 2])), [.25, 99.75], axis=0)
    sole = (lo + hi) * .5 - [hip_x, ankle, hip_z]
    return {
        'upperArm': shoulder - elbow, 'forearm': elbow - wrist,
        'thigh': hip - knee, 'shin': knee - ankle,
        'shoulderHeight': shoulder, 'shoulderWidth': 2 * shoulder_x,
        'hipHeight': hip, 'hipWidth': 2 * hip_x, 'hipDepth': hip_z,
        'ankleHeight': ankle, 'pelvisHeight': .79,
        'sole': {'center': sole.tolist(), 'radius': ((hi - lo) * .5).tolist()},
    }


def refit_joints(doc, names, body):
    joints = doc['skins'][0]['joints']
    nodes = [doc['nodes'][j] for j in joints]
    for s, side in [(-1, 'R'), (1, 'L')]:
        for part, position in {
            'Arm': [s * body['shoulderWidth'] / 2, body['shoulderHeight'] - 1.31, 0.],
            'Elbow': [0., -body['upperArm'], 0.],
            'Wrist': [0., -body['forearm'], 0.],
            'Hip': [s * body['hipWidth'] / 2, body['hipHeight'] - body['pelvisHeight'], body['hipDepth']],
            'Knee': [0., -body['thigh'], 0.],
            'Shoe': [0., -body['shin'], 0.],
        }.items():
            nodes[names.index(part + side)]['translation'] = position
    # The static presentation pose has both arms rotated. Inverse binds
    # reference the straight neutral pose, exactly as in bindPlayer().
    offsets = np.array([node.get('translation', (0., 0., 0.)) for node in nodes])
    for i, node in enumerate(nodes):
        for child in node.get('children', []):
            if child in joints:
                j = joints.index(child)
                if j <= i:
                    raise ValueError('Expected parent before child in the court rig')
                offsets[j] += offsets[i]
    inverse = np.tile(np.eye(4), (len(joints), 1, 1))
    inverse[:, 3, :3] = -offsets
    return inverse


def soft_ramp(value, lo, hi):
    # Rounded ends with an almost linear middle. Compared to smoothstep
    # this distributes flexion over more of the limb near the joint.
    u = np.clip((value - lo) / (hi - lo), 0., 1.)
    edge = .15
    return np.where(u < edge, u * u / (2 * edge),
                    np.where(u > 1 - edge, 1 - edge - (1 - u)**2 / (2 * edge),
                             u - edge / 2)) / (1 - edge)


class Surface:
    """Screened diffusion on unique mesh edges, never through a narrow gap."""

    def __init__(self, p, f):
        edges = np.column_stack((f.ravel(), np.roll(f, 1, axis=1).ravel()))
        i, j = np.unique(np.sort(edges, axis=1), axis=0).T
        self.i, self.j = np.r_[i, j], np.r_[j, i]
        self.length = np.linalg.norm(p[self.i] - p[self.j], axis=1)
        self.q = 1 / np.maximum(self.length, .008)**2
        self.norm = np.bincount(self.i, self.q, minlength=len(p))
        self.count = len(p)

    def diffuse(self, target, radius, passes=32):
        # Minimize a distance-weighted membrane energy with a soft data
        # constraint. Hard anchors use zero radius. The physical blend width
        # is independent of how densely the generator triangulated the joint.
        x = target.copy()
        weight = radius**2
        div = 1 + weight * self.norm
        for _ in range(passes):
            nearby = np.bincount(self.i, self.q * x[self.j], minlength=self.count)
            x = (target + weight * nearby) / div
        return x

    def relax_junctions(self, p, amount):
        # Unposing the original A pose leaves a few long thin fans in the
        # underarms and inside hems. Locally relax them on the welded mesh.
        q = 1 / np.maximum(self.length, .022)
        norm = np.bincount(self.i, q, minlength=self.count).clip(min=.001)
        out = p.copy()
        for _ in range(3):
            neighbor = np.column_stack([
                np.bincount(self.i, q * values[self.j], minlength=self.count) / norm
                for values in out.T
            ])
            out += (neighbor - out) * amount[:, None]
        return out


def reshape(p, f, arm, leg, side, body):
    x, y, z = p.T
    q = p.copy()
    hip_x = body['hipWidth'] / 2
    shoulder_x = body['shoulderWidth'] / 2
    # Place both palms at the wrist sockets, so racket motion doesn't pull
    # the skin off axis. Keep the upper deltoid connected to the jersey.
    palm, _ = ring(p, arm > .98, .54)
    q[:, 0] += (shoulder_x - palm[0]) * np.sign(x) * arm * fade(y, 1.15, .61)
    # Align the leg shafts with the new hip sockets but leave the toe and
    # tread unchanged. A rounded inner edge keeps the socks from crossing
    # the midline on a close stance, even when the original sides overlap.
    leg_band = np.array([.35, .416, .48, .55, .61])
    sections = np.array([ring(p, leg > .72, h)[0] for h in leg_band])
    alpha = leg * fade(y, .19, .41) * fade(y, .68, .54)
    mid_x = np.interp(y, leg_band, sections[:, 0])
    mid_z = np.interp(y, leg_band, sections[:, 1])
    q[:, 0] += side * alpha * np.clip(hip_x - mid_x, -.03, .046)
    q[:, 2] += alpha * np.clip(body['hipDepth'] - mid_z, -.034, .034)
    separation = q[:, 0] * side
    q[:, 0] += side * fade(y, .58, .455) * leg * np.logaddexp(0., (.014 - separation) / .012) * .012
    # In the old bind the back of the sneaker reached the knee. Reshape
    # only the boot upper, leaving a visible calf above the collar. Bound
    # the lateral profile so the sock and knee can hinge independently.
    toe = fade(z, .115, .36)
    upper = fade(y, .055, .43) * fade(y, .611, .425) * fade(leg, .23, .85)
    q[:, 1] -= .085 * upper * (1. - .39 * toe)
    q[:, 0] -= .105 * upper * (q[:, 0] - side * hip_x)
    q[:, 2] -= .135 * upper * (q[:, 2] - body['hipDepth']) * (1. - toe)
    surface = Surface(q, f)
    shoulder = fade(y, 1.06, 1.23) * fade(y, 1.545, 1.44) * fade(abs(x), .2, .36)
    inseam = fade(y, .51, .585) * fade(y, .816, .707) * fade(abs(x), .15, .04)
    return surface.relax_junctions(q, .50 * shoulder + .37 * inseam)


def round_cap(p, f, arm, head, body):
    # A pose exposes the inner sleeve crease. In straight rest space the
    # same crease is folded through the shirt and difficult to regularize.
    # Work in local arc coordinates and undo the spread before exporting.
    x, y, z = p.T
    sx = np.sign(x) * body['shoulderWidth'] / 2
    sy = body['shoulderHeight']
    angle = .81 * np.sign(x)
    c, s = np.cos(angle * arm), np.sin(angle * arm)
    a = np.column_stack((sx + (x - sx) * c - (y - sy) * s,
                         sy + (x - sx) * s + (y - sy) * c, z))
    dx = abs(a[:, 0]) - abs(sx)
    dy = a[:, 1] - sy
    low = fade(dy, -.009, -.144) * fade(y, .989, 1.15)
    mask = fade(abs(dx), .18, .061) * fade(abs(z), .225, .099) * (1 - head)
    fold = low * mask
    # Bring the underarm up to the humeral head, reducing the leverage
    # of torso-side vertices without shortening the arm or narrowing it.
    a[:, 1] += fold * np.clip(-.154 - dy, 0., .102)
    boundary = fade(abs(dx), .252, .088) * fade(abs(dy), .335, .152) * (1 - head)
    boundary *= fade(y, 1.01, 1.166) * fade(abs(z), .277, .162)
    a = Surface(a, f).relax_junctions(a, .43 * boundary + .27 * fold)
    lateral = abs(a[:, 0]) - abs(sx) - .089 * (a[:, 1] - sy) - .019
    preference = soft_ramp(lateral, -.132, .132)
    target = arm + .63 * boundary * (preference - arm)
    surface = Surface(a, f)
    mass = surface.diffuse(target, .042 * boundary)
    mass = np.minimum(1 - head, soft_ramp(mass, .012, .988))
    # A tiny edge beside a large one must not carry the same change in
    # weight. Limit the gradient according to the distance from the socket
    # in the neutral pose. The underarm needs a longer blend than the cap.
    edge = surface.i < surface.j
    i, j = surface.i[edge], surface.j[edge]
    length = surface.length[edge]
    margin = (boundary[i] + boundary[j]) > 0.
    i, j, length = i[margin], j[margin], length[margin]
    reach = np.linalg.norm(a - np.column_stack((sx, np.full(len(p), sy), np.zeros(len(p)))), axis=1)
    slope = np.clip(.480 / np.maximum(.5 * (reach[i] + reach[j]), .05), 1.72, 4.5)
    threshold = np.maximum(.004, length) * slope
    for _ in range(55):
        delta = mass[i] - mass[j]
        excess = delta - np.clip(delta, -threshold, threshold)
        idx = abs(excess) > .0001
        if not idx.any():
            break
        points = np.r_[i[idx], j[idx]]
        force = np.r_[-excess[idx], excess[idx]]
        hits = np.bincount(points, minlength=len(p))
        correction = np.bincount(points, weights=force, minlength=len(p)) / np.maximum(1, hits)
        mass = np.clip(mass + .47 * correction, 0., 1 - head)
    # High elbows approach the axilla. Where the cuff reaches the
    # trunk blend, end it before the elbow, keeping the forearm clear
    # of residual pelvis weights. The longer upper arms stay unchanged.
    elbow = sy - body['upperArm']
    clearance = fade(elbow, .990, 1.005)
    rigid = clearance * fade(y, 1.178, 1.051)
    mass += rigid * ((arm > .5).astype(float) - mass)
    c, s = np.cos(angle * mass), np.sin(angle * mass)
    out = np.column_stack((sx + (a[:, 0] - sx) * c + (a[:, 1] - sy) * s,
                           sy - (a[:, 0] - sx) * s + (a[:, 1] - sy) * c, a[:, 2]))
    return out, mass


def paint(p, f, current, names, skirt):
    col = {name: current[:, i] for i, name in enumerate(names)}
    arm = sum(col[k + s] for k in ('Arm', 'Elbow', 'Wrist') for s in 'RL')
    thighs = [sum(col[k + s] for k in ('Hip', 'Knee', 'Shoe')) for s in 'RL']
    leg = sum(thighs)
    head = col['Head'] + col['EarTipR'] + col['EarTipL']
    # Never split the legs by the sign of rest X alone. Several high tops
    # actually crossed the centre line during the initial A-to-bind warp.
    side = np.sign(thighs[1] - thighs[0])
    body = fit(p, arm, leg)
    p = reshape(p, f, arm, leg, side, body)
    x, y, _ = p.T
    ax = abs(x)
    graph = Surface(p, f)
    # Bind the haircut and face to the head. Only the narrow neck needs
    # a transition, independent of the inherited ear and eye animations.
    head = graph.diffuse(head, .046 * fade(y, 1.34, 1.48) * fade(y, 1.70, 1.59))
    head = np.clip(head, 0., 1.)

    # Extend the armpit transition over geodesic neighbours on both sides
    # of the fold. Hard-separate the hanging sleeves from the torso below it.
    anchor = soft_ramp(arm, .22, .78)
    cuff = fade(y, 1.00, 1.147)
    anchor = np.where(y < 1.13, (arm >= .5).astype(float), anchor)
    width = .055 * cuff * fade(y, 1.568, 1.444) * fade(ax, .11, .29)
    upper = graph.diffuse(anchor, width)
    upper = np.minimum(upper, 1 - head)
    p, upper = round_cap(p, f, upper, head, body)
    x, y, z = p.T
    ax = abs(x)
    core = np.maximum(0., 1 - head - upper)

    # Pelvis and flared hem. The front and rear centre panels must be
    # supported by the pelvis when the legs go in opposite directions.
    # Preserve the original geodesic split between skirt and thigh.
    hip = body['hipHeight']
    if skirt:
        leg_target = .78 * leg + .22 * soft_ramp(y, hip + .01, hip - .205)
        leg_target *= 1. - .42 * fade(y, .60, .69)
    else:
        leg_target = soft_ramp(y, hip + .11, hip - .167)
    leg_target = np.where(y < .54, 1., leg_target)
    leg_target *= 1 - .73 * fade(y, .49, .68) * fade(ax, .18, .012)
    leg_target = graph.diffuse(leg_target, .043 * fade(y, .5, .609) * fade(y, .96, .87))
    # Signed thigh assignment wraps across the crotch while remaining
    # fully independent where the legs separate below the garment.
    thigh_side = side * (1 - fade(y, .48, .654)) + np.clip(x / .13, -1, 1) * fade(y, .48, .654)
    thigh_side = graph.diffuse(thigh_side, .028 * fade(y, .522, .603) * fade(y, .96, .862))
    chest = soft_ramp(y, .988, 1.302)
    spine = soft_ramp(y, .779, 1.135)
    knee = hip - body['thigh']
    ankle = body['ankleHeight']
    elbow = body['shoulderHeight'] - body['upperArm']
    wrist = elbow - body['forearm']

    # Cumulative partitions, not independent masks. Overlapping transition
    # bands cannot produce a negative weight even on the shortest limbs.
    W = np.zeros_like(current)

    def assign(name, value):
        W[:, names.index(name)] = value

    assign('Head', head)
    assign('Chest', core * chest)
    assign('Spine', core * (spine - chest))
    seat = core * (1 - spine)
    assign('Pelvis', seat * (1 - leg_target))
    fore = soft_ramp(y, elbow + .218, elbow - .217)
    palm = soft_ramp(y, wrist + .161, wrist - .073)
    shin = soft_ramp(y, knee + .188, knee - .184)
    # Move the heel transition onto the anatomical ankle. Keep the laces
    # and the protruding tongue on the foot, independent of shin flexion.
    foot = soft_ramp(y - .112 * fade(z, .065, .303), ankle + .145, ankle - .116)
    shin = np.maximum(shin, foot)
    for s, suffix in [(-1, 'R'), (1, 'L')]:
        sleeve = upper * (s * x > 0)
        assign('Arm' + suffix, sleeve * (1 - fore))
        assign('Elbow' + suffix, sleeve * (fore - palm))
        assign('Wrist' + suffix, sleeve * palm)
        limb = seat * leg_target * (.5 + .5 * s * thigh_side)
        assign('Hip' + suffix, limb * (1 - shin))
        assign('Knee' + suffix, limb * (shin - foot))
        assign('Shoe' + suffix, limb * foot)
    if not np.isfinite(W).all() or W.min() < -1.e-6:
        raise ValueError("Invalid joint blend")
    order = np.argsort(-W, axis=1)[:, :4]
    values = np.take_along_axis(W, order, axis=1)
    values[values < 1.e-5] = 0.
    totals = values.sum(axis=1, keepdims=True)
    if np.any(totals <= 0.) or not np.isfinite(p).all():
        raise ValueError("Invalid fitted positions or unweighted vertex")
    values /= totals
    return p, order, values, body


def refit(source, output):
    doc, buf = skin['read_glb'](source)
    rig = doc['skins'][0]
    names = [doc['nodes'][j]['name'] for j in rig['joints']]
    if len(names) != 27 or set(names) != skin['RIG']:
        raise ValueError("Expected the court skeleton")
    if doc['extras'].get('body'):
        raise ValueError("Model is already fitted. Use the original segmented input")
    prim = next(m for mesh in doc['meshes'] for m in mesh['primitives'] if 'WEIGHTS_0' in m['attributes'])
    attrs = prim['attributes']

    def attr(k):
        return skin['attribute'](doc, buf, attrs[k])

    p, ids, remap = np.unique(attr('POSITION'), axis=0, return_index=True, return_inverse=True)
    remap = remap.ravel()
    faces = remap[skin['attribute'](doc, buf, prim['indices']).ravel()].reshape(-1, 3)
    weights = np.zeros((len(p), len(names)))
    np.add.at(weights, (np.arange(len(p))[:, None], attr('JOINTS_0')[ids]), attr('WEIGHTS_0')[ids])
    actor = doc['nodes'][doc['scenes'][doc.get('scene', 0)]['nodes'][0]]
    roster_id = actor['extras']['number']
    if actor['extras'].get('look') != 12 + roster_id:
        raise ValueError("Refitting is for the Q human roster only")
    p, joints, values, body = paint(p.astype(float), faces, weights, names, roster_id in (2, 3, 5))
    # The face stays rigid during every overhead reach and stride. Guard
    # against a future change that lets the old ear or arm masks touch it.
    forehead = p[:, 1] > 1.71
    if np.any(joints[forehead, 0] != names.index('Head')) or np.any(values[forehead, 0] < .99999):
        raise ValueError('Found stray facial weights')
    doc['extras']['body'] = body
    inv = refit_joints(doc, names, body)
    edits = {
        attrs['POSITION']: (p[remap], 5126),
        attrs['NORMAL']: (skin['normals'](p, faces)[remap], 5126),
        attrs['JOINTS_0']: (joints[remap], 5123),
        attrs['WEIGHTS_0']: (values[remap], 5126),
        rig['inverseBindMatrices']: (inv, 5126)
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    skin['save_glb'](output, doc, buf, edits)
    limbs = ('upperArm', 'forearm', 'thigh', 'shin')
    print(output.name, 'arm and leg lengths', *(round(body[k], 4) for k in limbs))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    if args.output.resolve() == args.source.resolve():
        parser.error('Keep the segmented input separate from the fitted output')
    refit(args.source, args.output)

