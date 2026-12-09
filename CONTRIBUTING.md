# Contributing to Match2B

Thanks for helping. Match2B gets better with every invoice pattern, file format and bug report from people who reconcile for a living.

## The golden rule

**Never share real client data.** No real GSTINs, invoice numbers, amounts, names or files in issues, pull requests, tests or screenshots. Replace them with made-up values that keep the same *shape*: `ABC/0042/26-27` becomes `XYZ/0042/26-27`. Fictional sample data lives in [`examples/sample-data.js`](examples/sample-data.js).

## Ways to help

| You are… | Most useful contribution |
|---|---|
| A CA, article assistant or accountant | [Invoice patterns](https://github.com/meetrane-29/match2b/issues/new?template=invoice-pattern.yml) the matcher misses, [file formats](https://github.com/meetrane-29/match2b/issues/new?template=file-format.yml) it can't read, and feedback on what slows you down |
| A developer | Issues labelled `good first issue`, GSP adapters, CDNR/B2BA support, tests |
| A designer | Mobile and accessibility improvements to the web app |
| A writer | Docs, translations of reminder templates, blog posts |

## Development

Node 20 or newer. No other tools needed.

```bash
git clone https://github.com/meetrane-29/match2b.git && cd match2b
npm install          # links the workspaces; there are no external dependencies
npm test             # all tests, about a second
npm run dev          # server + web app on http://127.0.0.1:8080, reloads on change
npx match2b demo     # CLI on the example files
```

The web app has no build step: edit `web/app.js` or `web/styles.css` and reload.

## Pull requests

1. Open or comment on an issue first for anything larger than a small fix.
2. Keep pull requests focused: one change, with its tests.
3. Matching changes **must** come with test cases in `packages/core/test/`, including at least one case that should *not* match.
4. Keep `packages/core` free of dependencies and of Node-only APIs: it has to run in browsers too.
5. Run `npm test` before pushing. CI runs it on Node 20, 22 and 24.
6. Write commit messages in the imperative: "Read Busy purchase register exports".

## Code style

- Plain modern JavaScript (ES modules). Types live in `packages/core/src/index.d.ts`; update them when the API changes.
- Two-space indentation, single quotes, semicolons. Match the surrounding code.
- Error messages are written for accountants, not developers: say what was expected and what to do.

## License of contributions

By contributing you agree that your contribution is licensed under the [AGPL-3.0](LICENSE), the same as the project.

## Conduct

Be kind and specific. See the [Code of Conduct](CODE_OF_CONDUCT.md).
