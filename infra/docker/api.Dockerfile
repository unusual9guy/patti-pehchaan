# Patti Pehchaan API + worker (same image; Cloud Run sets the command).
#   docker build -f infra/docker/api.Dockerfile -t pp-api .
#   web:    docker run -p 8080:8080 --env-file apps/api/.env pp-api
#   worker: docker run --env-file apps/api/.env pp-api node apps/api/dist/src/worker.js
FROM node:22-slim AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared packages/shared
COPY apps/api apps/api
COPY supabase/migrations supabase/migrations
RUN pnpm install --frozen-lockfile --filter @pp/api... && pnpm --filter @pp/shared build && pnpm --filter @pp/api build \
 && pnpm deploy --filter @pp/api --prod /out

FROM node:22-slim
ENV NODE_ENV=production PORT=8080 PDF_CHROMIUM_PATH=/usr/bin/chromium
# Chromium renders label-sheet PDFs (PDF_RENDERER=chromium); fonts ship via @fontsource.
RUN apt-get update && apt-get install -y --no-install-recommends chromium && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /out ./apps/api
COPY --from=build /repo/supabase/migrations ./supabase/migrations
WORKDIR /app/apps/api
USER node
EXPOSE 8080
CMD ["node", "dist/src/server.js"]
