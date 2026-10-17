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

import ExcelJS from 'exceljs'
import PptxGenJS from 'pptxgenjs'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

const OUT_DIR =fileURLToPath(new URL('../../samples/', import.meta.url))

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

const out = (name) => new URL(name, `file:///${OUT_DIR.replace(/\\/g, '/')}`)
await mkdir(OUT_DIR, { recursive: true })
await writeFile(out('rapor.docx'), await Packer.toBuffer(report))

// --- XLSX: styles, number formats, merges, formulas, two sheets ---
const book = new ExcelJS.Workbook()
const sales = book.addWorksheet('Satışlar')
sales.columns = [{ width: 18 }, { width: 14 }, { width: 14 }, { width: 12 }]
sales.mergeCells('A1:D1')
Object.assign(sales.getCell('A1'), { value: 'Bölgesel Satış Özeti — 2026' })
sales.getCell('A1').font = { bold: true, size: 14, color: { argb: 'FF0F766E' } }
sales.getCell('A1').alignment = { horizontal: 'center' }
sales.addRow(['Bölge', 'Ç3 (₺)', 'Ç4 (₺)', 'Değişim'])
sales.getRow(2).eachCell((cell) => {
  cell.font = { bold: true }
  cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE6F4F1' } }
})
const regions = [['Marmara', 4820000, 5250000], ['Ege', 2115500, 2410000], ['İç Anadolu', 1930250, 1880000], ['Akdeniz', 1544000, 1702500]]
regions.forEach(([name, q3, q4], i) => {
  const r = i + 3
  sales.addRow([name, q3, q4, { formula: `C${r}/B${r}-1`, result: q4 / q3 - 1 }])
  sales.getCell(`B${r}`).numFmt = '#,##0'
  sales.getCell(`C${r}`).numFmt = '#,##0'
  sales.getCell(`D${r}`).numFmt = '0.0%'
  if (q4 < q3) sales.getCell(`D${r}`).font = { color: { argb: 'FFDC2626' } }
})
const notes = book.addWorksheet('Notlar')
notes.addRow(['Tarih', 'Not'])
notes.addRow([new Date(Date.UTC(2026, 9, 17)), 'Ege bölgesinde kampanya etkisi görüldü.'])
notes.getCell('A2').numFmt = 'dd.mm.yyyy'
notes.columns = [{ width: 12 }, { width: 44 }]
await writeFile(out('satislar.xlsx'), Buffer.from(await book.xlsx.writeBuffer()))

// --- CSV ---
await writeFile(out('musteriler.csv'), 'Ad,Şehir,Sipariş\nAyşe Yılmaz,İzmir,12\nMehmet Öz,Ankara,7\nZeynep Çelik,İstanbul,21\n')

// --- PPTX ---
const deck = new PptxGenJS()
deck.layout = 'LAYOUT_16x9'
const title = deck.addSlide()
title.background = { color: '0F766E' }
title.addText('DocsApp Sunum Testi', { x: 0.6, y: 2, w: 8.8, h: 1, fontSize: 40, bold: true, color: 'FFFFFF' })
title.addText('Çevrimdışı PowerPoint görüntüleme', { x: 0.6, y: 3, w: 8.8, h: 0.6, fontSize: 20, color: 'CCEFEA' })
const bullets = deck.addSlide()
bullets.addText('Gündem', { x: 0.6, y: 0.4, w: 8.8, h: 0.8, fontSize: 30, bold: true, color: '1C1B19' })
bullets.addText(
  [
    { text: 'Satış sonuçları', options: { bullet: true } },
    { text: 'Müşteri geri bildirimleri', options: { bullet: true } },
    { text: 'Sonraki çeyrek hedefleri', options: { bullet: true } },
  ],
  { x: 0.8, y: 1.4, w: 8.4, h: 2.5, fontSize: 22, color: '333333' },
)
const chart = deck.addSlide()
chart.addText('Bölgelere göre satış', { x: 0.6, y: 0.3, w: 8.8, h: 0.7, fontSize: 26, bold: true })
chart.addShape(deck.ShapeType.rect, { x: 1, y: 3.6, w: 1.2, h: 1.4, fill: { color: '2563EB' } })
chart.addShape(deck.ShapeType.rect, { x: 2.6, y: 2.6, w: 1.2, h: 2.4, fill: { color: '16A34A' } })
chart.addShape(deck.ShapeType.rect, { x: 4.2, y: 3.0, w: 1.2, h: 2.0, fill: { color: 'EA580C' } })
await writeFile(out('sunum.pptx'), Buffer.from(await deck.write({ outputType: 'arraybuffer' })))

// --- PDF (3 pages, ASCII text: standard fonts lack Turkish glyphs) ---
const pdf = await PDFDocument.create()
const helvetica = await pdf.embedFont(StandardFonts.Helvetica)
const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
for (let p = 1; p <= 3; p++) {
  const page = pdf.addPage([595, 842])
  page.drawText(`DocsApp PDF test - page ${p}`, { x: 56, y: 770, size: 22, font: bold, color: rgb(0.06, 0.46, 0.43) })
  for (let line = 0; line < 30; line++) {
    page.drawText(`Line ${line + 1}: The quick brown fox jumps over the lazy dog.`, { x: 56, y: 720 - line * 20, size: 11, font: helvetica })
  }
  page.drawRectangle({ x: 56, y: 80, width: 483, height: 4, color: rgb(0.86, 0.15, 0.15) })
}
await writeFile(out('belge.pdf'), await pdf.save())

// --- Text: UTF-8 and legacy Windows-1254 ---
await writeFile(out('notlar.txt'), 'Toplantı notları\n\n- Çeyrek raporu gözden geçirildi.\n- Ğ, Ü, Ş, İ, Ö, Ç karakterleri doğru görünmeli.\n')
const cp1254 = { ş: 0xfe, Ş: 0xde, ı: 0xfd, İ: 0xdd, ğ: 0xf0, Ğ: 0xd0, ü: 0xfc, Ü: 0xdc, ö: 0xf6, Ö: 0xd6, ç: 0xe7, Ç: 0xc7 }
const legacy = 'Eski kodlama: şişe, ılık, İğne, Çöp, Üzüm'
await writeFile(out('eski-kodlama.txt'), Buffer.from([...legacy].map((ch) => cp1254[ch] ?? ch.charCodeAt(0))))
await writeFile(out('ayarlar.json'), JSON.stringify({ tema: 'koyu', dil: 'tr', sonAcilanlar: ['rapor.docx', 'satislar.xlsx'] }))

console.info(`samples written to ${OUT_DIR}`)
