# dsh-token-saver

> A DeepSeek Harness (dsh) plugin that cuts token waste from oversized tool results.

Models get billed for every token in a tool result. A single `read_file`, `grep`, or `bash` call that dumps thousands of lines can burn a large chunk of your context on content the model only needs the edges of. `token-saver` hooks into the tool pipeline and trims those results **before they reach the model**, keeping the head and tail and folding the middle into a short marker.

It is deterministic — no extra LLM call, no session rewriting, no network. The canonical tool value is left untouched, so programmatic access (PTC mode) and session replay still see the full original result.

## What it does

- Watches `tools/post-execute` and replaces oversized model-facing tool content with `head + marker + tail`.
- Marker states how much was omitted, so the model knows to ask for a narrower range if it needs the middle.
- Trims by Unicode code points — never cuts a surrogate pair in half.
- Non-text blocks (images, etc.) are preserved in place.
- Errors are skipped by default (error text is usually short and important).
- Adds two tools: `token_saver_stats` (savings report) and `token_saver_trim` (manual trim for pasted text).

## Install

From GitHub (source install — this plugin is plain JavaScript with no build step):

```bash
dsh plugin --profile web add github:965555/dsh-token-saver
```

If you use a different profile name, replace `web` with your profile (e.g. `desktop`).

> GitHub installs fetch **source**, not build artifacts. This plugin is plain JavaScript with no build step, so there is no `prepare` script to authorize — but always review the code before trusting a source install, and pin a commit with `#<sha>` for production.

From a tarball:

```bash
npm pack --pack-destination .
dsh plugin --profile web add ./dsh-token-saver-0.1.0.tgz
```

## Configure

Add `token-saver` to your profile's `cordis.patch.yml` (or the bundle row installed by `dsh plugin add`) and set `config`:

```yaml
- insert:
    - id: token-saver
      name: dsh-token-saver
      config:
        maxChars: 12000      # trim results longer than this (code points)
        headChars: 4000      # keep this many from the start
        tailChars: 4000      # keep this many from the end
        minChars: 8000       # don't bother trimming below this
        skipErrors: true
        skipTools: []        # e.g. [git_diff] to leave specific tools alone
        onlyTools: []        # non-empty => trim ONLY these tools
        trackStats: true
```

Defaults are shown above. The `notice` string supports `{saved}`, `{tokens}`, and `{total}` placeholders; override it for another language.

## Tools

| Tool | Purpose |
| --- | --- |
| `token_saver_stats` | Report how many calls were pruned and how many chars/tokens were saved this session. |
| `token_saver_trim` | Manually trim a long text to head + tail. Parameters: `text` (required), `maxChars` (optional). |

## Compatibility

- DeepSeek Harness 0.2.x (developer preview — APIs may change).
- Node.js >= 22.
- peer packages resolved from the running harness: `@deepseek-ai/cordis` >= 4, `@deepseek-ai/dsh-tools` >= 0.0.1-rc.1, `@deepseek-ai/schemastery` >= 3.

## Develop and test

```bash
npm install
npm test          # 10 tests: pure pruning + plugin load + hook behavior
```

## Safety and limitations

- This plugin is **not a sandbox**. It only rewrites model-facing content; it does not constrain what tools can do.
- Trimming is lossy for the model's view. If a task genuinely needs the middle of a result, the marker tells the model to re-read with a narrower range.
- `minChars` exists so short results are never touched — avoid setting it to 0.
- Token estimates use a ~4 chars/token heuristic; they are approximate, not billing figures.

## License

MIT
