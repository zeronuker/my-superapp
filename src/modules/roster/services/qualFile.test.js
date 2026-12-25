import { describe, it, expect } from 'vitest'
import { fileKind, fitSize, prepareFile, MAX_PDF_BYTES } from './qualFile.js'

describe('fileKind', () => {
  it('takes PDFs and pictures, by type or, with no type, by name', () => {
    expect(fileKind({ name: 'a', type: 'application/pdf' })).toBe('pdf')
    expect(fileKind({ name: 'LICENCE.PDF', type: '' })).toBe('pdf')
    expect(fileKind({ name: 'image.jpg', type: 'image/jpeg' })).toBe('image')
    expect(fileKind({ name: 'IMG_1.HEIC', type: '' })).toBe('image')
  })
  it('refuses anything else, also when only the name looks right', () => {
    expect(fileKind({ name: 'a.docx', type: '' })).toBe(null)
    expect(fileKind({ name: 'a.pdf', type: 'text/html' })).toBe(null)
  })
})

describe('fitSize', () => {
  it('shrinks the longest side and never enlarges', () => {
    expect(fitSize(4000, 3000)).toEqual({ w: 2000, h: 1500 })
    expect(fitSize(3000, 4000)).toEqual({ w: 1500, h: 2000 })
    expect(fitSize(800, 600)).toEqual({ w: 800, h: 600 })
  })
})

describe('prepareFile', () => {
  it('says why a file is refused', async () => {
    await expect(prepareFile({ name: 'a.txt', type: 'text/plain' })).rejects.toThrow('PDF or a photo')
    await expect(prepareFile({ name: 'a.pdf', type: 'application/pdf', size: MAX_PDF_BYTES + 1 })).rejects.toThrow('10 MB')
  })
})
