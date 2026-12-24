"""Who is in the story and what they wear. Faces of real people are imagined; no portraits survive."""
import textures as T
import wardrobe as W
from body import Body
from figure import FINGERS, add_skin, join, skin_material

HANDS = ['hand_l', 'hand_r', *FINGERS]
TAN, PALE, DARK, OLD_TAN = (0.86, 0.7, 0.58), (0.97, 0.84, 0.75), (0.74, 0.57, 0.45), (0.8, 0.72, 0.62)

STERN = {
    'head-rectangular': 0.45, 'head-square': 0.25, 'chin-width-incr': 0.35, 'chin-prominent-incr': 0.35, 'chin-jaw-drop-incr': 0.2, 'chin-bones-incr': 0.5,
    'cheek-bones-incr': 0.55, 'cheek-volume-decr': 0.45, 'nose-hump-incr': 0.25, 'nose-scale-vert-incr': 0.2, 'nose-width3-decr': 0.35, 'nose-greek-incr': 0.35, 'nose-volume-decr': 0.2,
    'eyebrows-trans-down': 0.35, 'eyebrows-trans-forward': 0.45, 'eyebrows-angle-up': 0.4, 'eye-height2-incr': 0.4, 'eye-corner2-up': 0.45, 'eye-scale-incr': 0.25,
    'mouth-scale-horiz-incr': 0.2, 'mouth-angles-down': 0.2, 'mouth-upperlip-height-decr': 0.25, 'neck-scale-horiz-incr': 0.35, 'forehead-temple-decr': 0.2,
}
YOUNG = {
    'head-oval': 0.4, 'chin-width-incr': 0.15, 'chin-prominent-incr': 0.2, 'cheek-bones-incr': 0.3, 'cheek-volume-decr': 0.2, 'nose-width3-decr': 0.3, 'nose-greek-incr': 0.25,
    'eyebrows-trans-down': 0.15, 'eye-height2-incr': 0.5, 'eye-scale-incr': 0.35, 'eye-corner2-up': 0.25,
}
SLY = {
    'head-triangular': 0.45, 'chin-width-decr': 0.35, 'chin-prominent-incr': 0.3, 'cheek-bones-incr': 0.8, 'cheek-volume-decr': 0.8, 'nose-hump-incr': 0.5, 'nose-width3-decr': 0.5,
    'eyebrows-trans-down': 0.4, 'eyebrows-angle-up': 0.6, 'eye-height2-incr': 0.15, 'eye-corner2-up': 0.7, 'eye-scale-incr': 0.1, 'mouth-angles-up': 0.2, 'mouth-scale-horiz-incr': 0.3,
}
OLD = {
    'head-oval': 0.3, 'cheek-bones-incr': 0.6, 'cheek-volume-decr': 0.7, 'nose-hump-incr': 0.2, 'eyebrows-trans-down': 0.25, 'eye-height2-incr': 0.3, 'eye-scale-incr': 0.15,
    'chin-prominent-incr': 0.2, 'mouth-scale-horiz-incr': 0.2,
}
SOFT = {
    'head-oval': 0.6, 'chin-width-decr': 0.35, 'nose-width3-decr': 0.35, 'nose-scale-vert-decr': 0.1, 'nose-volume-decr': 0.3, 'eye-height2-incr': 0.6, 'eye-scale-incr': 0.55,
    'eye-corner2-up': 0.25, 'cheek-bones-incr': 0.2, 'mouth-scale-horiz-decr': 0.1, 'mouth-lowerlip-volume-incr': 0.2,
}


def macro(gender=1.0, age=0.55, muscle=0.65, weight=0.5, height=0.55, proportions=0.7, **more):
    return dict(gender=gender, age=age, muscle=muscle, weight=weight, height=height, proportions=proportions, **more)


# ---------------------------------------------------------------- materials


def cloth(name, base, motif=None):
    return T.material(name, T.cloth(base, motif, repeat=3 if motif else 2), 2.5)


def leather(name='leather', base=(0.3, 0.15, 0.09)):
    return T.material(name, T.leather(base), 2)


def plates(name, metal, cord, shiny=1.0, scale=False, seed=1):
    return T.material(name, T.lamellar(metal, cord, metal=shiny, scale_shape=scale, seed=seed), 7)


