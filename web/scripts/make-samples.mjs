// Generates sample documents into ../samples for manual/emulator acceptance testing.
import { writeFile, mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
  ShadingType,
} from 'docx'

const OUT_DIR = fileURLToPath(new URL('../../samples/', import.meta.url))

const cell = (text, header = false) =>
  new TableCell({
    width: { size: 33, type: WidthType.PERCENTAGE },
    shading: header ? { type: ShadingType.CLEAR, fill: 'E6F4F1' } : undefined,
    children: [new Paragraph({ children: [new TextRun({ text, bold: header })] })],
  })

const report = new Document({
  creator: 'DocsApp',
  title: 'Çeyrek Raporu',
  sections: [
    {
      children: [
        new Paragraph({ text: 'Çeyrek Raporu — 3. Çeyrek', heading: HeadingLevel.TITLE }),
        new Paragraph({
          children: [
            new TextRun('Bu belge, DocsApp görüntüleyicisinin '),
            new TextRun({ text: 'kalın', bold: true }),
            new TextRun(', '),
            new TextRun({ text: 'italik', italics: true }),
            new TextRun(' ve '),
            new TextRun({ text: 'renkli', color: '0F766E' }),
            new TextRun(' metni doğru gösterip göstermediğini test eder. Türkçe karakterler: ğüşıöç ĞÜŞİÖÇ.'),
          ],
        }),
        new Paragraph({ text: 'Öne çıkanlar', heading: HeadingLevel.HEADING_1 }),
        new Paragraph({ text: 'Gelir geçen çeyreğe göre %12 arttı.', bullet: { level: 0 } }),
        new Paragraph({ text: 'Yeni müşteri sayısı 1.240 oldu.', bullet: { level: 0 } }),
        new Paragraph({ text: 'Mobil kullanım payı %58’e yükseldi.', bullet: { level: 1 } }),
        new Paragraph({ text: 'Bölgelere göre satışlar', heading: HeadingLevel.HEADING_1 }),
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({ children: [cell('Bölge', true), cell('Satış (₺)', true), cell('Değişim', true)] }),
            new TableRow({ children: [cell('Marmara'), cell('4.820.000'), cell('+9%')] }),
            new TableRow({ children: [cell('Ege'), cell('2.115.500'), cell('+14%')] }),
            new TableRow({ children: [cell('İç Anadolu'), cell('1.930.250'), cell('+6%')] }),
          ],
        }),
        new Paragraph({ text: 'Sonuç', heading: HeadingLevel.HEADING_2 }),
        ...Array.from({ length: 6 }, (_, i) =>
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            text:
              `${i + 1}. paragraf: Uzun belgelerde kaydırma ve sayfa düzeninin doğru çalıştığını görmek için ` +
              'bu metin birkaç kez tekrarlanır. Lorem ipsum dolor sit amet, consectetur adipiscing elit, ' +
              'sed do eiusmod tempor incididunt ut labore et dolore magna aliqua.',
          }),
        ),
      ],
    },
  ],
})

await mkdir(OUT_DIR, { recursive: true })
await writeFile(new URL('rapor.docx', `file:///${OUT_DIR.replace(/\\/g, '/')}`), await Packer.toBuffer(report))
console.info(`samples written to ${OUT_DIR}`)
