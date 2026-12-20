FROM node:22-alpine AS base

# ------- Bağımlılıkları kur -------
FROM base AS deps
RUN apk add --no-cache libc6-compat
WORKDIR /app
COPY package.json package-lock.json* ./
COPY prisma ./prisma/
RUN npm ci

# ------- Uygulamayı derle -------
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npx prisma generate
RUN npm run build

# ------- Üretim -------
FROM base AS runner
WORKDIR /app
ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs && \
    npm install -g prisma@7.10.1

# Standalone çıktıyı kopyala
COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

# The standalone output carries the whole project root along, including
# prisma.config.ts. This runner has neither dotenv nor a local prisma package,
# so the Prisma CLI would abort on startup while loading that config. The schema
# and the url are passed explicitly to `db push` below, so the config is unused
# here and is dropped rather than having its dependencies shipped.
RUN rm -f ./prisma.config.ts

# Prisma şeması ve yapılandırması
COPY --from=builder /app/prisma ./prisma

# No packages are copied by hand. The standalone output above already holds
# everything the server needs at runtime: Next.js traces the Prisma client,
# the pg adapter, pg and all of their dependencies into its own node_modules.
# A hand-kept list of pg's transitive dependencies used to live here and broke
# the build as soon as that dependency tree changed.

# Yükleme dizini
RUN mkdir -p /app/data/uploads && chown -R nextjs:nodejs /app

USER nextjs
EXPOSE 3000
ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

# db push without --accept-data-loss: a destructive schema change stops startup
# with an error instead of silently dropping production data.
CMD ["sh", "-c", "prisma db push --schema=./prisma/schema.prisma --url $DATABASE_URL && node server.js"]
