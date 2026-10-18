import { describe, expect, it } from 'vitest'
import { editableText, parseCellInput } from './editing'

describe('parseCellInput', () => {
  it('keeps plain text as text', () => {
    expect(parseCellInput('Ankara')).toEqual({ kind: 'text', value: 'Ankara' })
  })

  it('reads Turkish formatted numbers', () => {
    expect(parseCellInput('1.234,5')).toEqual({ kind: 'number', value: 1234.5 })
    expect(parseCellInput('-12,75')).toEqual({ kind: 'number', value: -12.75 })
  })

  it('reads plain numbers with a dot decimal', () => {
    expect(parseCellInput('1234.5')).toEqual({ kind: 'number', value: 1234.5 })
    expect(parseCellInput('42')).toEqual({ kind: 'number', value: 42 })
  })

  it('treats thousand-grouped integers as numbers', () => {
    expect(parseCellInput('4.820.000')).toEqual({ kind: 'number', value: 4820000 })
  })

  it('reads percentages', () => {
    expect(parseCellInput('%12,5')).toEqual({ kind: 'number', value: 0.125 })
    expect(parseCellInput('12%')).toEqual({ kind: 'number', value: 0.12 })
  })

  it('maps blank input to an empty cell', () => {
    expect(parseCellInput('   ')).toEqual({ kind: 'empty' })
  })

  it('keeps leading zeros and mixed strings as text', () => {
    expect(parseCellInput('00123')).toEqual({ kind: 'text', value: '00123' })
    expect(parseCellInput('12 adet')).toEqual({ kind: 'text', value: '12 adet' })
  })

  it('never turns user input into a formula', () => {
    expect(parseCellInput('=SUM(A1:A3)')).toEqual({ kind: 'text', value: '=SUM(A1:A3)' })
  })

  it('reads day.month.year as a date serial only in date cells', () => {
    expect(parseCellInput('18.10.2026', { dateCell: true })).toEqual({ kind: 'number', value: 46313 })
    expect(parseCellInput('1/1/1900', { dateCell: true })).toEqual({ kind: 'number', value: 2 })
    expect(parseCellInput('18.10.2026')).toEqual({ kind: 'text', value: '18.10.2026' })
  })

  it('keeps numbers too large for a double as text', () => {
    const digits = '9'.repeat(400)
    expect(parseCellInput(digits)).toEqual({ kind: 'text', value: digits })
  })

  it('cuts text at the Excel cell limit', () => {
    expect((parseCellInput('a'.repeat(40000)) as { value: string }).value).toHaveLength(32767)
  })

  it('rejects impossible dates', () => {
    expect(parseCellInput('31.02.2026', { dateCell: true })).toEqual({ kind: 'text', value: '31.02.2026' })
  })
})

describe('editableText', () => {
  it('writes numbers with a decimal comma and no grouping', () => {
    expect(editableText(1234.5, 'General')).toBe('1234,5')
    expect(editableText(-3, undefined)).toBe('-3')
  })

  it('writes percentages and dates the way parseCellInput reads them back', () => {
    expect(editableText(0.125, '0.0%')).toBe('%12,5')
    expect(editableText(46313, 'dd/mm/yyyy')).toBe('18.10.2026')
    expect(editableText(new Date(Date.UTC(2026, 9, 18)), 'dd.mm.yyyy')).toBe('18.10.2026')
    expect(parseCellInput(editableText(0.125, '0.0%'))).toEqual({ kind: 'number', value: 0.125 })
  })

  it('keeps text and blanks', () => {
    expect(editableText('Kira', undefined)).toBe('Kira')
    expect(editableText(null, undefined)).toBe('')
  })
})
