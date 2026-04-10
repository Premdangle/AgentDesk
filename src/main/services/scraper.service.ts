import fs from 'node:fs'
import path from 'node:path'
import * as cheerio from 'cheerio'

export interface ScrapeResult {
  url: string
  title: string
  savedAs: string
  charCount: number
  linksFound?: number
}

export interface DeepScrapeResult {
  pages: ScrapeResult[]
  totalChars: number
  errors: string[]
}

// ── Single page scrape ───────────────────────────────────────────────────────

export async function scrapeUrl(url: string, contextDir: string): Promise<ScrapeResult> {
  fs.mkdirSync(contextDir, { recursive: true })

  const html = await fetchPage(url)
  const $ = cheerio.load(html)
  const title = extractTitle($, url)

  removeNoise($)
  const mainEl = findMainContent($)
  const markdown = htmlToMarkdown($, mainEl, url)

  const fullMd = `# ${title}\n\n> Source: ${url}\n> Scraped: ${new Date().toISOString()}\n\n---\n\n${markdown}`
  const capped = fullMd.length > 300_000 ? fullMd.slice(0, 300_000) + '\n\n... (truncated)' : fullMd

  const fileName = urlToFileName(url) + '.md'
  fs.writeFileSync(path.join(contextDir, fileName), capped, 'utf-8')

  return { url, title, savedAs: fileName, charCount: capped.length }
}

// ── Deep scrape (follow links on same domain) ────────────────────────────────

export async function scrapeDeep(
  startUrl: string,
  contextDir: string,
  maxPages: number,
  onProgress?: (scraped: number, total: number, url: string) => void
): Promise<DeepScrapeResult> {
  fs.mkdirSync(contextDir, { recursive: true })

  const origin = new URL(startUrl).origin
  const visited = new Set<string>()
  const queue: string[] = [normalizeUrl(startUrl)]
  const results: ScrapeResult[] = []
  const errors: string[] = []

  const limit = maxPages > 0 ? maxPages : Infinity

  while (queue.length > 0 && visited.size < limit) {
    const url = queue.shift()!
    if (visited.has(url)) continue
    visited.add(url)

    const estimated = limit === Infinity ? queue.length + visited.size : Math.min(queue.length + visited.size, limit)
    onProgress?.(visited.size, estimated, url)

    try {
      const html = await fetchPage(url)
      const $ = cheerio.load(html)
      const title = extractTitle($, url)

      // Extract links before removing noise
      const links = extractLinks($, url, origin)
      for (const link of links) {
        if (!visited.has(link) && !queue.includes(link)) {
          queue.push(link)
        }
      }

      removeNoise($)
      const mainEl = findMainContent($)
      const markdown = htmlToMarkdown($, mainEl, url)

      if (markdown.trim().length < 50) continue // skip empty pages

      const fullMd = `# ${title}\n\n> Source: ${url}\n\n---\n\n${markdown}`
      const capped = fullMd.length > 300_000 ? fullMd.slice(0, 300_000) + '\n...(truncated)' : fullMd

      const fileName = urlToFileName(url) + '.md'
      fs.writeFileSync(path.join(contextDir, fileName), capped, 'utf-8')

      results.push({ url, title, savedAs: fileName, charCount: capped.length, linksFound: links.length })
    } catch (err) {
      errors.push(`${url}: ${err instanceof Error ? err.message : String(err)}`)
    }
  }

  return {
    pages: results,
    totalChars: results.reduce((sum, r) => sum + r.charCount, 0),
    errors,
  }
}

// ── Fetch with browser-like headers ──────────────────────────────────────────

