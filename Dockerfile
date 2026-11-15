FROM node:20-alpine AS base

ENV COREPACK_HOME=/corepack
WORKDIR /app

RUN corepack enable \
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
COPY config/ ./config/
COPY collections/ ./collections/
COPY scripts/ ./scripts/
COPY .eslintrc.json .prettierrc jest.config.js jest.integration.config.js ./

RUN pnpm lint \
  && pnpm check:lines

FROM base AS runner

ENV NODE_ENV=test

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/package.json /app/pnpm-lock.yaml /app/pnpm-workspace.yaml /app/.eslintrc.json /app/.prettierrc /app/jest.config.js /app/jest.integration.config.js ./
COPY --from=builder --chown=node:node /app/src ./src
COPY --from=builder --chown=node:node /app/tests ./tests
COPY --from=builder --chown=node:node /app/config ./config
COPY --from=builder --chown=node:node /app/collections ./collections
COPY --from=builder --chown=node:node /app/scripts ./scripts
RUN mkdir -p /app/coverage /app/reports \
  && chown node:node /app/coverage /app/reports

USER node

CMD ["pnpm", "test"]
