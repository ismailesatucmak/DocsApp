// @vitest-environment happy-dom
import { expect, it } from 'vitest'
import { limitForPrint } from './limitForPrint'

const page = () => {
  const root = document.createElement('div')
  root.innerHTML = '<section><p>12345</p><p>67890</p><p>abc</p></section><section><p>son</p></section>'
  return root
}

it('leaves short documents alone', () => {
  const root = page()
  limitForPrint(root, 100)
  expect(root.querySelector('.print-cut, .print-note')).toBeNull()
})

it('hides what follows the limit, notes it, and undoes both', () => {
  const root = page()
  const before = root.innerHTML
  const undo = limitForPrint(root, 7)
  expect([...root.querySelectorAll('.print-cut')].map((el) => el.textContent)).toEqual(['abc', 'son'])
  expect(root.firstElementChild?.className).toBe('print-note')
  undo()
  expect(root.innerHTML.replaceAll(' class=""', '')).toBe(before)
})
