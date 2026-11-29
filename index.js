import Schema from '@deepseek-ai/schemastery'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { pruneContent, pruneText, estimateTokens } from './prune.js'

export const name = 'token-saver'
export const inject = ['tools']

export const Config = Schema.object({
  enabled: Schema.boolean().default(true),
  maxChars: Schema.number().default(12000),
  headChars: Schema.number().default(4000),
  tailChars: Schema.number().default(4000),
  minChars: Schema.number().default(8000),
  notice: Schema.string().default(
    'omitted {saved} chars (~{tokens} tokens) from the middle of this tool result; original length {total} chars. Ask for a narrower range if you need the middle.',
  ),
  skipErrors: Schema.boolean().default(true),
  skipTools: Schema.array(Schema.string()).default([]),
  onlyTools: Schema.array(Schema.string()).default([]),
  trackStats: Schema.boolean().default(true),
})

export function apply(ctx, config) {
  const stats = {
    prunedCalls: 0,
    savedChars: 0,
    savedTokens: 0,
    byTool: {},
  }

  // The core: replace oversized model-facing tool content before it reaches
  // the model. Canonical values are untouched, so programmatic access and
  // session replay keep the full original result.
  ctx.on('tools/post-execute', async (exec, result, next) => {
    const decision = await next()

    if (!config.enabled || decision?.kind !== 'accept') return decision
    if (config.skipErrors && result?.isError) return decision
    if (config.skipTools?.includes(exec.name)) return decision
    if (config.onlyTools?.length && !config.onlyTools.includes(exec.name)) return decision

    // Never mix a canonical-value replacement with content replacement.
    if (decision.value !== undefined) return decision

    // If a downstream policy replaced the canonical value, leave it alone.
    const content = decision.content ?? result?.content
    if (!content) return decision

    const pruned = pruneContent(content, config)
    if (!pruned) return decision

    if (config.trackStats) {
      stats.prunedCalls += 1
      stats.savedChars += pruned.netSavedChars
      stats.savedTokens += pruned.estimatedTokensSaved
      stats.byTool[exec.name] = (stats.byTool[exec.name] || 0) + 1
    }

    return { ...decision, content: pruned.content }
  })

  ctx.tools.register(defineTool({
    name: 'token_saver_stats',
    description:
      'Report how many characters and tokens the token-saver plugin has trimmed from tool results in this session. Use when asked about token savings.',
    parameters: {},
    output: {
      schema: {
        type: 'object',
        properties: {
          prunedCalls: { type: 'number' },
          savedChars: { type: 'number' },
          savedTokens: { type: 'number' },
          byTool: { type: 'object', additionalProperties: true },
        },
        additionalProperties: false,
      },
      render: (_args, value) => [{
        type: 'text',
        text: [
          `Pruned tool results: ${value.prunedCalls}`,
          `Characters saved: ${value.savedChars}`,
          `Estimated tokens saved: ${value.savedTokens}`,
          `By tool: ${JSON.stringify(value.byTool)}`,
        ].join('\n'),
      }],
    },
    async execute() {
      return {
        prunedCalls: stats.prunedCalls,
        savedChars: stats.savedChars,
        savedTokens: stats.savedTokens,
        byTool: { ...stats.byTool },
      }
    },
  }))

  ctx.tools.register(defineTool({
    name: 'token_saver_trim',
    description:
      'Manually trim a long text to head + tail with a marker in the middle. Use on pasted documents or tool output that is too large to feed back to the model.',
    parameters: {
      text: { type: 'string', required: true, description: 'The text to trim.' },
      maxChars: { type: 'number', description: 'Max Unicode code points to keep. Defaults to the plugin maxChars config.' },
    },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args) {
      const maxChars = args.maxChars ?? config.maxChars
      const headChars = Math.min(config.headChars, Math.floor(maxChars / 2))
      const tailChars = Math.min(config.tailChars, Math.floor(maxChars / 2))
      return pruneText(args.text, { ...config, maxChars, headChars, tailChars }).text
    },
  }))

  console.log(`[token-saver] loaded: max ${config.maxChars} chars, enabled=${config.enabled}`)
}
