import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { columnIndex, enableFullCalc, inspectWorkbook, patchSheetXml, patchWorkbook } from './xlsxPatch'

const SHEET_OPEN =
  '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><cols><col min="2" max="3" width="12" style="4" customWidth="1"/></cols>'
const sheet = (data: string) => `${SHEET_OPEN}${data}<pageMargins/></worksheet>`

describe('columnIndex', () => {
  it('orders AA after Z', () => {
    expect(columnIndex('Z')).toBe(26)
    expect(columnIndex('AA')).toBe(27)
    expect(columnIndex('AB12')).toBe(28)
  })
})

describe('patchSheetXml', () => {
  it('replaces a number and keeps the cell style', () => {
    const xml = sheet('<sheetData><row r="3" spans="1:4"><c r="A3" t="s"><v>0</v></c><c r="B3" s="2"><v>1000.5</v></c></row></sheetData>')
    expect(patchSheetXml(xml, new Map([['B3', { kind: 'number', value: 2000 }]]))).toBe(
      sheet('<sheetData><row r="3"><c r="A3" t="s"><v>0</v></c><c r="B3" s="2"><v>2000</v></c></row></sheetData>'),
    )
  })

  it('writes text inline, escaped, and drops shared-string and rich-data attributes', () => {
    const xml = sheet('<sheetData><row r="1"><c r="A1" s="1" t="s" cm="1"><v>3</v></c></row></sheetData>')
    expect(patchSheetXml(xml, new Map([['A1', { kind: 'text', value: 'Ar&Ge <özel>\u0001' }]]))).toBe(
      sheet('<sheetData><row r="1"><c r="A1" s="1" t="inlineStr"><is><t xml:space="preserve">Ar&amp;Ge &lt;özel&gt;</t></is></c></row></sheetData>'),
    )
  })

  it('clears a cell but keeps its style', () => {
    const xml = sheet('<sheetData><row r="1"><c r="A1" s="5"><v>7</v></c></row></sheetData>')
    expect(patchSheetXml(xml, new Map([['A1', { kind: 'empty' }]]))).toBe(sheet('<sheetData><row r="1"><c r="A1" s="5"/></row></sheetData>'))
  })

  it('inserts missing cells in column order, taking the column style', () => {
    const xml = sheet('<sheetData><row r="2"><c r="A2"><v>1</v></c><c r="AA2"><v>2</v></c></row></sheetData>')
    const patched = patchSheetXml(
      xml,
      new Map([
        ['Z2', { kind: 'number', value: 3 }],
        ['C2', { kind: 'number', value: 4 }],
      ]),
    )
    expect(patched).toBe(
      sheet('<sheetData><row r="2"><c r="A2"><v>1</v></c><c r="C2" s="4"><v>4</v></c><c r="Z2"><v>3</v></c><c r="AA2"><v>2</v></c></row></sheetData>'),
    )
  })

  it('takes the row style when the row is custom formatted', () => {
    const xml = sheet('<sheetData><row r="4" s="9" customFormat="1"/></sheetData>')
    expect(patchSheetXml(xml, new Map([['B4', { kind: 'number', value: 1 }]]))).toBe(
      sheet('<sheetData><row r="4" s="9" customFormat="1"><c r="B4" s="9"><v>1</v></c></row></sheetData>'),
    )
  })

  it('inserts missing rows in order, also into an empty sheet', () => {
    const xml = sheet('<sheetData><row r="1"><c r="A1"><v>1</v></c></row><row r="10"><c r="A10"><v>2</v></c></row></sheetData>')
    expect(patchSheetXml(xml, new Map([['A5', { kind: 'text', value: 'x' }]]))).toBe(
      sheet(
        '<sheetData><row r="1"><c r="A1"><v>1</v></c></row><row r="5"><c r="A5" t="inlineStr"><is><t xml:space="preserve">x</t></is></c></row><row r="10"><c r="A10"><v>2</v></c></row></sheetData>',
      ),
    )
    expect(patchSheetXml(sheet('<sheetData/>'), new Map([['A1', { kind: 'number', value: 1 }]]))).toBe(
      sheet('<sheetData><row r="1"><c r="A1"><v>1</v></c></row></sheetData>'),
    )
  })

  it('refuses to overwrite a formula cell', () => {
    const xml = sheet('<sheetData><row r="1"><c r="A1"><f>B1*2</f><v>4</v></c></row></sheetData>')
    expect(() => patchSheetXml(xml, new Map([['A1', { kind: 'number', value: 2 }]]))).toThrow()
  })

  it('refuses sheets whose cells have no reference', () => {
    const xml = sheet('<sheetData><row r="1"><c><v>1</v></c></row></sheetData>')
    expect(() => patchSheetXml(xml, new Map([['A1', { kind: 'number', value: 2 }]]))).toThrow()
  })
})

