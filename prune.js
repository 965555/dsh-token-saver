/**
 * Pure token-pruning helpers. No dsh imports on purpose: this module is
 * unit-testable with plain Node and safe to import from tooling.
 */

/** Unicode code-point aware slice (never splits a surrogate pair). */
export function sliceCodePoints(text, count) {
  if (count <= 0) return ''
  const points = Array.from(text)
  return points.slice(0, count).join('')
}

/** Rough token estimate: ~4 characters per token for mixed CJK/English text. */
export function estimateTokens(chars) {
  return Math.round(chars / 4)
}

function renderNotice(template, saved, total) {
  return String(template)
    .replaceAll('{saved}', String(saved))
    .replaceAll('{tokens}', String(estimateTokens(saved)))
    .replaceAll('{total}', String(total))
}

/**
 * Prune one text string to head + marker + tail, measured in Unicode code points.
 * Returns { text, savedChars, originalChars } and `changed: false` when untouched.
 */
export function pruneText(text, options) {
  const maxChars = options.maxChars
  const headChars = options.headChars
  const tailChars = options.tailChars
  const notice = options.notice

  const points = Array.from(text)
  const originalChars = points.length
  if (originalChars <= maxChars || originalChars <= headChars + tailChars) {
    return { text, changed: false, savedChars: 0, originalChars }
  }

  const head = points.slice(0, headChars).join('')
  const tail = tailChars > 0 ? points.slice(originalChars - tailChars).join('') : ''
  const kept = headChars + tailChars
  const savedChars = originalChars - kept
  const marker = `\n\n[token-saver] ${renderNotice(notice, savedChars, originalChars)}\n\n`
  const pruned = head + marker + tail

  return {
    text: pruned,
    changed: true,
    savedChars,
    originalChars,
    // net saving accounts for the marker text we add back
    netSavedChars: Math.max(0, savedChars - Array.from(marker).length),
  }
}

/**
 * Prune the text blocks of a tool-result content array, preserving non-text
 * blocks (images, etc.) and their order. Returns null when nothing changed.
 */
export function pruneContent(blocks, options) {
  if (!Array.isArray(blocks)) return null
  const textIndexes = []
  let total = 0
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]
    if (block && block.type === 'text' && typeof block.text === 'string') {
      textIndexes.push(i)
      total += Array.from(block.text).length
    }
  }
  if (textIndexes.length === 0 || total < options.minChars || total <= options.maxChars) {
    return null
  }

  const joined = textIndexes.map((i) => blocks[i].text).join('\n')
  const result = pruneText(joined, options)
  if (!result.changed) return null

  // Keep non-text blocks in place; collapse all text into the first text slot.
  const out = []
  let textEmitted = false
  for (let i = 0; i < blocks.length; i += 1) {
    const block = blocks[i]
    if (block && block.type === 'text' && typeof block.text === 'string') {
      if (!textEmitted) {
        out.push({ ...block, text: result.text })
        textEmitted = true
      }
      continue
    }
    out.push(block)
  }

  return {
    content: out,
    originalChars: total,
    savedChars: result.savedChars,
    netSavedChars: result.netSavedChars,
    estimatedTokensSaved: estimateTokens(result.netSavedChars),
  }
}
