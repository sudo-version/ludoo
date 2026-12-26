# Ludoo — production container image (works on any container host: Render, Railway, Fly.io, Koyeb, VPS, ...)
FROM node:22-alpine

ENV NODE_ENV=production \
    PORT=8080

WORKDIR /app

# Install production dependencies only (express, socket.io, ...)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# Server + shared game engine + production web build
COPY server.js index.html ./
COPY shared ./shared
COPY dist ./dist

# Writable data dir for the identity registry (.data/identities.json), owned by the non-root user
RUN mkdir -p /app/.data && chown -R node:node /app
USER node

EXPOSE 8080
CMD ["node", "server.js"]
