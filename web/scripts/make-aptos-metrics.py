"""
Builds "DocsApp Metric Sans": Liberation Sans outlines (SIL OFL 1.1) re-spaced so every character
advances exactly as far as in Aptos, Word's default font since 2023, with Word's line metrics.
Android has no Aptos (it is proprietary and cannot ship), and the narrower Carlito fallback made DOCX
pages hold more text than in Word, pulling content from the next page up.

Only numbers are read from Aptos (advance widths, vertical metrics); no Aptos outlines are used.
Needs the Aptos cloud fonts installed with Office. Output is committed, so this only reruns when the
mapping changes:

    python -I scripts/make-aptos-metrics.py <Aptos dir> <Aptos Display dir> <Liberation Sans dir> <out dir>
"""
import sys
from pathlib import Path

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

FAMILY = "DocsApp Metric Sans"
# Latin, Latin-1, Latin Extended-A (Turkish), general punctuation, currency (₺), arrows, minus.
UNICODES = [
    *range(0x20, 0x7F), *range(0xA0, 0x180), *range(0x2000, 0x2070), *range(0x20A0, 0x20D0),
    0x2116, 0x2122, *range(0x2190, 0x2194), 0x2212,
]
STYLES = {  # our style -> (Liberation file, Aptos style name to read widths from)
    "Regular": ("LiberationSans-Regular.ttf", "Regular"),
    "Bold": ("LiberationSans-Bold.ttf", "Bold"),
    "Italic": ("LiberationSans-Italic.ttf", "Italic"),
    # Office installs no Aptos Bold Italic; its advances follow Bold closely.
    "BoldItalic": ("LiberationSans-BoldItalic.ttf", "Bold"),
}


def aptos_faces(directory: Path) -> dict:
    faces = {}
    for path in directory.glob("*.ttf"):
        font = TTFont(path)
        style = font["name"].getDebugName(2) or "Regular"
        faces[style.replace(" ", "")] = font
    return faces


def respace(base: TTFont, widths: TTFont, original: TTFont) -> TTFont:
    """
    Scales each mapped glyph horizontally so its advance equals the Aptos advance for that character.
    Every glyph is redrawn from the untouched [original] and decomposed: a composite such as "ö" (o +
    dieresis) must not pick up its parts' new scale on top of its own.
    """
    upm_ratio = base["head"].unitsPerEm / widths["head"].unitsPerEm
    width_cmap = widths.getBestCmap()
    source = original.getGlyphSet()
    glyf, hmtx = base["glyf"], base["hmtx"]
    targets = {}
    for code, name in original.getBestCmap().items():
        if code in width_cmap and name not in targets:
            targets[name] = round(widths["hmtx"][width_cmap[code]][0] * upm_ratio)
    for name in original.getGlyphOrder():
        advance = original["hmtx"][name][0]
        target = targets.get(name, advance)
        scale = target / advance if advance else 1
        outline = DecomposingRecordingPen(source)
        source[name].draw(outline)
        pen = TTGlyphPen(None)
        outline.replay(TransformPen(pen, (scale, 0, 0, 1, 0, 0)))
        glyph = pen.glyph()
        glyph.recalcBounds(glyf)
        glyf[name] = glyph
        hmtx[name] = (target, getattr(glyph, "xMin", 0))
    return base


def word_line_box(font: TTFont) -> tuple[int, int]:
    """
    Ascent and descent of the line box Word builds for a font: the typo metrics (plus line gap) when the
    font sets USE_TYPO_METRICS, as Aptos does, otherwise usWinAscent/usWinDescent. Measured in Word:
    Aptos 12pt single = 14.65pt = 1.2207em, and multiples scale it linearly.
    """
    os2 = font["OS/2"]
    if os2.fsSelection & (1 << 7):
        gap = os2.sTypoLineGap
        return os2.sTypoAscender + gap - gap // 2, -os2.sTypoDescender + gap // 2
    return os2.usWinAscent, os2.usWinDescent


def set_line_metrics(font: TTFont, widths: TTFont) -> None:
    """Give every metric table Word's line box, so the editor (font box x size x multiple) matches Word."""
    ratio = font["head"].unitsPerEm / widths["head"].unitsPerEm
    ascent, descent = (round(v * ratio) for v in word_line_box(widths))
    os2, hhea = font["OS/2"], font["hhea"]
    os2.usWinAscent, os2.usWinDescent = ascent, descent
    os2.sTypoAscender, os2.sTypoDescender, os2.sTypoLineGap = ascent, -descent, 0
    os2.version = max(os2.version, 4)  # USE_TYPO_METRICS is defined from version 4
    os2.fsSelection |= 1 << 7  # USE_TYPO_METRICS
    hhea.ascent, hhea.descent, hhea.lineGap = ascent, -descent, 0


def rename(font: TTFont, family: str, style: str) -> None:
    name = font["name"]
    name.names = [n for n in name.names if n.nameID not in (1, 2, 3, 4, 6, 16, 17, 21, 22)]
    full = f"{family} {style}" if style != "Regular" else family
    for name_id, value in {1: family, 2: style, 3: f"DocsApp:{full}", 4: full, 6: full.replace(" ", "")}.items():
        name.setName(value, name_id, 3, 1, 0x409)
    name.setName("Derived from Liberation Sans (SIL OFL 1.1); advance widths and line metrics set for Word layout.", 10, 3, 1, 0x409)


def strip(font: TTFont, path: Path) -> None:
    """Subset to Latin/Turkish, drop hinting (outlines were rescaled) and kerning/ligatures (Word applies neither by default)."""
    options = Options()
    options.hinting = False
    options.layout_features = []
    options.name_IDs = ["*"]
    options.notdef_outline = True
    subsetter = Subsetter(options)
    subsetter.populate(unicodes=UNICODES)
    subsetter.subset(font)
    for table in ("GPOS", "GSUB", "kern", "fpgm", "prep", "cvt ", "gasp", "hdmx", "LTSH", "VDMX"):
        if table in font:
            del font[table]
    font.save(path)


def main() -> None:
    aptos_dir, display_dir, liberation_dir, out_dir = map(Path, sys.argv[1:5])
    out_dir.mkdir(parents=True, exist_ok=True)
    for family_suffix, source in (("", aptos_faces(aptos_dir)), (" Display", aptos_faces(display_dir))):
        family = FAMILY + family_suffix
        for style, (liberation_file, aptos_style) in STYLES.items():
            widths = source.get(aptos_style) or source["Regular"]
            outlines = liberation_dir / liberation_file
            font = respace(TTFont(outlines), widths, TTFont(outlines))
            set_line_metrics(font, widths)
            rename(font, family, style)
            out = out_dir / f"{family.replace(' ', '')}-{style}.ttf"
            strip(font, out)
            print(out.name, out.stat().st_size)


if __name__ == "__main__":
    main()
