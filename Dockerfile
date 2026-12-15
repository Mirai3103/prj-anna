# syntax=docker/dockerfile:1

FROM oven/bun:1.4.5-slim AS build
WORKDIR /app

# Toolchain for better-sqlite3: bun's installer falls back to node-gyp (no prebuilds for bun)
RUN apt-get update \
 && apt-get install -y --no-install-recommends python3 make g++ ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# postinstall (scripts/fetch-live2d.ts) needs fflate + the script itself at install time
COPY package.json bun.lock ./
COPY patches ./patches
COPY scripts ./scripts
RUN bun install --frozen-lockfile

COPY . .
# Force the Node preset: nitro auto-detects Bun and emits a Bun-only server otherwise
ENV NITRO_PRESET=node-server
RUN bun run build
# openai's `ws` is an optional peerDependency, so Nitro's tracer skips it and leaves a bare
# `import * as WS from "ws"` in _libs/openai.mjs -> crash at boot unless we ship it ourselves
RUN cp -rL node_modules/ws .output/server/node_modules/ws

# Runtime is Node: Bun cannot dlopen better-sqlite3's native binding
FROM node:26-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    PORT=3000

# ffmpeg: the FPT STT adapter re-wraps WebM/MP4 recordings into formats its gateway reads
RUN apt-get update  && apt-get install -y --no-install-recommends ffmpeg  && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/.output ./.output
# Migration folder: resolved from process.cwd() on startup
COPY --from=build /app/drizzle ./drizzle

EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
