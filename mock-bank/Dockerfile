FROM node:22-bookworm-slim

ENV NODE_ENV=production

WORKDIR /app

COPY package.json ./

COPY mock-bank/ ./mock-bank/

USER node

EXPOSE 4000

CMD ["node", "mock-bank/server.js"]