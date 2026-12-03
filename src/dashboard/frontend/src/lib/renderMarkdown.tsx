/*
 * Copyright (c) 2025 Luis Satsuma
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 *
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 *
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
import type { ReactNode } from 'react'

function inlineMarkdown(source: string, prefix: string): ReactNode[] {
  return source.split(/(\*\*.+?\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\))/g).filter(Boolean).map((part, index) => {
    const key = `${prefix}-${index}`
    if (part.startsWith('**') && part.endsWith('**')) return <strong key={key}>{part.slice(2, -2)}</strong>
    if (part.startsWith('`') && part.endsWith('`')) return <code key={key}>{part.slice(1, -1)}</code>

    const link = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/)
    if (!link) return part
    const [, label, markdownHref] = link
    const href = markdownHref === './PRIVACY_POLICY.md' ? '/privacy-policy' : markdownHref
    if (!/^https:\/\//i.test(href) && !href.startsWith('/')) return label
    return <a key={key} href={href} target={href.startsWith('https://') ? '_blank' : undefined} rel={href.startsWith('https://') ? 'noreferrer' : undefined}>{label}</a>
  })
}

function isBlockStart(line: string): boolean {
  return /^(#{1,6}\s|>\s?|[-*]\s|\d+\.\s|---+$)/.test(line)
}

export function renderMarkdown(source: string): ReactNode[] {
  const cleanSource = source
    .replace(/^\s*<!--[\s\S]*?-->\s*/, '')
    .replace(/^#\s+[^\n]+\n+/, '')
  const lines = cleanSource.split(/\r?\n/)
  const blocks: ReactNode[] = []
  let index = 0
  let key = 0

  while (index < lines.length) {
    const line = lines[index].trim()
    if (!line) { index++; continue }
    const heading = line.match(/^(#{1,6})\s+(.+)$/)
    if (heading) {
      const level = heading[1].length
      const children = inlineMarkdown(heading[2], `h${key}`)
      const id = heading[2]
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
      if (level === 2) blocks.push(<h2 id={id} key={key}>{children}</h2>)
      else if (level === 3) blocks.push(<h3 id={id} key={key}>{children}</h3>)
      else blocks.push(<h4 id={id} key={key}>{children}</h4>)
      key++; index++; continue
    }
    if (/^---+$/.test(line)) { blocks.push(<hr key={key++}/>); index++; continue }
    if (line.startsWith('>')) {
      const quote: string[] = []
      while (index < lines.length && lines[index].trim().startsWith('>')) quote.push(lines[index++].trim().replace(/^>\s?/, ''))
      blocks.push(<blockquote key={key}>{inlineMarkdown(quote.join(' '), `q${key}`)}</blockquote>)
      key++; continue
    }
    const tableHeader = line.startsWith('|') && lines[index + 1]?.trim().startsWith('|')
      ? line.replace(/^\||\|$/g, '').split('|').map(cell => cell.trim())
      : null
    const tableSeparator = lines[index + 1]?.trim().replace(/^\||\|$/g, '').split('|').every(cell => /^:?-{3,}:?$/.test(cell.trim()))
    if (tableHeader && tableSeparator) {
      const rows: string[][] = []
      index += 2
      while (index < lines.length && lines[index].trim().startsWith('|')) {
        rows.push(lines[index].trim().replace(/^\||\|$/g, '').split('|').map(cell => cell.trim()))
        index++
      }
      blocks.push(<table key={key}><thead><tr>{tableHeader.map((cell, cellIndex) => <th key={cellIndex}>{inlineMarkdown(cell, `th${key}-${cellIndex}`)}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{tableHeader.map((_, cellIndex) => <td key={cellIndex}>{inlineMarkdown(row[cellIndex] || '', `td${key}-${rowIndex}-${cellIndex}`)}</td>)}</tr>)}</tbody></table>)
      key++; continue
    }
    const unordered = /^[-*]\s+/.test(line)
    const ordered = /^\d+\.\s+/.test(line)
    if (unordered || ordered) {
      const items: ReactNode[] = []
      while (index < lines.length) {
        const item = lines[index].trim().match(unordered ? /^[-*]\s+(.+)$/ : /^\d+\.\s+(.+)$/)
        if (!item) break
        items.push(<li key={`${key}-${items.length}`}>{inlineMarkdown(item[1], `li${key}-${items.length}`)}</li>)
        index++
      }
      blocks.push(unordered ? <ul key={key}>{items}</ul> : <ol key={key}>{items}</ol>)
      key++; continue
    }

    const paragraph = [line]
    index++
    while (index < lines.length && lines[index].trim() && !isBlockStart(lines[index].trim())) paragraph.push(lines[index++].trim())
    blocks.push(<p key={key}>{inlineMarkdown(paragraph.join(' '), `p${key}`)}</p>)
    key++
  }

  return blocks
}
