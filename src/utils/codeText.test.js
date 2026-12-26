import { describe, expect, it } from 'vitest'
import { typeCode, maskCode } from './codeText'

describe('typeCode', () => {
  it('capitalises and adds the dashes', () => {
    expect(typeCode('k7mq4')).toBe('K7MQ-4')
    expect(typeCode('k7mq 4abc-93pd')).toBe('K7MQ-4ABC-93PD')
  })
  it('stops at twelve characters', () => expect(typeCode('K7MQ-4ABC-93PDZZ')).toBe('K7MQ-4ABC-93PD'))
  it('lets a delete go back past a dash', () => expect(typeCode('K7MQ-')).toBe('K7MQ'))
  it('is empty for nothing', () => expect(typeCode('')).toBe(''))
})

describe('maskCode', () => {
  it('keeps the first and last four', () => expect(maskCode('K7MQ-4ABC-93PD')).toBe('K7MQ-…-93PD'))
})
