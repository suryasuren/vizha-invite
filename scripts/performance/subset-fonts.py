"""Split shared Latin fonts without changing glyph outlines or fallback coverage.

Run with fonttools[woff] installed. Full fonts remain the source of truth and
serve extended characters; only the common Latin subset is generated here.
"""
import re
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen

ROOT = Path(__file__).resolve().parents[2]
FONTS = ROOT / 'public/assets/fonts'
CSS = ROOT / 'public/assets/fonts.css'
LATIN = list(range(128)) + [
    0xA0, 0xA9, 0xB0, 0xB7, 0xD7, 0x2022, 0x2039, 0x203A,
    0x2190, 0x2192, 0x2212, 0x2013, 0x2014, 0x2018, 0x2019,
    0x201C, 0x201D, 0x2026, 0x20B9,
]


def unicode_ranges(values):
    values = sorted(set(values))
    groups = []
    first = last = values[0]
    for value in values[1:]:
        if value == last + 1:
            last = value
        else:
            groups.append(
                f'U+{first:04X}' if first == last else f'U+{first:04X}-{last:04X}'
            )
            first = last = value
    groups.append(f'U+{first:04X}' if first == last else f'U+{first:04X}-{last:04X}')
    return ','.join(groups)


START = '/* Generated Latin subsets: scripts/performance/subset-fonts.py */'
END = '/* End generated Latin subsets */'

css = re.sub(
    re.escape(START) + r'.*?' + re.escape(END) + r'\n?',
    '', CSS.read_text(), flags=re.S,
)
blocks = []


def split(match):
    block = match.group()
    source = re.search(r'url\(/assets/fonts/((?:font-[0-9]|reference-[0-3])\.woff2)\)', block)
    if not source:
        return block
    block = re.sub(r'\s*unicode-range:[^;]+;', '', block)
    name = source.group(1)
    font = TTFont(FONTS / name, recalcTimestamp=False)
    options = subset.Options()
    options.layout_features = ['*']
    options.recalc_timestamp = False
    sub = subset.Subsetter(options=options)
    sub.populate(unicodes=LATIN)
    sub.subset(font)
    target = FONTS / ('latin-' + name)
    font.save(target)
    original = TTFont(FONTS / name)
    generated = TTFont(target)
    original_map, generated_map = original.getBestCmap(), generated.getBestCmap()
    expected = set(original_map).intersection(LATIN)
    remaining = set(original_map).difference(expected)
    assert expected and remaining, f'{name}: review empty font range'
    latin_range = unicode_ranges(expected)
    other_range = unicode_ranges(remaining)
    assert set(generated_map) == expected, f'{name}: character coverage changed'
    original_glyphs, generated_glyphs = original.getGlyphSet(), generated.getGlyphSet()
    for codepoint in expected:
        before, after = original_map[codepoint], generated_map[codepoint]
        assert original['hmtx'][before] == generated['hmtx'][after], (
            f'{name}: glyph metrics changed'
        )
        pens = [
            DecomposingRecordingPen(original_glyphs),
            DecomposingRecordingPen(generated_glyphs),
        ]
        original_glyphs[before].draw(pens[0])
        generated_glyphs[after].draw(pens[1])
        assert pens[0].value == pens[1].value, f'{name}: glyph outline changed'
    original.close()
    generated.close()
    font.close()
    blocks.append(
        block.replace(name, 'latin-' + name).replace(
            '\n}', f'\n  unicode-range: {latin_range};\n}}'
        )
    )
    return block.replace('\n}', f'\n  unicode-range: {other_range};\n}}')


css = re.sub(r'@font-face\s*\{[^}]+\}', split, css)
assert len(blocks) == 14, 'Shared font inventory changed; review subset coverage'
CSS.write_text(css.rstrip() + '\n\n' + START + '\n' + '\n'.join(blocks) + '\n' + END + '\n')
print(f'Generated {len(blocks)} Latin subsets; original fonts retained for extended characters.')
