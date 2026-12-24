# Ordinary Jiangnan faces out of the two base heads: soft pushes at the features, sized from the eye (both heads carry
# their eyes at the same place in the skull), then whatever a lid would sink into the eyeball lifted back onto it.
# Coordinates are the base head's: x their left, -y forward, z from the eye's centre.
import numpy as np

EYE = {'female': np.array([0.0329, -0.1220, 1.5344]), 'male': np.array([0.0329, -0.1222, 1.5737])}
R_EYE = 0.0120

# feature: centre (x, y, z from the eye), radii (x, y, z), push (x, y, z) in mm for a strength of 1; x mirrored
F = {
    'nasion':   ((0.000, -0.143, 0.003), (0.011, 0.02, 0.013), (0, 4.2, 0)),       # the root of the nose set low
    'bridge':   ((0.000, -0.153, -0.014), (0.010, 0.02, 0.013), (0, 3.6, 0)),
    'bridgew':  ((0.009, -0.146, -0.010), (0.007, 0.02, 0.018), (1.6, -0.8, 0)),   # and broad
    'tip':      ((0.000, -0.166, -0.032), (0.013, 0.02, 0.010), (0, 4.0, 0.6)),
    'tipw':     ((0.009, -0.160, -0.033), (0.007, 0.012, 0.009), (1.4, 0, 0)),
    'ala':      ((0.018, -0.146, -0.036), (0.008, 0.014, 0.010), (2.0, -0.6, -0.2)),
    'brow':     ((0.000, -0.141, 0.021), (0.048, 0.02, 0.013), (0, 2.2, 0)),       # the brow ridge flat
    'orbit':    ((0.027, -0.131, 0.0120), (0.020, 0.012, 0.0065), (0, -3.2, 0.2)), # fullness over the lid
    'inner':    ((0.0150, -0.132, 0.004), (0.0065, 0.012, 0.010), (0.4, -3.4, 0)),  # the flat inner corner
    'epi':      ((0.0205, -0.131, 0.0042), (0.0042, 0.012, 0.0034), (0.3, -0.9, -1.7)), # the fold drawn over it
    'lid':      ((0.033, -0.134, 0.0085), (0.013, 0.012, 0.0045), (0, -0.4, -2.0)), # the upper lid lower
    'lidlow':   ((0.033, -0.133, -0.0055), (0.013, 0.012, 0.004), (0, -0.3, 0.7)),
    'outer':    ((0.0475, -0.120, 0.001), (0.006, 0.014, 0.007), (0.2, 0, 1.3)),    # the outer corner a touch up
    'zyg':      ((0.056, -0.108, -0.022), (0.019, 0.026, 0.015), (3.0, -2.4, 0)),  # cheekbones wide and forward
    'mid':      ((0.034, -0.130, -0.026), (0.016, 0.02, 0.014), (0, -2.0, 0)),
    'cheek':    ((0.040, -0.122, -0.046), (0.020, 0.024, 0.022), (1.6, -2.6, 0)),
    'hollow':   ((0.050, -0.105, -0.058), (0.016, 0.03, 0.016), (-2.6, 1.8, 0)),    # the cheek under it
    'gonion':   ((0.054, -0.070, -0.078), (0.016, 0.026, 0.018), (2.6, 0, 0)),
    'chin':     ((0.000, -0.145, -0.096), (0.020, 0.024, 0.014), (0, 1.8, 2.4)),
    'chinw':    ((0.016, -0.138, -0.096), (0.012, 0.024, 0.012), (1.6, 0, 0)),
    'lips':     ((0.000, -0.156, -0.067), (0.020, 0.02, 0.012), (0, -1.6, 0)),
    'lipin':    ((0.024, -0.142, -0.067), (0.009, 0.02, 0.010), (-2.4, 0, 0)),
    'bag':      ((0.031, -0.131, -0.0125), (0.012, 0.012, 0.0045), (0, -1.4, -0.4)),
    'jowl':     ((0.036, -0.118, -0.088), (0.014, 0.024, 0.012), (1.2, -1.0, -1.8)),
    'eyebag':   ((0.030, -0.130, -0.0165), (0.013, 0.012, 0.0055), (0, -1.8, -0.6)),
    'folds':    ((0.026, -0.138, -0.050), (0.006, 0.014, 0.014), (0, 1.8, 0)),      # the crease from the nose to the mouth
    'lipthin':  ((0.000, -0.152, -0.067), (0.024, 0.02, 0.011), (0, 3.4, 0)),       # lips drawn in over few teeth
    'pout':     ((0.000, -0.152, -0.066), (0.016, 0.02, 0.010), (0, -1.8, 0)),
    'throat':   ((0.012, -0.090, -0.125), (0.012, 0.03, 0.020), (0, 2.0, 0)),
    'button':   ((0.000, -0.166, -0.032), (0.013, 0.02, 0.012), (0, 4.5, 2.4)),     # a child's short nose
    'temple':   ((0.066, -0.095, 0.022), (0.014, 0.024, 0.02), (-2.2, 0, 0)),
}
ALL = dict(nasion=1, bridge=1, bridgew=1, tip=1, tipw=1, ala=1, brow=1, orbit=1, inner=1, epi=1, lid=1, lidlow=1, outer=1, zyg=1, mid=1, lips=1, lipin=1, chin=1)
FACES = {
    # a woman near thirty, round-cheeked; a man past forty, worked thin
    'w31': dict(base='female', k={**ALL, 'lid': 0.35, 'lidlow': 0.2, 'epi': 0.45, 'outer': 0.7, 'orbit': 0.9, 'inner': 1.1, 'zyg': 0.7, 'mid': 1.0, 'cheek': 1.0, 'gonion': 0.1, 'chinw': -0.3, 'chin': 1.0, 'lipin': 1.2, 'tip': 1.0, 'tipw': 0.4, 'ala': 0.5}, scale=(1.03, 0.96, 0.975)),
    'm42': dict(base='male', k={**ALL, 'brow': 0.45, 'nasion': 0.7, 'bridge': 0.6, 'tip': 0.8, 'lid': 0.75, 'epi': 0.6, 'orbit': 0.75, 'inner': 0.9, 'hollow': 0.9, 'bag': 0.8, 'gonion': 0.7, 'chin': 0.2, 'zyg': 1.15, 'temple': 0.7, 'lips': 0.4}, scale=(1.0, 0.96, 0.985)),
    # past seventy: the flesh gone from cheek and temple and hung along the jaw, the mouth sunk, the nose longer
    'w70': dict(base='female', k={**ALL, 'lid': 1.75, 'lidlow': 0.7, 'epi': 0.8, 'outer': -1.4, 'orbit': 0.0, 'inner': 0.8, 'zyg': 1.2, 'mid': 0.2, 'cheek': -0.9, 'hollow': 1.7, 'gonion': 0.5, 'jowl': 2.4, 'chinw': 0.2, 'chin': 1.2, 'lips': 0, 'lipin': 0.4, 'lipthin': 1.1, 'folds': 1.3, 'eyebag': 1.2, 'temple': 1.6, 'tip': 0.5, 'tipw': 1.0, 'ala': 1.0, 'throat': 1.2}, scale=(1.0, 0.96, 0.965)),
    'm68': dict(base='male', k={**ALL, 'brow': 0.2, 'nasion': 0.6, 'bridge': 0.4, 'tip': 0.4, 'tipw': 1.3, 'ala': 1.3, 'lid': 1.1, 'epi': 0.6, 'outer': -0.8, 'orbit': -0.2, 'inner': 0.7, 'hollow': 2.0, 'cheek': -0.7, 'mid': 0.2, 'eyebag': 1.4, 'folds': 1.4, 'gonion': 0.6, 'jowl': 1.7, 'chin': 0.1, 'zyg': 1.3, 'temple': 1.8, 'lips': 0.2, 'lipthin': 0.8, 'throat': 1.4}, scale=(0.985, 0.96, 0.98)),
    # the neighbours, each as far from the first two as a village has them. A round-faced young man; one with a jaw like a
    # box under heavy brows; a long, lean one getting on for sixty
    'm28': dict(base='male', k={**ALL, 'brow': 1.1, 'nasion': 1.1, 'bridge': 1.1, 'bridgew': 0.6, 'tip': 1.0, 'tipw': 0.7, 'ala': 0.4, 'lid': 0.3, 'epi': 0.5, 'outer': 0.9, 'orbit': 1.0, 'inner': 1.0, 'zyg': 0.7, 'mid': 1.0, 'cheek': 2.4, 'hollow': -0.5, 'gonion': 0.2, 'chin': 1.0, 'chinw': -0.2, 'lips': 1.5, 'lipin': 1.0}, scale=(1.015, 0.96, 0.955)),
    'm35': dict(base='male', k={**ALL, 'brow': -1.0, 'nasion': 0.3, 'bridge': 0.2, 'bridgew': 1.6, 'tip': 0.9, 'tipw': 2.2, 'ala': 2.0, 'lid': 1.35, 'lidlow': 0.8, 'epi': 0.7, 'outer': 0.2, 'orbit': 0.2, 'inner': 0.9, 'zyg': 1.5, 'mid': 0.6, 'cheek': 0.4, 'hollow': 0.0, 'gonion': 2.1, 'chin': -0.4, 'chinw': 2.0, 'lips': 1.6, 'lipin': -1.0}, scale=(1.05, 0.975, 0.96)),
    'm55': dict(base='male', k={**ALL, 'brow': 0.0, 'nasion': 0.1, 'bridge': -0.6, 'bridgew': 0.1, 'tip': -0.4, 'tipw': 0.3, 'ala': 0.4, 'lid': 1.2, 'epi': 0.5, 'outer': -0.7, 'orbit': 0.1, 'inner': 0.7, 'hollow': 1.5, 'cheek': -0.6, 'mid': 0.1, 'eyebag': 0.8, 'bag': 0.6, 'folds': 1.0, 'gonion': -0.9, 'chin': -1.5, 'chinw': -0.9, 'zyg': 0.9, 'temple': 1.4, 'lips': 0.2, 'lipthin': 0.6, 'lipin': 0.6, 'throat': 0.8}, scale=(0.95, 0.97, 1.02)),
    # a girl just grown, small-boned; a woman of the fields, all cheekbone and jaw; a stout one of fifty-five
    'w22': dict(base='female', k={**ALL, 'lid': 0.0, 'lidlow': 0.0, 'epi': 0.35, 'outer': 1.1, 'orbit': 0.8, 'inner': 1.0, 'zyg': 0.0, 'mid': 1.1, 'cheek': 0.6, 'gonion': -1.3, 'chinw': -1.4, 'chin': 0.9, 'lipin': 1.6, 'lips': 0.6, 'tip': 0.8, 'tipw': -0.2, 'ala': -0.5, 'bridge': 0.9, 'nasion': 0.9}, scale=(0.965, 0.965, 0.98)),
    'w45': dict(base='female', k={**ALL, 'lid': 1.05, 'lidlow': 0.6, 'epi': 0.8, 'outer': 0.2, 'orbit': 0.4, 'inner': 1.0, 'zyg': 1.7, 'mid': 0.5, 'cheek': -0.3, 'hollow': 0.9, 'gonion': 1.4, 'chinw': 1.2, 'chin': -0.4, 'lipin': -0.4, 'lips': 0.7, 'folds': 0.5, 'eyebag': 0.4, 'tip': 0.7, 'tipw': 1.5, 'ala': 1.4, 'bridge': 1.1, 'nasion': 1.2}, scale=(1.03, 0.965, 0.985)),
    'w55': dict(base='female', k={**ALL, 'lid': 1.4, 'lidlow': 0.9, 'epi': 0.8, 'outer': -0.7, 'orbit': 0.9, 'inner': 1.0, 'zyg': 0.7, 'mid': 1.0, 'cheek': 2.3, 'hollow': -1.0, 'gonion': 1.2, 'jowl': 1.8, 'chinw': 1.0, 'chin': 1.0, 'lipin': 0.6, 'lips': 0.2, 'lipthin': 0.4, 'folds': 0.9, 'eyebag': 1.0, 'tip': 0.8, 'tipw': 1.4, 'ala': 1.1, 'bridge': 0.9, 'nasion': 1.0}, scale=(1.055, 0.975, 0.965)),
    # the two of the water stage, both played by young women: an oval face, longer eyes drawn up at the corner
    'dan': dict(base='female', k={**ALL, 'lid': -0.25, 'lidlow': 0.0, 'epi': 0.25, 'outer': 1.6, 'orbit': 0.7, 'inner': 0.9, 'zyg': 0.25, 'mid': 0.9, 'cheek': 0.75, 'gonion': -0.7, 'chinw': -0.8, 'chin': 0.5, 'lipin': 1.7, 'lips': 0.8, 'tip': 0.8, 'tipw': 0.1, 'ala': 0.1, 'bridge': 0.6, 'nasion': 0.7}, scale=(0.975, 0.99, 1.005)),
    'sheng': dict(base='female', k={**ALL, 'lid': 0.05, 'lidlow': 0.0, 'epi': 0.3, 'outer': 1.4, 'orbit': 0.7, 'inner': 0.9, 'zyg': 0.5, 'mid': 0.8, 'cheek': 0.4, 'gonion': 0.2, 'chinw': 0.0, 'chin': 0.5, 'lipin': 1.1, 'lips': 0.8, 'tip': 0.6, 'tipw': 0.2, 'ala': 0.2, 'bridge': 0.3, 'nasion': 0.4}, scale=(0.985, 0.99, 1.01)),
    # seven years old: see child() for what the skull does
    'g7': dict(base='female', k={**ALL, 'brow': 0.3, 'lid': 1.15, 'lidlow': 0.75, 'epi': 0.9, 'outer': 0.8, 'orbit': 0.8, 'inner': 0.9, 'zyg': 0.2, 'mid': 1.0, 'cheek': 1.0, 'gonion': -0.2, 'chinw': -0.3, 'chin': 0.4, 'lipin': 0.8, 'lips': 0, 'pout': 0.7, 'tip': 0.2, 'button': 0.6, 'tipw': 0.3, 'ala': -0.3, 'nasion': 0.8, 'bridge': 0.8, 'bridgew': 0.6}, scale=(1.0, 0.96, 0.975), child=1.0),
    'b7': dict(base='female', k={**ALL, 'brow': 0.3, 'lid': 1.3, 'lidlow': 0.8, 'epi': 0.9, 'outer': 0.3, 'orbit': 0.8, 'inner': 0.9, 'zyg': 0.5, 'mid': 0.9, 'cheek': 0.9, 'gonion': 0.0, 'chinw': 0.4, 'chin': 0.4, 'lipin': 0.4, 'lips': 0, 'pout': 0.6, 'tip': 0.2, 'button': 0.5, 'tipw': 0.8, 'ala': 0.1, 'nasion': 0.8, 'bridge': 0.8, 'bridgew': 0.9}, scale=(1.02, 0.96, 0.975), child=1.0),
}

