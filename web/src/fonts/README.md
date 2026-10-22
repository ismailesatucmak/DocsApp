# DocsApp Metric fonts

Modified versions of Liberation Sans 2.x (SIL Open Font License 1.1, see `OFL.txt`), renamed as the
license requires because "Liberation" is a Reserved Font Name:

- **DocsApp Metric Sans / Sans Display**: advance widths of Aptos / Aptos Display (Office default since 2023).
- **DocsApp Metric Twc / Twc Condensed**: advance widths of Tw Cen MT / Tw Cen MT Condensed (common in
  PowerPoint themes). Tw Cen MT has no ğ, Ğ or İ; those take their base letter's width.

Each glyph is scaled horizontally so its advance equals the original's, and the vertical metrics match the
line box Office builds for the original. Subset to Latin and Turkish; hinting, kerning and ligatures removed.
No outlines of the originals are included. Rebuild with `web/scripts/make-metric-fonts.py`.
