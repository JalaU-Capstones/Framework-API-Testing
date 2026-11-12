# Trello REST API Testing Framework

JavaScript API automation for the Trello REST API, organized by Cards, Boards,
Labels, and Checklists. The framework is being built by Jala University
Software Quality Engineering 3, Section B.

## Team

| Team member | GitLab | Ownership |
|---|---|---|
| Alejandro Botina | [@CodeWithBotinaOficial](https://gitlab.com/CodeWithBotinaOficial) | Labels module and architecture lead |
| Catalina Tela | [@CatalinaTela](https://gitlab.com/CatalinaTela) | Cards module |
| Laura Figueredo | [@lau.figueredo](https://gitlab.com/lau.figueredo) | Checklists module |
| Rodys Rodriguez | [@RERSDEV](https://gitlab.com/RERSDEV) | Boards module |

## Prerequisites

- Node.js LTS and its npm package manager.
- Trello API credentials for an authorized test account. Supply credentials
  through environment variables; never commit them.

## Installation

```sh
npm install
cp .env.example .env
```

Add credentials for an authorized Trello test account to `.env`. Never commit
the `.env` file; it is ignored by Git.

## Running tests

```sh
npm test
npm run lint
```

Jest discovers `*.test.js` files under `tests/`, including the smoke test.
Module tests belong under `tests/cards/`, `tests/boards/`, `tests/labels/`, or
`tests/checklists/`.

## Project layout

- `src/` — API clients and endpoint wrappers.
- `tests/` — module-specific automated tests.
- `config/` — environment and Trello workspace configuration.
- `docs/` — architecture, lab, and workflow documentation.
- `.gitlab/merge_request_templates/` — GitLab Merge Request templates.
