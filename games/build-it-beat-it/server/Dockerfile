# Build It, Beat It — multiplayer server
# Portable image: runs on Render, Railway, Fly.io, Cloud Run, or any VPS.
FROM node:20-alpine

WORKDIR /app

# Install production deps first (better layer caching)
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# App source
COPY server.js ./
COPY public ./public

# The server reads PORT from the environment; default 8080.
ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

# Lightweight healthcheck hits the server's /health route
HEALTHCHECK --interval=30s --timeout=4s --start-period=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:${PORT}/health || exit 1

CMD ["node", "server.js"]
