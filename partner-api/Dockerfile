# Stage 1: Build shared allocation package and NestJS API
FROM node:22-bookworm-slim AS builder

WORKDIR /app

# Build shared allocation package
COPY shared/allocation/package*.json ./shared/allocation/
RUN cd shared/allocation && npm ci

COPY shared/allocation/ ./shared/allocation/
RUN cd shared/allocation && npm run build

# Install API dependencies
COPY partner-api/package*.json ./partner-api/
RUN cd partner-api && npm ci

# Build NestJS application
COPY partner-api/ ./partner-api/
RUN cd partner-api && npm run build

# Remove development dependencies
RUN cd partner-api && npm prune --omit=dev

# Stage 2: Production runtime
FROM node:22-bookworm-slim AS runtime

ENV NODE_ENV=production

WORKDIR /app

# Copy shared package required by the API
COPY --from=builder /app/shared/allocation/package.json ./shared/allocation/
COPY --from=builder /app/shared/allocation/dist ./shared/allocation/dist

# Copy compiled API and production dependencies
COPY --from=builder /app/partner-api/package*.json ./partner-api/
COPY --from=builder /app/partner-api/node_modules ./partner-api/node_modules
COPY --from=builder /app/partner-api/dist ./partner-api/dist

WORKDIR /app/partner-api

RUN mkdir -p uploads/reconciliation \
    && chown -R node:node uploads

USER node

EXPOSE 3000

CMD ["node", "dist/main.js"]