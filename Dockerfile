# Node-only image: Bun needs SSE4.2, which old servers lack. Bun is for local dev; the
# container builds with npm (package-lock.json) and runs the esbuild bundle on Node.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build -w @shotgun/web -w @shotgun/api

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production WEB_DIST=/app/web MIGRATIONS_DIR=/app/drizzle
COPY --from=build /app/apps/api/dist ./dist
COPY --from=build /app/apps/api/drizzle ./drizzle
COPY --from=build /app/apps/web/dist ./web
USER node
EXPOSE 3000
# Apply migrations, then serve API + built SPA on one port.
CMD ["sh", "-c", "node dist/db/migrate.js && node dist/index.js"]
