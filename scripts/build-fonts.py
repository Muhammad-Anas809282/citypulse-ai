"""Makes the small heading font, a small Urdu font for the city's name, and the stand-ins that hold its place while it is on its way.

Run from the project folder, only when the type changes: python scripts/build-fonts.py
Needs fonttools and brotli, and Arial (Windows or macOS) to measure the stand-ins.
Writes two files in src/assets/fonts, and src/styles/fonts.css.

Archivo has 81 widths and 800 weights. Headings use one width, 108%, and weights 600 to 650. That is 22 KB, not 90.
The public pages show two pieces of Urdu, the name and one button. The whole Nastaliq font is 159 KB for each weight,
so it is only fetched once somebody writes or reads Urdu.
"""
import os
import re
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

FILES = 'node_modules/@fontsource-variable/'
source = FILES + 'archivo/files/archivo-latin-wdth-normal.woff2'
target = 'src/assets/fonts/archivo-headings.woff2'
small = instantiateVariableFont(TTFont(source), {'wght': (600, 650), 'wdth': 108})
small.flavor = 'woff2'
small.save(target)

# The fixed Urdu words. Text with other letters falls back to the whole font.
URDU = 'سٹی پلس کراچی اردو'
options = subset.Options()
options.flavor, options.layout_features = 'woff2', ['*']
urdu = subset.load_font('node_modules/@fontsource/noto-nastaliq-urdu/files/noto-nastaliq-urdu-arabic-400-normal.woff2', options)
subsetter = subset.Subsetter(options)
subsetter.populate(text=URDU + ' ')
subsetter.subset(urdu)
subset.save_font(urdu, 'src/assets/fonts/urdu-name.woff2', options)

SAMPLE = 'Tell Karachi what is broken. Watch it get fixed. Reports, repairs and the people who answer for them, street by street.'


def width(font):
    names, metrics = font.getBestCmap(), font['hmtx']
    return sum(metrics[names[ord(c)]][0] for c in SAMPLE) / font['head'].unitsPerEm


def stand_in(name, real, local_file, local_names, letter=0.0):
    """Arial, stretched until a line of it is as long as a line of the real font."""
    ratio = width(real) / width(TTFont(local_file))
    em, hhea = real['head'].unitsPerEm, real['hhea']
    part = lambda value: f'{abs(value) / em / ratio * 100:.1f}%'
    src = ', '.join(f"local('{n}')" for n in local_names)
    return (f"@font-face {{\n  font-family: '{name}';\n  src: {src};\n  size-adjust: {ratio * 100:.1f}%;\n"
            f'  ascent-override: {part(hhea.ascent)};\n  descent-override: {part(hhea.descent)};\n  line-gap-override: 0%;\n}}\n')


windows = 'C:/Windows/Fonts/'
heading = instantiateVariableFont(TTFont(source), {'wght': 650, 'wdth': 108})
body = instantiateVariableFont(TTFont(FILES + 'public-sans/files/public-sans-latin-wght-normal.woff2'), {'wght': 400})
faces = re.findall(r'@font-face\s*\{[^}]*\}', open(FILES + 'archivo/wdth.css', encoding='utf8').read())
latin = next(face for face in faces if 'archivo-latin-wdth-normal.woff2' in face)
reach = re.search(r'unicode-range:\s*([^;]+);', latin).group(1)
with open('src/styles/fonts.css', 'w', encoding='utf8', newline='\n') as out:
    out.write('/* Made by scripts/build-fonts.py. Do not edit by hand. */\n\n')
    out.write("/* Archivo for headings, in the one width and the weights in use. Licence: src/assets/fonts/archivo-LICENSE.txt */\n")
    out.write("@font-face {\n  font-family: 'Archivo Variable';\n  font-style: normal;\n  font-display: swap;\n  font-weight: 600 650;\n  font-stretch: 108%;\n"
              f"  src: url('../assets/fonts/archivo-headings.woff2') format('woff2-variations');\n  unicode-range: {reach};\n}}\n\n")
    letters = ','.join(f'U+{ord(c):04X}' for c in sorted(set(URDU) - {' '}))
    out.write('/* The name of the city in Urdu, and the button that says Urdu. Licence: src/assets/fonts/noto-nastaliq-urdu-LICENSE.txt */\n')
    out.write("@font-face {\n  font-family: 'Urdu Name';\n  font-style: normal;\n  font-display: swap;\n  font-weight: 400 700;\n"
              f"  src: url('../assets/fonts/urdu-name.woff2') format('woff2');\n  unicode-range: U+0020,{letters};\n}}\n\n")
    out.write('/* Stand-ins. If a font is late, Arial takes exactly its room, so nothing moves when it arrives. */\n')
    out.write(stand_in('Heading stand-in', heading, windows + 'arialbd.ttf', ['Arial Bold', 'Arial-BoldMT', 'Arial']))
    out.write(stand_in('Body stand-in', body, windows + 'arial.ttf', ['Arial', 'ArialMT']))
print(os.path.getsize(source), '->', os.path.getsize(target))
