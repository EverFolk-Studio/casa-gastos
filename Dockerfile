FROM node:24-alpine AS web-builder
WORKDIR /build/web
COPY web/package*.json ./
RUN npm ci --no-audit --no-fund --silent
COPY web/ ./
RUN npm run build

FROM node:24-alpine
WORKDIR /app/backend
ENV NODE_ENV=production
ENV PORT=3001
ENV DB_PATH=/app/data/casagastos.db

COPY backend/package*.json ./
RUN npm ci --omit=dev --no-audit --no-fund --silent
COPY backend/src ./src
COPY --from=web-builder /build/web/dist /app/web/dist

RUN mkdir -p /app/data && chown -R node:node /app
USER node

EXPOSE 3001
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3001/api/health || exit 1

CMD ["node", "src/server.js"]
