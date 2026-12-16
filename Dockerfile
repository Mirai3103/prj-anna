# syntax=docker/dockerfile:1

FROM node:26-slim AS build
# Bun only drives dependency install; Vite/Nitro runs under Node (see vite.config.ts traceDeps note)
COPY --from=oven/bun:1.4.5-slim /usr/local/bin/bun /usr/local/bin/bun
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
RUN npm run build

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
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", ".output/server/index.mjs"]
