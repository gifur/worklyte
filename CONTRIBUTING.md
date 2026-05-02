# Contributing to Worklyte

Thank you for contributing. This document describes the project's standards, code style and contribution workflow.

## Code style

- JavaScript (ESM) is used throughout the project.
- Follow StandardJS style: no semicolons, 2-space indentation, concise code.
- Use `utf-8` encoding and LF line endings (see `.editorconfig`).
- Add or update linting/formatting configuration as needed (prettier/eslint recommended).

## Project structure

- `app/` — Electron main and preload code
- `src/` — Renderer (UI) code
- `test/` — Vitest tests

## Development

- Node.js + Electron
- Start app: `npm run start`
- Run tests: `npm run test`

## Testing

- Use `Vitest` for unit tests. Keep tests fast and deterministic.
- Add tests for new features and bug fixes.

## Commits & Pull Requests

- Use small, focused commits.
- PRs should include description, testing steps, and link to related issue.

## Localization

- Use `i18next` for language resources.
- Keep translations in `locales/` with JSON resource files.

## Packaging

- Use `electron-builder` for creating installers.

## Reporting bugs

- Provide steps to reproduce, expected behavior, and environment details (OS, Node/Electron versions).

## Code reviews

- Reviewers focus on correctness, readability, testing, and adherence to project standards.

---

By contributing you agree to follow these guidelines.
