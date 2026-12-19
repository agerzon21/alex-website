# gerz.dev in one container, for Cloady (or any Docker host). Vercel ignores this file and builds as always.
#   docker build --build-arg KEEP_FROM=https://www.gerz.dev --build-arg RELEASE_ID=$(git rev-parse --short HEAD) -t gerz .
# The build runs `npm run build` exactly as Vercel does, so the per-file server check (start-server.mjs) and the page checks run here too,
# and SERVER_OUT keeps the server files that passed it. Then only what runs goes into the image: dist/, .server/, vercel.json and the production packages.

FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# KEEP_FROM: the live site, whichever host it is on, so open tabs still find last week's files (keep-old.mjs). It never stops a build.
ARG KEEP_FROM=https://www.gerz.dev
ENV KEEP_FROM=$KEEP_FROM SERVER_OUT=.server
RUN npm run build

FROM node:22-bookworm-slim
# pg_dump 18 for the backup outside the host (server/offsite.ts): it must be at least the version of the database it copies (Cloady: Postgres 18).
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl gnupg \
 && install -d /usr/share/postgresql-common/pgdg \
 && curl -fsSL -o /usr/share/postgresql-common/pgdg/apt.postgresql.org.asc https://www.postgresql.org/media/keys/ACCC4CF8.asc \
 && echo "deb [signed-by=/usr/share/postgresql-common/pgdg/apt.postgresql.org.asc] https://apt.postgresql.org/pub/repos/apt bookworm-pgdg main" > /etc/apt/sources.list.d/pgdg.list \
 && apt-get update && apt-get install -y --no-install-recommends postgresql-client-18 \
 && apt-get purge -y curl gnupg && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NODE_ENV=production TZ=:UTC PORT=3000
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY --from=build /app/dist ./dist
COPY --from=build /app/.server ./.server
COPY vercel.json ./
ARG RELEASE_ID=
ENV RELEASE_ID=$RELEASE_ID
USER node
EXPOSE 3000
CMD ["node", ".server/server/main.js"]
