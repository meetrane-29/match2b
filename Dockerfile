# Match2B self-hosted server. Zero runtime dependencies.
FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8080 DATA_DIR=/data
COPY package.json ./
COPY packages/core ./packages/core
COPY server ./server
COPY web ./web
COPY examples ./examples
COPY docs/assets ./docs/assets
RUN npm install --omit=dev --no-audit --no-fund --ignore-scripts && mkdir -p /data && chown node:node /data
USER node
VOLUME /data
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:8080/api/health || exit 1
CMD ["node", "server/src/server.js"]