describe('enableFullCalc', () => {
  it('sets the flag on an existing calcPr', () => {
    expect(enableFullCalc('<workbook><sheets/><calcPr calcId="191029"/></workbook>')).toBe(
      '<workbook><sheets/><calcPr calcId="191029" fullCalcOnLoad="1"/></workbook>',
    )
    expect(enableFullCalc('<workbook><calcPr fullCalcOnLoad="0"/></workbook>')).toBe('<workbook><calcPr fullCalcOnLoad="1"/></workbook>')
  })

  it('inserts calcPr before the elements that must follow it', () => {
    expect(enableFullCalc('<workbook><sheets/><definedNames/><pivotCaches/></workbook>')).toBe(
      '<workbook><sheets/><definedNames/><calcPr fullCalcOnLoad="1"/><pivotCaches/></workbook>',
    )
    expect(enableFullCalc('<workbook><sheets/></workbook>')).toBe('<workbook><sheets/><calcPr fullCalcOnLoad="1"/></workbook>')
  })
})

const WORKBOOK = `<workbook xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Ar&amp;Ge" sheetId="1" r:id="rId2"/></sheets></workbook>`
const RELS = `<Relationships><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="/xl/worksheets/data.xml"/></Relationships>`
const SHEET_RELS = `<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/table" Target="../tables/table1.xml"/></Relationships>`

function tinyWorkbook(): Uint8Array {
  return zipSync({
    '[Content_Types].xml': strToU8('<Types/>'),
    'xl/workbook.xml': strToU8(WORKBOOK),
    'xl/_rels/workbook.xml.rels': strToU8(RELS),
    'xl/worksheets/data.xml': strToU8(sheet('<sheetData><row r="1"><c r="A1" vm="1"><v>1</v></c></row></sheetData>')),
    'xl/worksheets/_rels/data.xml.rels': strToU8(SHEET_RELS),
    'xl/tables/table1.xml': strToU8('<table ref="B2:C4" headerRowCount="1"/>'),
    'xl/charts/chart1.xml': strToU8('<chart/>'),
  })
}

describe('inspectWorkbook', () => {
  it('resolves sheet parts by name and locks table headers and rich-data cells', () => {
    const info = inspectWorkbook(tinyWorkbook())
    const sheetInfo = info.get('Ar&Ge')!
    expect(sheetInfo.part).toBe('xl/worksheets/data.xml')
    expect(sheetInfo.editable).toBe(true)
    expect([...sheetInfo.locked].sort()).toEqual(['A1', 'B2', 'C2'])
  })

  it('locks every cell of an array formula range', () => {
    const bytes = zipSync({
      'xl/workbook.xml': strToU8(WORKBOOK),
      'xl/_rels/workbook.xml.rels': strToU8(RELS),
      'xl/worksheets/data.xml': strToU8(
        sheet('<sheetData><row r="2"><c r="D2"><f t="array" ref="D2:D4">A2:A4*2</f><v>2</v></c></row><row r="3"><c r="D3"><v>4</v></c></row></sheetData>'),
      ),
    })
    expect([...inspectWorkbook(bytes).get('Ar&Ge')!.locked].sort()).toEqual(['D2', 'D3', 'D4'])
  })

  it('treats namespace-prefixed sheet XML as read-only', () => {
    const bytes = zipSync({
      'xl/workbook.xml': strToU8(WORKBOOK),
      'xl/_rels/workbook.xml.rels': strToU8(RELS),
      'xl/worksheets/data.xml': strToU8('<x:worksheet xmlns:x="m"><x:sheetData><x:row r="1"><x:c r="A1"><x:v>1</x:v></x:c></x:row></x:sheetData></x:worksheet>'),
    })
    expect(inspectWorkbook(bytes).get('Ar&Ge')!.editable).toBe(false)
  })
})

