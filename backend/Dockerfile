# Production Dockerfile for STUDY GUIDE Backend API (Node.js 22 LTS)
# Build from repository root:
#   docker build -f backend/Dockerfile -t study-guide-api .
# Run:
#   docker run -p 8787:8787 --env-file .env study-guide-api

FROM node:22-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY backend/package.json ./backend/package.json

RUN npm ci --workspace=backend --include-workspace-root=false

COPY backend/tsconfig.json ./backend/tsconfig.json
COPY backend/src ./backend/src

RUN npm run build --workspace=backend

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production

COPY package.json package-lock.json ./
COPY backend/package.json ./backend/package.json

RUN npm ci --omit=dev --workspace=backend --include-workspace-root=false \
  && npm cache clean --force

COPY --from=builder /app/backend/dist ./backend/dist

# Run as non-root user
USER node

EXPOSE 8787

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 8787) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "backend/dist/index.js"]
