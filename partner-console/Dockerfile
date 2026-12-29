# Stage 1: Build React application
FROM node:22-bookworm-slim AS builder

WORKDIR /app

COPY partner-console/package*.json ./

RUN npm ci

COPY partner-console/ ./

ARG VITE_API_BASE_URL=/api
ARG VITE_PARTNER_ID

ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}
ENV VITE_PARTNER_ID=${VITE_PARTNER_ID}

RUN test -n "$VITE_PARTNER_ID"

RUN npm run build

# Stage 2: Serve production build using Nginx
FROM nginx:stable-alpine AS runtime

COPY partner-console/nginx.conf /etc/nginx/conf.d/default.conf

COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]