FROM node:22-alpine AS base

ENV COREPACK_HOME=/corepack
WORKDIR /app

RUN corepack enable \
  && apk add --no-cache git \
  && corepack prepare pnpm@12.19.0 --activate \
  && pnpm --version \
  && chown -R node:node "$COREPACK_HOME"

FROM base AS deps

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile

FROM base AS builder

COPY --from=deps /app/node_modules ./node_modules
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY src/ ./src/
COPY tests/ ./tests/
COPY collections/ ./collections/
COPY scripts/ ./scripts/
COPY .eslintrc.json .prettierrc jest.config.js jest.integration.config.js jest.allure.config.js ./
COPY .gitlab-ci.yml ./
COPY .husky/ ./.husky/

RUN pnpm lint \
  && pnpm check:lines

FROM base AS runner

ENV NODE_ENV=test

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml /app/.eslintrc.json /app/.prettierrc /app/jest.config.js /app/jest.integration.config.js /app/jest.allure.config.js ./
COPY --from=builder --chown=node:node /app/src ./src
COPY --from=builder --chown=node:node /app/tests ./tests
COPY --from=builder --chown=node:node /app/collections ./collections
COPY --from=builder --chown=node:node /app/scripts ./scripts
COPY --from=builder --chown=node:node /app/.gitlab-ci.yml ./
COPY --from=builder --chown=node:node /app/.husky ./.husky
RUN mkdir -p /app/coverage /app/reports /app/allure-results /app/public \
  && chown node:node /app \
  && chown -R node:node /app/coverage /app/reports /app/allure-results /app/public

USER node

CMD ["pnpm", "test"]
