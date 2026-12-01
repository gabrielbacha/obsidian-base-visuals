# Contributing

Thanks for helping improve Bases Visuals.

## Development setup

Requirements:

- Node.js 22 or newer
- npm
- A separate Obsidian development vault with Bases enabled

Install dependencies and run the checks:

```sh
npm ci
npm test
npm run lint
npm run test:bundle
```

The build writes `main.js` to the repository root. Copy or symlink `main.js`, `manifest.json`, and `styles.css` into `<vault>/.obsidian/plugins/bases-pill-colors/`, reload Obsidian, and enable the plugin for manual testing.

## Pull requests

- Keep changes focused and preserve existing `.base` visual formatting blocks and settings compatibility.
- Add or update unit tests under `tests/` for pill styling, conditional rules, or layout changes.
- Run `npm test`, `npm run lint`, `npm run test:bundle`, and `git diff --check` before opening a pull request.

## Releases

1. Bump the version in `manifest.json`, `package.json`, and `versions.json` (`npm run version`).
2. Commit the release changes and push a tag matching the version without a `v` prefix.