async function fetchPage(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    redirect: 'follow',
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`)
  return res.text()
}

// ── Remove noise elements ────────────────────────────────────────────────────

function removeNoise($: cheerio.CheerioAPI): void {
  const selectors = [
    'script', 'style', 'noscript', 'iframe', 'svg', 'canvas',
    'nav', 'footer', 'header:not(article header)',
    'aside', '.sidebar', '.nav', '.menu', '.toc',
    '.footer', '.header', '.breadcrumb', '.pagination',
    '.ad', '.ads', '.advertisement', '.adsbygoogle',
    '.cookie-banner', '.cookie-notice', '.consent',
    '.popup', '.modal', '.overlay',
    '.share', '.social', '.social-share',
    '.comments', '.comment-form', '#comments',
    '[role="navigation"]', '[role="banner"]', '[role="complementary"]',
    '[aria-hidden="true"]',
  ]
  $(selectors.join(', ')).remove()
}

// ── Find main content area ───────────────────────────────────────────────────

function findMainContent($: cheerio.CheerioAPI): cheerio.Cheerio<cheerio.Element> {
  const candidates = [
    'article', 'main', '[role="main"]',
    '.post-content', '.article-content', '.article-body',
    '.entry-content', '.page-content', '.content-body',
    '.markdown-body', '.prose', '.doc-content',
    '#content', '#main-content', '#article',
    '.post', '.single-post',
  ]

  for (const sel of candidates) {
    const el = $(sel)
    if (el.length > 0) {
      // Pick the one with the most text
      let best = el.first()
      let bestLen = best.text().trim().length
      el.each((_, node) => {
        const len = $(node).text().trim().length
        if (len > bestLen) { best = $(node); bestLen = len }
      })
      if (bestLen > 100) return best
    }
  }

  return $('body')
}

// ── Recursive HTML → Markdown converter ──────────────────────────────────────

function htmlToMarkdown($: cheerio.CheerioAPI, root: cheerio.Cheerio<cheerio.Element>, pageUrl: string): string {
  const output: string[] = []

  function walk(el: cheerio.Cheerio<cheerio.Element>, depth: number) {
    el.contents().each((_, node) => {
      if (node.type === 'text') {
        const text = $(node).text()
        // Collapse whitespace but preserve intentional spacing
        const cleaned = text.replace(/[ \t]+/g, ' ')
        if (cleaned.trim()) output.push(cleaned)
        return
      }

      if (node.type !== 'tag') return
      const tag = (node as cheerio.TagElement).tagName.toLowerCase()
      const child = $(node)

      switch (tag) {
        // Headings
        case 'h1': output.push(`\n\n# ${child.text().trim()}\n`); break
        case 'h2': output.push(`\n\n## ${child.text().trim()}\n`); break
        case 'h3': output.push(`\n\n### ${child.text().trim()}\n`); break
        case 'h4': output.push(`\n\n#### ${child.text().trim()}\n`); break
        case 'h5': case 'h6': output.push(`\n\n##### ${child.text().trim()}\n`); break

        // Paragraphs + divs
        case 'p': output.push('\n\n'); walk(child, depth); output.push('\n'); break
        case 'div': case 'section': case 'article':
          output.push('\n'); walk(child, depth); output.push('\n'); break

        // Line breaks
        case 'br': output.push('\n'); break
        case 'hr': output.push('\n\n---\n\n'); break

        // Inline formatting
        case 'strong': case 'b': output.push('**'); walk(child, depth); output.push('**'); break
        case 'em': case 'i': output.push('*'); walk(child, depth); output.push('*'); break
        case 'del': case 's': output.push('~~'); walk(child, depth); output.push('~~'); break
        case 'mark': output.push('=='); walk(child, depth); output.push('=='); break

        // Links
        case 'a': {
          const href = child.attr('href')
          const text = child.text().trim()
          if (href && text) {
            const fullUrl = resolveUrl(href, pageUrl)
            output.push(`[${text}](${fullUrl})`)
          } else if (text) {
            output.push(text)
          }
          break
        }

        // Images
        case 'img': {
          const alt = child.attr('alt') || ''
          const src = child.attr('src')
          if (src) {
            const fullSrc = resolveUrl(src, pageUrl)
            output.push(`\n![${alt}](${fullSrc})\n`)
          }
          break
        }

        // Lists
        case 'ul': output.push('\n'); walk(child, depth); output.push('\n'); break
        case 'ol': output.push('\n'); walk(child, depth + 1); output.push('\n'); break
        case 'li': {
          const indent = '  '.repeat(Math.max(0, depth - 1))
          const parent = child.parent()
          const isOrdered = parent.length > 0 && (parent[0] as cheerio.TagElement).tagName === 'ol'
          if (isOrdered) {
            const idx = child.index() + 1
            output.push(`${indent}${idx}. `)
          } else {
            output.push(`${indent}- `)
          }
          walk(child, depth)
          output.push('\n')
          break
        }

        // Code
        case 'code': {
          const parent = child.parent()
          const isBlock = parent.length > 0 && (parent[0] as cheerio.TagElement).tagName === 'pre'
          if (!isBlock) {
            output.push(`\`${child.text()}\``)
          }
          // Block code handled by 'pre'
          break
        }
        case 'pre': {
          const codeEl = child.find('code')
          const codeText = codeEl.length > 0 ? codeEl.text() : child.text()
          const lang = (codeEl.attr('class') || '').match(/language-(\w+)/)?.[1] || ''
          output.push(`\n\n\`\`\`${lang}\n${codeText.trim()}\n\`\`\`\n`)
          break
        }

        // Blockquote
        case 'blockquote':
          output.push('\n\n')
          const quoteText = child.text().trim().split('\n').map((l: string) => `> ${l}`).join('\n')
          output.push(quoteText)
          output.push('\n')
          break

        // Tables
        case 'table': output.push('\n\n'); walkTable($, child); break
        case 'thead': case 'tbody': case 'tfoot': walk(child, depth); break

        // Definition lists
        case 'dl': output.push('\n'); walk(child, depth); break
        case 'dt': output.push('\n**'); walk(child, depth); output.push('**\n'); break
        case 'dd': output.push(': '); walk(child, depth); output.push('\n'); break

        // Figure
        case 'figure': walk(child, depth); break
        case 'figcaption': output.push('\n*'); walk(child, depth); output.push('*\n'); break

        // Details/summary
        case 'details': output.push('\n'); walk(child, depth); break
        case 'summary': output.push('\n**'); walk(child, depth); output.push('**\n'); break

        // Skip these
        case 'button': case 'input': case 'select': case 'form': case 'label': break

        // Default: recurse
        default: walk(child, depth); break
      }
    })
  }

  function walkTable($: cheerio.CheerioAPI, table: cheerio.Cheerio<cheerio.Element>) {
    const rows: string[][] = []
    table.find('tr').each((_, tr) => {
      const cells: string[] = []
      $(tr).find('th, td').each((_, cell) => {
        cells.push($(cell).text().trim().replace(/\|/g, '\\|').replace(/\n/g, ' '))
      })
      if (cells.length > 0) rows.push(cells)
    })

    if (rows.length === 0) return

    const colCount = Math.max(...rows.map((r) => r.length))
    for (let i = 0; i < rows.length; i++) {
      while (rows[i].length < colCount) rows[i].push('')
    }

    output.push('| ' + rows[0].join(' | ') + ' |\n')
    output.push('| ' + rows[0].map(() => '---').join(' | ') + ' |\n')
    for (let i = 1; i < rows.length; i++) {
      output.push('| ' + rows[i].join(' | ') + ' |\n')
    }
    output.push('\n')
  }

  walk(root, 0)

  return output.join('')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[ \t]+\n/g, '\n')
    .trim()
}