EYE_CHILD = 1.03
def child(P, ce, fade):
    """A child's skull on a grown one: the brain case nearly full size already, the face under it small and short, the
    eyes half way down and big for it, the jaw narrow, the neck a stalk. In the grown head's size; the body is what is small"""
    q = P - [0, 0, ce[2]]; ss = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1)); front = ss(-0.01, -0.08, q[:, 1]); d = np.zeros_like(P)
    chin = ss(-0.185, -0.12, q[:, 2]) * ss(0.05, -0.03, q[:, 1])                                  # the chin comes up too, and the throat stretches after it
    d[:, 2] += 0.145 * np.clip(-0.004 - q[:, 2], 0, 0.115) * chin                               # everything under the eyes shorter
    d[:, 1] += 0.006 * ss(-0.04, -0.09, q[:, 2]) * front * chin                                 # the jaw set back
    d[:, 0] -= q[:, 0] * (0.10 * np.exp(-((q[:, 2] + 0.066) / 0.016) ** 2 - (q[:, 0] / 0.026) ** 2) + 0.05 * ss(-0.06, -0.11, q[:, 2]) * chin) * front   # a small mouth, a small chin
    d[:, 0] += np.sign(q[:, 0]) * 0.003 * np.exp(-((q[:, 2] + 0.055) / 0.026) ** 2 - ((np.abs(q[:, 0]) - 0.056) / 0.022) ** 2) * front   # cheeks round and low
    d[:, 1] -= 0.003 * np.exp(-((q[:, 2] + 0.05) / 0.024) ** 2 - ((np.abs(q[:, 0]) - 0.038) / 0.02) ** 2) * front
    d[:, 1] -= 0.005 * np.exp(-((q[:, 2] - 0.05) / 0.028) ** 2 - (q[:, 0] / 0.05) ** 2) * front  # the forehead round
    up = ss(0.01, 0.08, q[:, 2]); d[:, 2] += 0.006 * up; d[:, 0] += q[:, 0] * 0.03 * up; d[:, 1] += 0.007 * ss(-0.05, 0.03, q[:, 1]) * ss(-0.05, 0.03, q[:, 2])
    neck = ss(-0.10, -0.14, q[:, 2]) * ss(-0.215, -0.17, q[:, 2]) * ss(0.085, 0.05, np.abs(q[:, 0])); d[:, 0] -= q[:, 0] * 0.12 * neck; d[:, 1] -= (q[:, 1] + 0.03) * 0.12 * neck
    for sx in (1, -1):
        c = ce * [sx, 1, 1]; v = P - c; w = np.exp(-(np.linalg.norm(v, axis=1) / 0.021) ** 2) * front; d += v * ((EYE_CHILD - 1) * w)[:, None]
    return P + d

