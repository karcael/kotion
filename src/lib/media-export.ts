import { highlightCodeToHtml } from "./code-highlight"

// Export (HTML and PDF) of code blocks, columns and images. The values mirror
// src/app/styles/code-media.css in the light theme; change both together.

const SYNTAX_STYLES = `
  .hljs-keyword, .hljs-selector-tag, .hljs-name, .hljs-doctag, .hljs-section,
  .hljs-meta .hljs-keyword { color: #8a3ea8; }
  .hljs-string, .hljs-regexp, .hljs-char.escape_, .hljs-template-tag, .hljs-addition,
  .hljs-meta .hljs-string { color: #2f7a4d; }
  .hljs-comment, .hljs-quote { color: #6f6e69; }
  .hljs-number, .hljs-literal, .hljs-built_in, .hljs-type,
  .hljs-variable.constant_ { color: #a65307; }
  .hljs-title, .hljs-attr, .hljs-attribute, .hljs-property, .hljs-symbol, .hljs-bullet,
  .hljs-link, .hljs-selector-id, .hljs-selector-class, .hljs-selector-attr,
  .hljs-selector-pseudo, .hljs-meta { color: #1a6ec0; }
  .hljs-deletion { color: #c2362b; }
  .hljs-emphasis { font-style: italic; }
  .hljs-strong { font-weight: 600; }
`

export const MEDIA_EXPORT_STYLES = `
  pre { background: #f7f6f3; color: #37352f; border: 1px solid #e8e8e3; border-radius: 8px;
    padding: 12px 16px; overflow-x: auto; font: 14px/1.6 ui-monospace, SFMono-Regular, Menlo, monospace; }
  pre code { font: inherit; }
  ${SYNTAX_STYLES}
  /* Columns: widths are fr fractions (inline, from the widths attribute), so
     they share the row after the gaps and never overflow. */
  .columns-layout { display: grid; gap: 1rem; margin: 1em 0; }
  .columns-layout[data-columns="2"] { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .columns-layout[data-columns="3"] { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .columns-layout[data-columns="4"] { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .column-block { min-width: 0; }
  .column-block > :first-child { margin-top: 0; }
  .column-block > :last-child { margin-bottom: 0; }
  @media (max-width: 600px) { .columns-layout { grid-template-columns: minmax(0, 1fr) !important; } }
  /* Images: width in percent of the column, alignment and caption. */
  figure.image-block { display: block; width: fit-content; max-width: 100%; margin: 0.75em auto; }
  figure.image-block[data-align="left"] { margin-left: 0; margin-right: auto; }
  figure.image-block[data-align="right"] { margin-left: auto; margin-right: 0; }
  figure.image-block img { display: block; width: 100%; height: auto; border-radius: 6px; }
  figure.image-block figcaption { contain: inline-size; margin-top: 8px; font-size: 14px;
    line-height: 1.5; color: #6f6e69; text-align: center; }
  figure.image-block[data-align="left"] figcaption { text-align: left; }
  figure.image-block[data-align="right"] figcaption { text-align: right; }
  @media print { pre { white-space: pre-wrap; } }
`

/**
 * Colours the code blocks of an exported page as the editor does. The editor
 * colours code with decorations, which generateHTML does not produce.
 */
export function highlightCodeForExport(container: HTMLElement) {
  container.querySelectorAll("pre > code").forEach((code) => {
    const languageClass = Array.from(code.classList).find((c) => c.startsWith("language-"))
    const language = languageClass ? languageClass.slice("language-".length) : null
    code.innerHTML = highlightCodeToHtml(code.textContent ?? "", language)
  })
}
