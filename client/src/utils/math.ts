const CODE = /(```[\s\S]*?(?:```|$)|`[^`\n]*`)/
// \( a \), \[ a \], $$ a $$, or $a$ when it holds something only a formula would
const MATH = /\\\(([\s\S]+?)\\\)|\\\[([\s\S]+?)\\\]|\$\$([\s\S]+?)\$\$|\$(?!\s)([^$\n]*[\\^_=][^$\n]*?)(?<!\s)\$/g

// The model sometimes puts a query or a web page between formula brackets
const NOT_MATH = /<\/[a-z]|<!|\b(?:SELECT|INSERT|UPDATE|DELETE|CREATE|MATCH)\b|\bHTTP\//

/** Rewrites every way the model marks a formula as $$...$$ on one line, which also works inside lists and tables. */
export const markMath = (text: string): string =>
  text.split(CODE).map((part, index) => index % 2 ? part : part.replace(MATH, (_, inline, block, dollars, single) => {
    const content: string = inline ?? block ?? dollars ?? single
    if (NOT_MATH.test(content)) {
      return '`' + content.replace(/\\text\{([^{}]*)\}/g, '$1').replace(/\\([_%#&{}])/g, '$1').replace(/\s+/g, ' ').trim() + '`'
    }
    // A plain | would split a table cell
    const formula = content.replace(/\\text\{[^{}]*\}/g, words => words.replace(/\|/g, '\\textbar ')).replace(/(?<!\\)\|/g, '\\vert ').replace(/\s+/g, ' ').trim()
    return `$$${block ?? dollars ? '\\displaystyle ' : ''}${formula}$$`
  })).join('')
