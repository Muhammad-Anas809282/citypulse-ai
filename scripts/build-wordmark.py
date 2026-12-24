"""Outlines the name "CityPulse AI" for the loading screen, which is painted before any font has arrived.

Run from the project folder, only when the lockup in Logo.tsx changes: python scripts/build-wordmark.py
Needs fonttools and brotli. Writes src/boot/wordmark.ts.
"""
from fontTools.misc.transform import Transform
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

SPACING = -0.03  # em, as in Logo.tsx
font = instantiateVariableFont(TTFont('node_modules/@fontsource-variable/archivo/files/archivo-latin-wdth-normal.woff2'), {'wght': 650, 'wdth': 108})
em = font['head'].unitsPerEm
glyphs, names, metrics = font.getGlyphSet(), font.getBestCmap(), font['hmtx']
kerning = {}
if 'GPOS' in font:
    for lookup in font['GPOS'].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            sub = getattr(sub, 'ExtSubTable', sub)
            if sub.LookupType != 2:
                continue
            cover = sub.Coverage.glyphs
            for a in cover:
                if sub.Format == 1:
                    for pair in sub.PairSet[cover.index(a)].PairValueRecord:
                        if pair.Value1:
                            kerning.setdefault((a, pair.SecondGlyph), getattr(pair.Value1, 'XAdvance', 0) or 0)
                else:
                    row = sub.Class1Record[sub.ClassDef1.classDefs.get(a, 0)].Class2Record
                    for b in set(names.values()):
                        value = row[sub.ClassDef2.classDefs.get(b, 0)].Value1
                        if value:
                            kerning.setdefault((a, b), getattr(value, 'XAdvance', 0) or 0)

scale = 100 / em
x, before, parts = 0.0, None, {'city': '', 'ai': ''}
text = 'CityPulse AI'
for i, char in enumerate(text):
    glyph = names[ord(char)]
    x += kerning.get((before, glyph), 0) * scale
    pen = SVGPathPen(glyphs, ntos=lambda n: f'{n:.1f}'.rstrip('0').rstrip('.'))
    glyphs[glyph].draw(TransformPen(pen, Transform(scale, 0, 0, -scale, x, 78)))
    parts['ai' if i >= 10 else 'city'] += pen.getCommands()
    x += metrics[glyph][0] * scale + SPACING * 100
    before = glyph
width = round(x - SPACING * 100, 1)
with open('src/boot/wordmark.ts', 'w', encoding='utf8', newline='\n') as out:
    out.write('/** Made by scripts/build-wordmark.py from Archivo. The name as outlines, 100 units to the em, baseline at 78. */\n')
    out.write(f"export const wordmark = {{\n  width: {width},\n  city: '{parts['city']}',\n  ai: '{parts['ai']}',\n}}\n")
print(width, {k: len(v) for k, v in parts.items()})