def hammered(name, base):
    return T.material(name, T.hammered(base), 2)


def hair_of(kind):
    base = {'black': (0.085, 0.07, 0.065), 'grey': (0.46, 0.44, 0.42), 'white': (0.82, 0.8, 0.76)}[kind]
    return T.material('hair_' + kind, T.strands(base), 5)


def plume_of(name, base):
    return T.material(name, T.strands(base), 3)


# ---------------------------------------------------------------- outfits


def finish(b, f, name, tone, contrast=0.9, bare=(), low=0.09):
    skin = skin_material(b.skin, tone, contrast, person=b)
    add_skin(b, skin, dict(bones=['head', 'neck_01', *HANDS, *bare], above=f.neck_z - low, width=0.12))
    return b, join(b, name)


def face(f, hair='black', angle=0.3, thick=0.0044, beard=None, length=0.03):
    h = hair_of(hair)
    W.brows(f, h, angle=angle, thick=thick)
    if beard:
        W.beard(f, h, beard, length)


def armoured(f, *, under, main, second, trim, sash, scarf=None, cape=None, boots=None, sword=True, lames=4, size=1.0):
    W.tunic(f, under)
    W.sleeves(f, under, wide=0.035, offset=0.016)
    W.trousers(f, cloth('trousers', (0.13, 0.08, 0.08)), offset=0.012)
    W.boots(f, boots or leather(), trim)
    W.skirt(f, under, f.knee - 0.12, flare=0.09)
    W.tassets(f, second, trim)
    W.cuirass(f, main, trim)
    W.belt(f, sash, offset=0.052)
    W.pauldrons(f, second, trim, lames=lames, size=size)
    W.bracers(f, W.gold(2), trim)
    if cape:
        W.cape(f, cape)
    if scarf:
        W.scarf(f, scarf)
    if sword:
        W.sword(f, trim)
        W.drawn(f, trim)


def court_robe(f, main, lining, sash, wide=0.16, long=0.05, boots=True, vest=None):
    W.tunic(f, main, offset=0.02)
    W.sleeves(f, lining, wide=wide * 0.55, offset=0.012)
    W.sleeves(f, main, wide=wide, offset=0.022, length=0.97)
    W.skirt(f, lining, long, flare=0.1, base=0.015, seed=4)
    W.skirt(f, main, long + 0.07, flare=0.13, base=0.026, folds_by=0.022, seed=2)
    W.collar(f, lining, width=0.055, offset=0.02)
    W.belt(f, sash, width=0.085, offset=0.036)
    if boots:
        W.boots(f, leather('shoe', (0.08, 0.06, 0.06)))


def commoner(f, main, trousers, sash, *, sleeves=0.72, collar=None, crossed=True, trouser_to=0.35, hem=None, boots=None, wide=0.045):
    W.tunic(f, main, offset=0.016)
    W.sleeves(f, main, wide=wide, offset=0.016, length=sleeves)
    W.trousers(f, trousers, to=trouser_to, offset=0.026)
    W.skirt(f, main, hem or f.hip - 0.2, flare=0.045, folds_by=0.012, base=0.048)
    if crossed:
        W.collar(f, collar or main, offset=0.016)
    W.belt(f, sash, width=0.055, offset=0.034, buckle=False)
    if boots:
        W.boots(f, boots, offset=0.036)


# ---------------------------------------------------------------- people


def ngo_quyen(fine):
    b = Body(macro(age=0.6, muscle=0.82, weight=0.55, height=0.68, proportions=0.8), STERN, 'middleage_asian_male', fine)
    f = W.Fit(b)
    red, gold = cloth('redCloth', (0.62, 0.045, 0.05)), W.gold_plain()
    dark = plates('darkPlates', (0.34, 0.2, 0.15), (0.75, 0.5, 0.2), 0.7, seed=4)
    armoured(f, under=cloth('under', (0.42, 0.04, 0.06), (0.85, 0.58, 0.24)), main=plates('plates', (0.93, 0.68, 0.32), (0.5, 0.04, 0.04)), second=dark, trim=gold,
             sash=leather('sash', (0.45, 0.05, 0.04)), scarf=red, cape=red)
    W.helmet(f, hammered('bowl', (0.42, 0.27, 0.18)), gold, plume=plume_of('plume', (0.85, 0.05, 0.03)), guard=dark)
    face(f, angle=0.46, thick=0.0046, beard='general')
    return finish(b, f, 'ngo-quyen', TAN)


