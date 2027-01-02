import React from 'react'
import katex from 'katex'
import 'katex/dist/katex.min.css'
import { markMath } from '../utils/math'

/** Text that may hold formulas, for places that show plain text and not Markdown. */
const MathText: React.FC<{ children?: string | null }> = ({ children }) => (
  <>
    {markMath(children ?? '').split(/\$\$([^$]+)\$\$/).map((part, index) => index % 2
      // KaTeX escapes what it is given, and trust is off
      ? <span key={index} className="ax-math" dangerouslySetInnerHTML={{ __html: katex.renderToString(part, { throwOnError: false, errorColor: 'currentColor', strict: false }) }} />
      : part)}
  </>
)

export default MathText
