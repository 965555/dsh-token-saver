# Publish checklist (for the maintainer)

The repo is initialized on `main` with a clean first commit. Run these from this directory.

## 1. Push to GitHub

Create an empty public repo on GitHub named `dsh-token-saver`, then:

```bash
git remote add origin https://github.com/<YOUR_GITHUB_NAME>/dsh-token-saver.git
git branch -M main
git push -u origin main
```

Replace `<YOUR_GITHUB_NAME>` with your GitHub username.

## 2. Add the discoverability topic

GitHub repo page → right-side **Topics** → add:

```
dsh-plugin
```

This topic is how the community plugin directory and DSH Plugin Hub discover plugins. Also
recommended: `deepseek-harness`.

## 3. (Optional) Publish to npm for the best install experience

npm prebuilt packages need no build authorization on the user side:

```bash
npm login
npm publish --access public
```

Verify: `dsh plugin --profile web add dsh-token-saver`

## 4. (Optional) Create a release

```bash
git tag v0.1.0
git push origin v0.1.0
```

Then on GitHub: Releases → Draft a new release from the tag, attach the tarball from
`npm pack`, and include a SHA-256 checksum.

## 5. (Optional) Submit to a community plugin hub

- DSH Plugin Hub: https://dsh-plugin.org/zh/submit
- awesome-dsh-plugin catalog: open a PR adding `data/plugins/dsh-token-saver.yml`

Requirements already satisfied in this repo: public, `dsh-plugin` topic, README with a
copy-paste install command, and a plugin exporting `apply(ctx)`.

## 6. Verify after publishing

```bash
dsh plugin --profile web add dsh-token-saver
dsh --profile web --dump-config   # look for "# == dsh-token-saver"
```

In Web UI, ask the model to call `token_saver_stats`. Read a large file in the session and
confirm the model receives a trimmed result with the `[token-saver]` marker.
