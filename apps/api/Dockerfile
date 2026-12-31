# Build from the repository root: docker build -f apps/api/Dockerfile .
# The same image runs the API and, with another command, the migrate job.

FROM node:26.15.1-alpine3.25 AS build
WORKDIR /repo
# Only what decides the dependencies, so that code changes reuse this layer.
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/content-schema/package.json packages/content-schema/
COPY packages/contracts/package.json packages/contracts/
COPY packages/typing-engine/package.json packages/typing-engine/
RUN --mount=type=cache,target=/root/.npm \
    npm ci --ignore-scripts --no-audit --no-fund --workspace @thw/api
COPY tsconfig.base.json ./
COPY packages packages
COPY content content
COPY apps/api apps/api
RUN npm run build --workspace @thw/api

FROM node:26.15.1-alpine3.25
# The bundle needs Node and nothing else. A package manager would only help an intruder.
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx \
    /usr/local/bin/corepack /usr/local/bin/yarn /usr/local/bin/yarnpkg /opt/yarn-*
WORKDIR /app
ENV NODE_ENV=production
# package.json marks the files as ES modules.
COPY apps/api/package.json ./
COPY --from=build /repo/apps/api/dist dist
USER 1000:1000
EXPOSE 4000 9464
HEALTHCHECK --interval=10s --timeout=3s --retries=3 --start-period=30s --start-interval=1s \
    CMD ["node", "dist/healthcheck.js"]
CMD ["node", "--enable-source-maps", "dist/main.js"]

# Last, because they change with every commit.
ARG APP_VERSION=dev
ARG GIT_COMMIT=unknown
ENV APP_VERSION=$APP_VERSION GIT_COMMIT=$GIT_COMMIT
LABEL org.opencontainers.image.title="Two-Hand Writing API" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version=$APP_VERSION \
      org.opencontainers.image.revision=$GIT_COMMIT