// ── Extract all same-origin links ────────────────────────────────────────────

function extractLinks($: cheerio.CheerioAPI, pageUrl: string, origin: string): string[] {
  const links: string[] = []
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href')
    if (!href) return

    try {
      const resolved = resolveUrl(href, pageUrl)
      const u = new URL(resolved)
      if (u.origin !== origin) return // external link
      if (u.hash) return // skip anchor-only links
      if (/\.(png|jpg|jpeg|gif|svg|webp|pdf|zip|tar|gz|mp4|mp3|css|js|woff|woff2|ico)$/i.test(u.pathname)) return

      links.push(normalizeUrl(resolved))
    } catch { /* invalid URL */ }
  })

  return [...new Set(links)]
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function extractTitle($: cheerio.CheerioAPI, url: string): string {
  return $('title').first().text().trim()
    || $('h1').first().text().trim()
    || $('meta[property="og:title"]').attr('content')?.trim()
    || new URL(url).hostname
}

function resolveUrl(href: string, base: string): string {
  try {
    return new URL(href, base).href
  } catch {
    return href
  }
}

function normalizeUrl(url: string): string {
  try {
    const u = new URL(url)
    u.hash = ''
    // Remove trailing slash for consistency
    if (u.pathname.endsWith('/') && u.pathname !== '/') {
      u.pathname = u.pathname.slice(0, -1)
    }
    return u.href
  } catch {
    return url
  }
}

function urlToFileName(url: string): string {
  try {
    const u = new URL(url)
    const parts = (u.hostname + u.pathname)
      .replace(/^www\./, '')
      .replace(/[^a-zA-Z0-9-]/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80)
    return parts || 'page'
  } catch {
    return 'page'
  }
}