def duong_dinh_nghe(fine):
    b = Body(macro(age=0.82, muscle=0.7, weight=0.62, height=0.6), {**STERN, 'cheek-volume-decr': 0.2, 'eyebrows-angle-up': 0.1, 'mouth-angles-down': 0.0}, 'old_asian_male', fine)
    f = W.Fit(b)
    gold = W.gold_plain()
    armoured(f, under=cloth('under', (0.1, 0.17, 0.13), (0.7, 0.55, 0.26)), main=plates('plates', (0.62, 0.42, 0.26), (0.16, 0.26, 0.2), 0.9), second=plates('second', (0.22, 0.26, 0.23), (0.7, 0.5, 0.22), 0.7, seed=3),
             trim=gold, sash=leather('sash', (0.22, 0.12, 0.07)), cape=cloth('cape', (0.09, 0.2, 0.15)), scarf=cloth('scarf', (0.72, 0.6, 0.4)))
    W.scalp(f, hair_of('grey'), band=gold)
    W.headband(f, cloth('band', (0.09, 0.2, 0.15)), width=0.026)
    face(f, 'grey', angle=0.16, thick=0.005, beard='long', length=0.1)
    return finish(b, f, 'duong-dinh-nghe', OLD_TAN, 0.7)


def kieu_cong_tien(fine):
    b = Body(macro(age=0.66, muscle=0.6, weight=0.42, height=0.62), SLY, 'middleage_asian_male', fine)
    f = W.Fit(b)
    trim = hammered('trimSteel', (0.62, 0.55, 0.46))
    second = plates('second', (0.16, 0.13, 0.17), (0.42, 0.2, 0.46), 0.8, seed=5)
    armoured(f, under=cloth('under', (0.13, 0.08, 0.17), (0.5, 0.44, 0.5)), main=plates('plates', (0.27, 0.25, 0.29), (0.42, 0.16, 0.42), 0.95), second=second, trim=trim,
             sash=leather('sash', (0.1, 0.07, 0.09)), cape=cloth('cape', (0.11, 0.07, 0.14)))
    W.scalp(f, hair_of('black'), band=trim)
    W.headband(f, leather('band', (0.12, 0.08, 0.1)), width=0.03, tails=False)
    face(f, angle=0.55, thick=0.0036, beard='thin', length=0.045)
    return finish(b, f, 'kieu-cong-tien', (0.9, 0.74, 0.6))


def duong_thi(fine):
    b = Body(macro(gender=0.0, age=0.5, muscle=0.45, weight=0.45, height=0.45, cupsize=0.35, firmness=0.6), SOFT, 'young_asian_female', fine)
    f = W.Fit(b)
    gold = W.gold_plain()
    court_robe(f, cloth('robe', (0.55, 0.09, 0.12), (0.9, 0.66, 0.3)), cloth('lining', (0.9, 0.8, 0.62)), cloth('sash', (0.12, 0.3, 0.27), (0.85, 0.65, 0.3)), wide=0.15, long=0.03)
    h = hair_of('black')
    W.scalp(f, h, offset=0.017, band=gold, line=-0.06, long_back=True)
    W.hair_ornaments(f, gold)
    W.brows(f, h, angle=0.16, thick=0.0017, y=0.025)
    return finish(b, f, 'duong-thi', PALE, 0.4)


def luu_cung(fine):
    b = Body(macro(age=0.68, muscle=0.5, weight=0.72, height=0.55), {**SLY, 'cheek-volume-decr': 0.0, 'cheek-bones-incr': 0.3, 'head-triangular': 0.0, 'head-round': 0.4, 'chin-width-decr': 0.0}, 'middleage_asian_male', fine)
    f = W.Fit(b)
    court_robe(f, cloth('robe', (0.78, 0.52, 0.12), (0.62, 0.1, 0.06)), cloth('lining', (0.5, 0.05, 0.05)), T.material('sash', T.leather((0.35, 0.05, 0.04)), 2), wide=0.2)
    h = hair_of('black')
    W.scalp(f, h, bun=False)
    W.official_hat(f, cloth('gauze', (0.05, 0.045, 0.05)), crown=True)
    face(f, angle=0.45, thick=0.004, beard='long', length=0.06)
    return finish(b, f, 'luu-cung', PALE)


