"""Cuts the full Material Symbols font (4 MB) down to the icons the app uses.

    npm i --no-save material-symbols && pip install fonttools brotli
    python3 scripts/build-icon-font.py node_modules/material-symbols/material-symbols-outlined.woff2

Run it after using an icon that isn't in public/fonts/icons.txt yet; the build
stops and says so when that happens.
"""
import glob, re, sys
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont
from fontTools.varLib import instancer

COMMON = '''add add_circle alarm arrow_back arrow_forward arrow_upward arrow_downward attach_file bookmark bolt calendar_month call
cancel chat check check_circle chevron_left chevron_right close coffee delete done download edit error event expand_less expand_more
favorite filter_list flag forum group groups help home image info key link local_cafe location_on lock login logout mail menu more_horiz
more_vert near_me notifications open_in_new pause person person_add phone photo_camera play_arrow privacy_tip public refresh remove reply
report save schedule search security send settings share shield sms star swap_horiz sync thumb_up today tune undo upload verified
verified_user videocam visibility visibility_off volume_up warning wifi_off'''.split()

font = TTFont(sys.argv[1])
cmap = font.getBestCmap()
letter = {g: chr(c) for c, g in cmap.items() if c < 128}
words = set(COMMON)
for f in glob.glob('src/haply/*.ts*'):
    if 'generatedProfiles' not in f:
        words |= set(re.findall(r"['\"]([a-z][a-z0-9_]+)['\"]", open(f).read()))

names, glyphs = set(), set()
for lookup in font['GSUB'].table.LookupList.Lookup:
    for st in lookup.SubTable:
        st = getattr(st, 'ExtSubTable', st)
        if not hasattr(st, 'ligatures'):
            continue
        for first, ligs in list(st.ligatures.items()):
            keep = []
            for lig in ligs:
                name = ''.join(letter.get(g, '?') for g in [first] + lig.Component)
                if name in words:
                    keep.append(lig); names.add(name); glyphs.add(lig.LigGlyph)
            if keep: st.ligatures[first] = keep
            else: del st.ligatures[first]

o = Options(); o.layout_features = ['*']; o.flavor = 'woff2'; o.layout_closure = True
s = Subsetter(o); s.populate(glyphs=glyphs, text='abcdefghijklmnopqrstuvwxyz0123456789_ '); s.subset(font)
axes = {a.axisTag for a in font['fvar'].axes}
instancer.instantiateVariableFont(font, {k: v for k, v in dict(wght=400, GRAD=0, opsz=24).items() if k in axes}, inplace=True)
font.flavor = 'woff2'; font.save('public/fonts/icons.woff2')
open('public/fonts/icons.txt', 'w').write('\n'.join(sorted(names)) + '\n')
print(len(names), 'icons')
