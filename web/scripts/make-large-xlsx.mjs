// Generates a large styled workbook (samples/local/buyuk-tablo.xlsx) for performance testing.
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import ExcelJS from 'exceljs'

const ROWS = 20_000
const out = fileURLToPath(new URL('../../samples/local/buyuk-tablo.xlsx', import.meta.url))
await mkdir(fileURLToPath(new URL('../../samples/local/', import.meta.url)), { recursive: true })

const book = new ExcelJS.Workbook()
const sheet = book.addWorksheet('Siparişler')
sheet.columns = [
  { header: 'No', width: 8 },
  { header: 'Müşteri', width: 22 },
  { header: 'Şehir', width: 14 },
  { header: 'Tarih', width: 12 },
  { header: 'Adet', width: 8 },
  { header: 'Birim (₺)', width: 12 },
  { header: 'Tutar (₺)', width: 14 },
  { header: 'Durum', width: 12 },
]
sheet.getRow(1).font = { bold: true }
const cities = ['İstanbul', 'Ankara', 'İzmir', 'Bursa', 'Antalya', 'Konya']
const states = ['Hazırlanıyor', 'Kargoda', 'Teslim edildi', 'İptal']
for (let i = 1; i <= ROWS; i++) {
  const qty = (i % 17) + 1
  const price = 25 + (i % 300) * 1.25
  const row = sheet.addRow([i, `Müşteri ${i}`, cities[i % cities.length], new Date(Date.UTC(2026, i % 12, (i % 27) + 1)), qty, price, qty * price, states[i % states.length]])
  row.getCell(4).numFmt = 'dd.mm.yyyy'
  row.getCell(6).numFmt = '#,##0.00'
  row.getCell(7).numFmt = '#,##0.00'
  if (i % 4 === 3) row.getCell(8).font = { color: { argb: 'FFDC2626' } }
}
await book.xlsx.writeFile(out)
console.info(`wrote ${ROWS} rows to ${out}`)