def tieu_ich(fine):
    b = Body(macro(age=0.9, muscle=0.4, weight=0.4, height=0.5), OLD, 'old_asian_male', fine)
    f = W.Fit(b)
    court_robe(f, cloth('robe', (0.27, 0.1, 0.22), (0.62, 0.48, 0.5)), cloth('lining', (0.82, 0.77, 0.68)), leather('sash', (0.12, 0.08, 0.07)), wide=0.17)
    h = hair_of('white')
    W.scalp(f, h, bun=False)
    W.official_hat(f, cloth('gauze', (0.05, 0.045, 0.05)))
    face(f, 'white', angle=0.05, thick=0.0045, beard='long', length=0.13)
    return finish(b, f, 'tieu-ich', (0.92, 0.88, 0.82), 0.7)


def hoang_thao(fine):
    b = Body(macro(age=0.46, muscle=0.6, weight=0.48, height=0.6), {**YOUNG, 'eyebrows-angle-up': 0.5, 'eye-corner2-up': 0.5, 'mouth-angles-up': 0.25}, 'young_asian_male', fine)
    f = W.Fit(b)
    gold = W.gold_plain()
    blue = cloth('cape', (0.08, 0.16, 0.42))
    second = plates('second', (0.72, 0.75, 0.8), (0.1, 0.2, 0.5), seed=6)
    armoured(f, under=cloth('under', (0.1, 0.17, 0.38), (0.78, 0.7, 0.5)), main=plates('plates', (0.8, 0.82, 0.86), (0.12, 0.22, 0.5)), second=second, trim=gold, sash=leather('sash', (0.1, 0.14, 0.3)), cape=blue, scarf=blue)
    W.helmet(f, hammered('bowl', (0.75, 0.77, 0.82)), gold, plume=plume_of('plume', (0.9, 0.9, 0.94)), guard=second)
    face(f, angle=0.36, thick=0.0036)
    return finish(b, f, 'hoang-thao', PALE)


def viet_soldier(name, shirt, band, targets=YOUNG, age=0.48, tone=TAN, weapon=None, vest=True, beard=None, m=None):
    def build(fine):
        b = Body(macro(age=age, muscle=0.7, weight=0.46, height=0.5, **(m or {})), targets, 'young_asian_male', fine)
        f = W.Fit(b)
        main = cloth('shirt', shirt)
        commoner(f, main, cloth('trousers', (0.2, 0.14, 0.1)), cloth('sash', band), collar=cloth('collar', (0.72, 0.62, 0.46)), sleeves=0.86, trouser_to=0.1, hem=f.knee + 0.06, crossed=not vest, boots=leather('shoe', (0.28, 0.18, 0.11)))
        if vest:
            hide = plates('hide', (0.42, 0.25, 0.14), (0.16, 0.08, 0.05), 0.0, seed=7)
            trim = leather('strap', (0.24, 0.12, 0.07))
            W.cuirass(f, hide, trim, offset=0.032, discs=False, gorget=False)
            W.disc(f, f.shoulder - 0.15, 0.062, 0.016, 0.062, bone='spine_03')
            W.pauldrons(f, hide, trim, lames=3, size=0.85, cap=False)
            W.bracers(f, trim, trim)
        W.scalp(f, hair_of('black'), band=cloth('sash', band))
        W.headband(f, cloth('sash', band), width=0.03)
        if weapon == 'spear':
            W.spear(f)
        elif weapon == 'sword':
            W.sword(f, hammered('bronze', (0.72, 0.48, 0.25)))
            W.drawn(f, hammered('bronze', (0.72, 0.48, 0.25)))
        face(f, angle=0.24, thick=0.0042, beard=beard)
        return finish(b, f, name, tone)

    return build


