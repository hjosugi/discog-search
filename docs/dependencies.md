# Dependency and Toolchain Policy

This page records how the toolchain is kept current and why some upgrades are
deliberately held back.

## Current toolchain

| Area | Choice | Notes |
| --- | --- | --- |
| Package manager | Bun 1.4.5 (`packageManager`) | CI installs with `bun install --frozen-lockfile`. |
| Language | TypeScript 6.0 | `strict` plus `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `verbatimModuleSyntax`, and `erasableSyntaxOnly`. |
| Lint | ESLint 9 flat config (`eslint.config.js`) | Ignores are declared in the config. |
| TypeScript lint | `typescript-eslint` v8, `strictTypeChecked` | Uses type information. Unresolved imports are compile errors, so there is no import plugin. |
| React lint | `eslint-plugin-react`, `eslint-plugin-jsx-a11y`, `eslint-plugin-react-hooks` v7 | Flat configs from each plugin. |
| API | Elysia 1.4 + Eden | |
| Helpers | `es-toolkit` | Used instead of lodash: no dependencies, and only imported functions reach the bundle. |
| UI runtime | React 19 + Chakra UI v2.10, React Router v8, Vite 8 | See "React 19" below. |

## Supply-chain protection

- `bunfig.toml` refuses package versions younger than three days
  (`minimumReleaseAge`), because malicious releases are usually found and
  removed quickly. Dependabot waits just as long before it proposes a version.
- `trustedDependencies` is empty, so no dependency may run an install script,
  including the packages Bun trusts by default.
- `bun.lock` is committed with integrity hashes, and CI installs exactly that.
- GitHub Actions are pinned to commit hashes, run with read-only permissions,
  and do not keep the checkout token.
- The deploy secrets are read only by the deploy workflow, which runs only for
  commits on `main`.
- `bun audit` runs weekly and whenever the dependencies change. It is a separate
  workflow, so a new advisory does not block unrelated work.

To install an urgent security fix that is younger than three days, add the
package to `minimumReleaseAgeExcludes` in `bunfig.toml` and remove it again
afterwards.

## Held-back upgrades

| Package | Reason |
| --- | --- |
| TypeScript 7 | `typescript-eslint` 8 supports TypeScript below 6.1. |
| Elysia 2 | Only release candidates exist. |
| ESLint 10 | `eslint-plugin-react` and `eslint-plugin-jsx-a11y` declare `eslint <= 9`. |
| Chakra UI 3 | A separate migration; see "React 19" below. |

## React Compiler lint rules

`eslint-plugin-react-hooks` v6+ also ships React Compiler diagnostics
(`set-state-in-effect`, `preserve-manual-memoization`, and others) in its
`recommended` preset. They are not enabled yet: the search form intentionally
re-syncs controlled inputs from the URL in an effect, and adopting the compiler
rules should happen together with a decision to adopt the React Compiler
itself. Enable them by switching the hooks block in `eslint.config.js` to
`reactHooks.configs.flat.recommended` and fixing the reported sites.

## React 19

React 19 was evaluated against the UI dependencies:

- `@chakra-ui/react` 2.10.x declares `react >= 18` and works with React 19;
- `framer-motion` 11.18 declares `^18 || ^19`;
- `@emotion/react` / `@emotion/styled` 11.14 support React 19;
- React Router v8 supports React 19.

The app therefore runs on React 19. The only source change required was using
`React.JSX.Element` instead of the removed global `JSX` namespace.

Chakra UI v3 is a separate migration (new component APIs, Panda-style
recipes, no framer-motion). It is not required for React 19 and is out of scope
for routine dependency updates.

## Update cadence

Dependabot (`.github/dependabot.yml`) opens grouped weekly pull requests for:

- the `bun` ecosystem: minor and patch updates are grouped into one PR, while
  major updates arrive as individual PRs so they can be evaluated separately.
  React Router packages always move together;
- GitHub Actions used by the workflows.

Every update PR must pass the `CI` workflow (`lint`, `typecheck`, `test`,
`build`). Major updates of React, React Router, Chakra UI, Elysia, Vite, or
Wrangler should also be checked with `bun run test:e2e` before merging.

Update the "Current toolchain" table above whenever a major version changes.
