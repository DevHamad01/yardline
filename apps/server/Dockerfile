# Yardline API server + simulator, on Postgres. Built from the repo root:
#   docker compose up --build
FROM node:24-alpine
RUN apk add --no-cache openssl
WORKDIR /app

# install only what the server needs (workspace manifests first, for layer caching)
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @yardline/server --workspace @yardline/shared --include-workspace-root=false

COPY packages/shared packages/shared
COPY apps/server apps/server
WORKDIR /app/apps/server

# the local schema targets SQLite; the container talks to Postgres
RUN sed -i 's/provider = "sqlite"/provider = "postgresql"/' prisma/schema.prisma \
 && DATABASE_URL=postgresql://build:build@localhost:5432/build npx prisma generate

ENV NODE_ENV=production PORT=4000
EXPOSE 4000
# create or update the tables, then start (an empty database is seeded on first start)
CMD ["sh", "-c", "npx prisma db push && npx tsx src/index.ts"]
