# Image d'un microservice MusiKids. Un seul Dockerfile pour tous :
#   docker build -f infra/docker/service.Dockerfile --build-arg SERVICE=identity .
#
# 1. build : installe le monorepo (sans scripts d'installation) et regroupe le
#    service et ses paquets partagés en un seul fichier avec esbuild ;
# 2. runtime : Node seul, sans npm ni sources, utilisateur non root.

FROM node:24-alpine AS build
WORKDIR /repo
# Manifestes d'abord : la couche d'installation reste en cache tant que les dépendances ne changent pas.
COPY package.json package-lock.json ./
COPY packages/contracts/package.json packages/contracts/
COPY packages/demo-data/package.json packages/demo-data/
COPY packages/music-core/package.json packages/music-core/
COPY packages/security/package.json packages/security/
COPY packages/service-kit/package.json packages/service-kit/
COPY services/audit/package.json services/audit/
COPY services/classroom/package.json services/classroom/
COPY services/content/package.json services/content/
COPY services/gateway/package.json services/gateway/
COPY services/identity/package.json services/identity/
COPY services/live/package.json services/live/
COPY services/progress/package.json services/progress/
COPY services/scores/package.json services/scores/
COPY apps/staff-web/package.json apps/staff-web/
COPY apps/student-pwa/package.json apps/student-pwa/
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY packages ./packages
COPY services ./services
ARG SERVICE
RUN test -n "$SERVICE" \
 && npx esbuild "services/$SERVICE/src/main.ts" \
      --bundle --platform=node --target=node24 --format=esm \
      --external:bufferutil --external:utf-8-validate \
      --banner:js="import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" \
      --legal-comments=none \
      --outfile=/out/main.mjs

FROM node:24-alpine AS runtime
ENV NODE_ENV=production
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx /opt/yarn* /usr/local/bin/yarn*
WORKDIR /app
COPY --from=build --chown=root:root /out/main.mjs ./main.mjs
USER node
CMD ["node", "main.mjs"]
