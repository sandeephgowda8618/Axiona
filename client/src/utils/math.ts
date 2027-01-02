const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/
// \( a \), \[ a \], $$ a $$, $a$ when it holds something only a formula would, or $ a $
const MATH = /\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n]*[\\^_=][^$\n]*?|[A-Za-z])(?<!\s)\$|\$ ([^$\n]{1,200}?) \$/g

// The model sometimes puts a query or a web page between formula brackets
const NOT_MATH = /<\/[a-z]|<!|\b(?:SELECT|INSERT|UPDATE|DELETE|CREATE|MATCH)\b|\bHTTP\//

/** Rewrites every way the model marks a formula as $$...$$ on one line, which also works inside lists and tables. */
export const markMath = (text: string): string =>
  text.split(CODE).map((part, index) => index % 2 ? part : part.replace(MATH, (whole, inline, block, dollars, single, spaced) => {
    // "$ x $" is a formula, "$ 5 and $ 10" is money
    if (spaced && !/[\\^_=]/.test(spaced) && /[a-z]{3}/.test(spaced)) return whole
    const content: string = inline ?? block ?? dollars ?? single ?? spaced
    if (NOT_MATH.test(content)) {
      return '`' + content.replace(/\\text\{([^{}]*)\}/g, '$1').replace(/\\([_%#&{}])/g, '$1').replace(/\s+/g, ' ').trim() + '`'
    }
    // A plain | would split a table cell
    const formula = content.replace(/\\text\{[^{}]*\}/g, words => words.replace(/\|/g, '\\textbar ')).replace(/(?<!\\)\|/g, '\\vert ').replace(/\s+/g, ' ').trim()
    return `$$${block ?? dollars ? '\\displaystyle ' : ''}${formula}$$`
  })).join('')
