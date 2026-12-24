# The cutting patterns: flat panels in metres, x across the body and z up as worn with the arms held out.
import numpy as np

def fcurves(id_data):
    ad = id_data.animation_data; act = ad.action
    if hasattr(act, 'fcurves') and len(getattr(act, 'fcurves', [])): return list(act.fcurves)
    out = []
    for l in act.layers:
        for s in l.strips:
            for cb in s.channelbags: out += list(cb.fcurves)
    return out

def bez(a, b, c, n=8):
    t = np.linspace(0, 1, n)[:, None]; a, b, c = map(np.array, (a, b, c))
    return ((1 - t) ** 2 * a + 2 * t * (1 - t) * b + t ** 2 * c).tolist()

def jacket(neck, drop, top, cuff_x, cuff_top, cuff_w, pit, half, hem_half, hem, vent, back):
    """One panel of a jacket cut in one with its sleeves; round the outline from the hem's right corner."""
    n = neck; nz = top
    side = bez([pit[0] + 0.09, pit[1] + 0.012], [half + 0.004, pit[1] + 0.004], [half, pit[1] - 0.09], 9)
    und = [[cuff_x, cuff_top - cuff_w], side[0]]
    nk = bez([n, nz], [n * 0.95, nz - drop * 0.95], [0, nz - drop], 9)
    L = []
    mir = lambda pl: [[-x, z] for x, z in pl][::-1]
    L.append(('hem', [[-hem_half, hem], [0, hem - 0.006], [hem_half, hem]]))
    L.append(('ventR', [[hem_half, hem], [hem_half + (half - hem_half) * vent[1], hem + vent[0]]]))
    L.append(('sideR', [L[-1][1][1]] + side[::-1]))
    L.append(('underR', [und[1], und[0]]))
    L.append(('cuffR', [[cuff_x, cuff_top - cuff_w], [cuff_x, cuff_top]]))
    L.append(('topR', [[cuff_x, cuff_top], [0.3, nz - 0.022], [n, nz]]))
    L.append(('neck', nk + mir(nk)[1:]))
    L += [(k.replace('R', 'L'), mir(p)) for k, p in reversed(L[1:6])]
    return L

SEW_J = [((0, k + s), (1, k + s)) for k in ('side', 'under', 'top') for s in 'RL']

def trousers(waist, hipz, half, crotch, hem, out_x, in_x):
    L = [('waist', [[waist, hipz], [-waist, hipz]])]
    o = [[-waist, hipz], [-half, 0.84], [-(half + out_x) / 2, 0.55], [-out_x, hem]]
    i = [[-in_x, hem], [-in_x * 0.7, 0.45], [-0.006, crotch - 0.03], [0, crotch]]
    L += [('outL', o), ('hemL', [[-out_x, hem], [-in_x, hem]]), ('inL', i)]
    mir = lambda pl: [[-x, z] for x, z in pl][::-1]
    return L + [('inR', mir(i)), ('hemR', [[in_x, hem], [out_x, hem]]), ('outR', mir(o))]
SEW_T = [((0, k + s), (1, k + s)) for k in ('out', 'in') for s in 'LR']

def cords(*bands):
    """[(from, to, share)]: bands of the pattern a cord or a waistband draws in by that share of their length."""
    def f(P2, side):
        w = np.zeros(len(P2))
        for z0, z1, k in bands: w = np.maximum(w, np.where((P2[:, 1] >= z0) & (P2[:, 1] <= z1), k, 0))
        return w
    return f
def skirt(top, bot, z1, z0):
    L = [('waist', [[top, z1], [-top, z1]]), ('sideL', [[-top, z1], [-bot, z0]]), ('hem', [[-bot, z0], [bot, z0]]), ('sideR', [[bot, z0], [top, z1]])]
    return L

def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def pill(s, S): return np.sqrt(1 - (1 - np.clip(s / S, 0, 1)) ** 2)
def puff_jacket(yf, yb):
    def f(P, s, sg):
        ax = np.abs(P[:, 0]); k = sstep(0.32, 0.2, ax)
        y = (0.066 + ((yf if sg < 0 else yb) - 0.066) * k) * pill(s, 0.085 + 0.045 * k)
        return np.stack([P[:, 0], sg * y - 0.004, P[:, 1] + 0.012], 1)
    return f