def han_soldier(fine):
    b = Body(macro(age=0.55, muscle=0.7, weight=0.52, height=0.55), {**STERN, 'eyebrows-angle-up': 0.2}, 'middleage_asian_male', fine)
    f = W.Fit(b)
    steel = hammered('steelTrim', (0.5, 0.52, 0.56))
    second = plates('second', (0.4, 0.43, 0.48), (0.08, 0.14, 0.32), seed=8)
    W.tunic(f, cloth('under', (0.1, 0.15, 0.3)))
    W.sleeves(f, cloth('under', (0.1, 0.15, 0.3)), wide=0.03, offset=0.016)
    W.trousers(f, cloth('trousers', (0.1, 0.1, 0.13)), offset=0.012)
    W.boots(f, leather('shoe', (0.12, 0.09, 0.08)))
    W.skirt(f, cloth('under', (0.1, 0.15, 0.3)), f.knee - 0.04, flare=0.07)
    W.tassets(f, second, steel, length=f.knee + 0.16)
    W.cuirass(f, second, steel, discs=False, gorget=False)
    W.belt(f, leather('sash', (0.14, 0.09, 0.07)), offset=0.05, buckle=False)
    W.pauldrons(f, second, steel, lames=3, size=0.9, cap=False)
    W.helmet(f, hammered('bowl', (0.42, 0.45, 0.5)), steel, plume=plume_of('plume', (0.1, 0.2, 0.55)), crest=False, guard=second)
    W.spear(f)
    face(f, angle=0.3, beard='thin', length=0.02)
    return finish(b, f, 'linh-han', PALE)


def lao_chai(fine):
    b = Body(macro(age=0.92, muscle=0.62, weight=0.32, height=0.4), OLD, 'old_asian_male', fine)
    f = W.Fit(b)
    commoner(f, cloth('shirt', (0.34, 0.22, 0.14)), cloth('trousers', (0.17, 0.12, 0.09)), cloth('sash', (0.5, 0.4, 0.27)), sleeves=0.62, trouser_to=0.55)
    h = hair_of('white')
    W.scalp(f, h, bun=False)
    W.conical_hat(f, T.material('straw', T.wood((0.84, 0.69, 0.42)), 3))
    face(f, 'white', angle=0.0, thick=0.0045, beard='long', length=0.09)
    return finish(b, f, 'lao-chai', (0.7, 0.6, 0.5), 0.7, bare=('lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'))


def may(fine):
    b = Body(macro(gender=0.0, age=0.46, muscle=0.6, weight=0.42, height=0.42, cupsize=0.3, firmness=0.6), {**SOFT, 'cheek-bones-incr': 0.35}, 'young_asian_female', fine)
    f = W.Fit(b)
    red = cloth('sash', (0.6, 0.14, 0.09))
    commoner(f, cloth('shirt', (0.36, 0.2, 0.13)), cloth('trousers', (0.12, 0.09, 0.09)), red, sleeves=0.7, collar=cloth('collar', (0.86, 0.74, 0.55)), trouser_to=0.45, hem=f.hip - 0.12)
    h = hair_of('black')
    W.scalp(f, h, offset=0.016, band=red, bun_low=True, line=-0.04)
    W.headband(f, red, width=0.024, low=0.42)
    W.brows(f, h, angle=0.18, thick=0.002, y=0.025)
    return finish(b, f, 'may', (0.9, 0.72, 0.58), 0.5, bare=('lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r', 'ball_l', 'ball_r'))


PEOPLE = {
    'ngo-quyen': ngo_quyen,
    'duong-dinh-nghe': duong_dinh_nghe,
    'kieu-cong-tien': kieu_cong_tien,
    'duong-thi': duong_thi,
    'luu-cung': luu_cung,
    'tieu-ich': tieu_ich,
    'hoang-thao': hoang_thao,
    'nghia-binh': viet_soldier('nghia-binh', (0.18, 0.22, 0.26), (0.62, 0.42, 0.16), weapon='sword'),
    'tuong': viet_soldier('tuong', (0.36, 0.17, 0.1), (0.62, 0.07, 0.05), targets={**YOUNG, 'head-round': 0.4, 'cheek-volume-decr': 0.0, 'nose-width3-decr': 0.0, 'mouth-angles-up': 0.35, 'mouth-scale-horiz-incr': 0.25}, weapon='sword'),
    'linh-viet': viet_soldier('linh-viet', (0.4, 0.27, 0.16), (0.58, 0.08, 0.06), targets=OLD, age=0.58, tone=DARK, weapon='spear', beard='thin'),
    'linh-han': han_soldier,
    'lao-chai': lao_chai,
    'may': may,
}
