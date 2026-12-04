# Image of the Home Assistant add-on. The interface must be compiled first
# (npm run build). Production dependencies are installed without install
# scripts: better-sqlite3 ships prebuilt binaries for Alpine (musl), amd64
# and arm64.
FROM node:24-alpine

ARG BUILD_VERSION=dev
ARG BUILD_ARCH=amd64
LABEL io.hass.type="addon" \
      io.hass.version="${BUILD_VERSION}" \
      io.hass.arch="${BUILD_ARCH}" \
      org.opencontainers.image.source="https://github.com/tmarignier/my-upkeep"

ENV NODE_ENV=production \
    PORT=3001 \
    DATABASE_PATH=/data/my-upkeep.db \
    ATTACHMENTS_DIR=/data/attachments

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server server
COPY shared shared
# Fails when the interface has not been compiled.
COPY public/index.html public/index.html
COPY public public

CMD ["node", "server/index.ts"]
