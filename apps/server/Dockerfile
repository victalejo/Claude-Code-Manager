FROM oven/bun:1 AS base
WORKDIR /app

# Install dependencies using bun
COPY package.json pnpm-workspace.yaml ./
COPY apps/server/package.json ./apps/server/
COPY packages/shared/package.json ./packages/shared/
COPY packages/shared/src ./packages/shared/src
COPY packages/shared/tsconfig.json ./packages/shared/

RUN bun install

# Copy source
COPY apps/server ./apps/server

# Build
WORKDIR /app/apps/server
RUN bun run build

# Production
FROM oven/bun:1-slim
WORKDIR /app

# Install Claude CLI and other dependencies
RUN apt-get update && apt-get install -y curl git \
    && curl -fsSL https://raw.githubusercontent.com/anthropics/claude-code/main/install.sh | sh \
    && apt-get clean && rm -rf /var/lib/apt/lists/*

COPY --from=base /app/apps/server/dist ./dist
COPY --from=base /app/node_modules ./node_modules

EXPOSE 3001

CMD ["bun", "run", "dist/index.js"]