describe('patchWorkbook', () => {
  it('changes only the edited sheet and workbook.xml, in the original entry order', () => {
    const original = tinyWorkbook()
    const patched = patchWorkbook(original, new Map([['Ar&Ge', new Map([['B1', { kind: 'number', value: 5 }]])]]))
    const before = unzipSync(original)
    const after = unzipSync(patched)
    expect(Object.keys(after)).toEqual(Object.keys(before))
    for (const name of Object.keys(before)) {
      if (name === 'xl/worksheets/data.xml' || name === 'xl/workbook.xml') continue
      expect(after[name]).toEqual(before[name])
    }
    expect(strFromU8(after['xl/worksheets/data.xml'])).toContain('<c r="B1" s="4"><v>5</v></c>')
    expect(strFromU8(after['xl/workbook.xml'])).toContain('<calcPr fullCalcOnLoad="1"/>')
  })

  const samples = resolve(process.cwd(), '../samples')
  it('edits an Excel-authored workbook without touching tables, comments or names', () => {
    const original = new Uint8Array(readFileSync(resolve(samples, 'butce.xlsx')))
    const patched = patchWorkbook(
      original,
      new Map([
        [
          'Bütçe',
          new Map([
            ['B3', { kind: 'number', value: 2000 }],
            ['A4', { kind: 'text', value: 'Elektrik & su <ev>' }],
            ['C5', { kind: 'empty' }],
            ['AB20', { kind: 'number', value: 1 }],
            ['H3', { kind: 'text', value: 'yeni' }],
          ]),
        ],
      ]),
    )
    const before = unzipSync(original)
    const after = unzipSync(patched)
    const changed = Object.keys(before).filter((n) => strFromU8(before[n]) !== strFromU8(after[n]))
    expect(changed.sort()).toEqual(['xl/workbook.xml', 'xl/worksheets/sheet1.xml'])
    keep('butce-patch.xlsx', patched)
  })

  // Private large/chart samples (git-ignored): outputs are checked in Excel by hand.
  it.each([
    ['butce-grafik.xlsx', 'Bütçe', 'B3'],
    ['buyuk-tablo.xlsx', null, 'C50'],
  ])('patches %s', (file, sheetName, ref) => {
    const path = resolve(samples, 'local', file)
    if (!existsSync(path)) return
    const original = new Uint8Array(readFileSync(path))
    const name = sheetName ?? [...inspectWorkbook(original).keys()][0]
    const patched = patchWorkbook(original, new Map([[name, new Map([[ref, { kind: 'number', value: 4242 }]])]]))
    expect(Object.keys(unzipSync(patched))).toEqual(Object.keys(unzipSync(original)))
    keep(file.replace('.xlsx', '-patch.xlsx'), patched)
  })
})

function keep(name: string, bytes: Uint8Array) {
  const dir = resolve(process.cwd(), '../samples/local')
  if (!existsSync(dir)) return
  mkdirSync(resolve(dir, 'roundtrip'), { recursive: true })
  writeFileSync(resolve(dir, 'roundtrip', name), bytes)
}
