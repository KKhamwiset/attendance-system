# One service: Elysia API on $PORT that also serves the built SvelteKit SPA.
FROM node:22-slim
RUN npm install -g bun@1.3 && apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci --legacy-peer-deps
COPY web/ ./
RUN npm run build

WORKDIR /app/api
COPY api/package.json api/bun.lock ./
RUN bun install --frozen-lockfile
COPY api/ ./
# prisma.config.ts reads DATABASE_URL; generate does not connect, so a placeholder is enough here.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build bunx prisma generate

ENV NODE_ENV=production WEB_DIR=/app/web/build
CMD ["sh", "-c", "bunx prisma migrate deploy && bun prisma/seed-if-empty.ts && bun src/index.ts"]