def puff_trousers(P, s, sg):
    k = sstep(0.62, 0.85, P[:, 1]); y = (0.1 + (0.19 - 0.1) * k) * pill(s, 0.1)
    x = P[:, 0] + np.sign(P[:, 0]) * np.maximum(0.8 - P[:, 1], 0) * np.tan(np.radians(9)) * sstep(0, 0.03, np.abs(P[:, 0]) + np.maximum(0.70 - P[:, 1], 0))
    return np.stack([x, sg * y, P[:, 1]], 1)
def puff_skirt(P, s, sg): return np.stack([P[:, 0] * 0.8, sg * (0.24 if sg < 0 else 0.22) * pill(s, 0.2) - 0.01, P[:, 1]], 1)

def bend_arm(b, V, k): return V
POSES = {}

GARMENTS = {
    # the working man's short jacket, opening down the front (对襟短衫)
    'mjacket': dict(who='male', panels=[('f', jacket(0.068, 0.07, 1.412, 0.695, 1.392, 0.165, (0.255, 1.185), 0.268, 0.282, 0.775, (0.12, 0.8), False), -0.21),
                                        ('b', jacket(0.068, 0.022, 1.412, 0.695, 1.392, 0.165, (0.255, 1.185), 0.268, 0.282, 0.775, (0.12, 0.8), True), 0.17)], sew=SEW_J, puff=puff_jacket(0.2, 0.16),
                    arms=[(1, 0.95), (30, 0.95), (50, 0.66), (75, 0.33)], frames=90),  # any lower and the wide sleeve is squeezed out of the armpit
    # wide trousers gathered on a cord, tied in at the ankle
    'mtrousers': dict(who='male', panels=[('f', trousers(0.27, 1.14, 0.3, 0.705, 0.035, 0.225, 0.012), -0.22), ('b', trousers(0.27, 1.14, 0.3, 0.705, 0.035, 0.225, 0.012), 0.2)], sew=SEW_T,
                      legs=[(1, 9), (36, 9), (58, 5)], noarms=True, frames=62, grav=(30, 42), ledge=1.018, shelf=0.032, friction=1.2, puff=puff_trousers, shrink=cords((1.11, 1.145, 0.52), (0.085, 0.105, 0.45))),
    # the women's jacket, closing to the right (大襟), narrow in the sleeve, belted by the skirt
    'wjacket': dict(who='female', panels=[('f', jacket(0.066, 0.062, 1.406, 0.632, 1.378, 0.135, (0.235, 1.2), 0.236, 0.262, 0.8, (0.12, 0.8), False), -0.22),
                                          ('b', jacket(0.066, 0.02, 1.406, 0.632, 1.378, 0.135, (0.235, 1.2), 0.236, 0.262, 0.8, (0.12, 0.8), True), 0.17)], sew=SEW_J, over=['wtrousers'], out=6, puff=puff_jacket(0.21, 0.14),
                    shrink=cords((1.0, 1.02, 0.18))),
    'wtrousers': dict(who='female', panels=[('f', trousers(0.25, 1.12, 0.315, 0.71, 0.065, 0.258, 0.008), -0.22), ('b', trousers(0.25, 1.12, 0.315, 0.71, 0.065, 0.258, 0.008), 0.2)], sew=SEW_T,
                      legs=[(1, 9), (36, 9), (60, 5)], noarms=True, frames=112, grav=(30, 42), ledge=1.018, friction=1.2, puff=puff_trousers, shrink=cords((1.09, 1.125, 0.47))),
    # the short pleated skirt (作裙) tied over it
    'wskirt': dict(who='female', panels=[('f', skirt(0.33, 0.35, 1.02, 0.49), -0.27), ('b', skirt(0.33, 0.35, 1.02, 0.49), 0.25)], sew=[((0, 'sideL'), (1, 'sideL')), ((0, 'sideR'), (1, 'sideR'))],
                   arms=[(1, 0.0)], noarms=True, puff=puff_skirt, over=['wtrousers', 'wjacket'], frames=110, shrink=cords((0.985, 1.02, 0.47))),
}
