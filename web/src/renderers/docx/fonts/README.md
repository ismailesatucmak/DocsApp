# DocsApp Metric Sans

Modified version of Liberation Sans 2.x (SIL Open Font License 1.1, see `OFL.txt`), renamed as the
license requires because "Liberation" is a Reserved Font Name.

Changes: each glyph is scaled horizontally so its advance width equals that of Aptos, Word's default
font, and the vertical metrics match the line box Word builds for Aptos. Subset to Latin and Turkish;
hinting, kerning and ligatures removed. No Aptos outlines are included. Rebuild with
`web/scripts/make-aptos-metrics.py`.
