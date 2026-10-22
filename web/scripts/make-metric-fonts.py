"""
Builds metric-compatible stand-ins for proprietary Office fonts Android lacks: Liberation Sans outlines
(SIL OFL 1.1) re-spaced so every character advances exactly as far as in the original, with the line box
Office builds for it. Without them, documents fall back to fonts of other widths and text reflows: DOCX
pages pulled lines up from the next page (Aptos), slides overflowed their text boxes (Tw Cen MT).

Only numbers are read from the originals (advance widths, vertical metrics); none of their outlines are
used. Needs the fonts installed with Office. Output is committed, so this only reruns when the mapping changes:

    python -I scripts/make-metric-fonts.py aptos <Aptos dir> <Aptos Display dir> <Liberation Sans dir> <out dir>
    python -I scripts/make-metric-fonts.py twcen <Windows Fonts dir> <Liberation Sans dir> <out dir>
"""
import sys
import unicodedata
from pathlib import Path

from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.subset import Options, Subsetter
from fontTools.ttLib import TTFont

# Latin, Latin-1, Latin Extended-A (Turkish), general punctuation, currency (₺), arrows, minus.
UNICODES = [
    *range(0x20, 0x7F), *range(0xA0, 0x180), *range(0x2000, 0x2070), *range(0x20A0, 0x20D0),
    0x2116, 0x2122, *range(0x2190, 0x2194), 0x2212,
]
LIBERATION = {
    "Regular": "LiberationSans-Regular.ttf",
    "Bold": "LiberationSans-Bold.ttf",
    "Italic": "LiberationSans-Italic.ttf",
    "BoldItalic": "LiberationSans-BoldItalic.ttf",
}
APTOS_STYLES = {  # our style -> Aptos style name to read widths from
    "Regular": "Regular",
    "Bold": "Bold",
    "Italic": "Italic",
    # Office installs no Aptos Bold Italic; its advances follow Bold closely.
    "BoldItalic": "Bold",
}
TW_CEN = {  # family -> our style -> Tw Cen MT file in the Windows Fonts directory
    "DocsApp Metric Twc": {
        "Regular": "TCM_____.TTF",
        "Bold": "TCB_____.TTF",
        "Italic": "TCMI____.TTF",
        "BoldItalic": "TCBI____.TTF",
    },
    "DocsApp Metric Twc Condensed": {
        "Regular": "TCCM____.TTF",
        "Bold": "TCCB____.TTF",
        "Italic": "TCCM____.TTF",
        "BoldItalic": "TCCB____.TTF",
    },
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
    Scales each mapped glyph horizontally so its advance equals the original font's advance for that character.
    Every glyph is redrawn from the untouched [original] and decomposed: a composite such as "ö" (o +
    dieresis) must not pick up its parts' new scale on top of its own.
    """
    upm_ratio = base["head"].unitsPerEm / widths["head"].unitsPerEm
    width_cmap = widths.getBestCmap()
    source = original.getGlyphSet()
    glyf, hmtx = base["glyf"], base["hmtx"]
    targets = {}
    for code, name in original.getBestCmap().items():
        # Tw Cen MT has no ğ, Ğ or İ (Office borrows them from another font): use the base letter's width.
        source_code = code if code in width_cmap else ord(unicodedata.normalize("NFD", chr(code))[0])
        if source_code in width_cmap and name not in targets:
            targets[name] = round(widths["hmtx"][width_cmap[source_code]][0] * upm_ratio)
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
    name.setName("Derived from Liberation Sans (SIL OFL 1.1); advance widths and line metrics set for Office layout.", 10, 3, 1, 0x409)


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


def build(family: str, style: str, widths: TTFont, liberation_dir: Path, out_dir: Path) -> None:
    outlines = liberation_dir / LIBERATION[style]
    font = respace(TTFont(outlines), widths, TTFont(outlines))
    set_line_metrics(font, widths)
    rename(font, family, style)
    out = out_dir / f"{family.replace(' ', '')}-{style}.ttf"
    strip(font, out)
    print(out.name, out.stat().st_size)


def main() -> None:
    command, *paths = sys.argv[1:]
    if command == "aptos":
        aptos_dir, display_dir, liberation_dir, out_dir = map(Path, paths)
        out_dir.mkdir(parents=True, exist_ok=True)
        for family, source in (("DocsApp Metric Sans", aptos_faces(aptos_dir)), ("DocsApp Metric Sans Display", aptos_faces(display_dir))):
            for style, aptos_style in APTOS_STYLES.items():
                build(family, style, source.get(aptos_style) or source["Regular"], liberation_dir, out_dir)
    elif command == "twcen":
        fonts_dir, liberation_dir, out_dir = map(Path, paths)
        out_dir.mkdir(parents=True, exist_ok=True)
        for family, files in TW_CEN.items():
            for style, file in files.items():
                build(family, style, TTFont(fonts_dir / file), liberation_dir, out_dir)
    else:
        sys.exit(__doc__)


if __name__ == "__main__":
    main()
