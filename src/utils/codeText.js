// A sync code as text: XXXX-XXXX-XXXX.

/** What is in the box as it is typed or pasted: capitals, twelve characters at most, a dash after each four. */
export const typeCode = text => text.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12).match(/.{1,4}/g)?.join('-') ?? ''

/** A remembered code with its middle left out. */
export const maskCode = code => `${code.slice(0, 4)}-…-${code.slice(-4)}`