def shape(V, face):
    """V in the base pose; only the head moves, fading out down the neck."""
    s = FACES[face]; e = EYE[s['base']]
    P = V.astype(float).copy(); rel = P - [0, 0, e[2]]; d = np.zeros_like(P)
    ax = np.abs(rel[:, 0]); sg = np.sign(rel[:, 0])
    for n, k in s['k'].items():
        c, r, m = F[n]
        w = np.exp(-((ax - c[0]) / r[0]) ** 2 - ((rel[:, 1] - c[1]) / r[1]) ** 2 - ((rel[:, 2] - c[2]) / r[2]) ** 2) * k / 1000
        if c[0] == 0: w = w  # on the middle line both sides are one push
        d[:, 0] += sg * w * m[0] * (np.clip(ax / 0.004, 0, 1)); d[:, 1] += w * m[1]; d[:, 2] += w * m[2]
    fade = np.clip((rel[:, 2] + 0.135) / 0.05, 0, 1); fade = fade * fade * (3 - 2 * fade)
    # the ears and the back of the head take only the overall proportions
    P += d * fade[:, None] * np.clip((-0.055 - rel[:, 1]) / 0.02, 0, 1)[:, None]
    piv = np.array([0, -0.06, e[2] - 0.075]); P = P + (P - piv) * (np.array(s['scale']) - 1) * fade[:, None]
    ce = (e - piv) * np.array(s['scale']) + piv; R = R_EYE
    if s.get('child'): P = child(P, ce, fade); R = R_EYE * EYE_CHILD
    # no lid inside the eye
    for sx in (1, -1):
        c = ce * [sx, 1, 1]; v = P - c; L = np.linalg.norm(v, axis=1)
        near = (np.linalg.norm(V - e * [sx, 1, 1], axis=1) < R_EYE * 1.9) & (v[:, 1] < -0.002)
        t = R + 0.0005; m = near & (L < t); P[m] = c + v[m] / L[m, None] * t
    return P

def eyes(b, face):
    s = FACES[face]; e = EYE[s['base']]; piv = np.array([0, -0.06, e[2] - 0.075]); ce = (e - piv) * np.array(s['scale']) + piv; k = EYE_CHILD if s.get('child') else 1.0
    return [(q - e * [sx, 1, 1]) * k + ce * [sx, 1, 1] for q, sx in ((b.eL, 1), (b.eR, -1))]
