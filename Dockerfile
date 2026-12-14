# iAdult server + PWA, one image. Multi-stage, runs as a non-root user.
# Not needed on the laptop. See docs/SETUP-LINUX.md.
FROM node:22-bookworm-slim AS build
WORKDIR /app
RUN npm install -g pnpm@12.29.0
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build \
 && pnpm --filter @iadult/server deploy --legacy --prod /out/server

FROM node:22-bookworm-slim
ENV NODE_ENV=production APP_ENV=prod DATA_DIR=/var/lib/iadult PORT=8787 BIND_ADDRESS=127.0.0.1
RUN groupadd --system --gid 10001 iadult && useradd --system --uid 10001 --gid iadult --home /nonexistent iadult \
 && mkdir -p /var/lib/iadult /app/apps/server /app/apps/web && chown iadult:iadult /var/lib/iadult
WORKDIR /app/apps/server
COPY --from=build /out/server/node_modules ./node_modules
COPY --from=build /app/apps/server/dist ./dist
COPY --from=build /app/apps/server/drizzle ./drizzle
COPY --from=build /app/apps/server/package.json ./package.json
COPY --from=build /app/package.json /app/package.json
COPY --from=build /app/apps/web/dist /app/apps/web/dist
USER iadult
VOLUME /var/lib/iadult
HEALTHCHECK --interval=60s --timeout=5s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8787)+'/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server.js"]
