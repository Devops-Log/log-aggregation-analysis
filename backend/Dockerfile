FROM node:24-alpine3.24@sha256:0a86784c21bbebb1d901d01fcfb06659da580c0d7e81a712d93e4fa2fb3a89f0 AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src

RUN npm run build


FROM node:24-alpine3.24@sha256:0a86784c21bbebb1d901d01fcfb06659da580c0d7e81a712d93e4fa2fb3a89f0 AS dependencies

WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci --omit=dev

FROM alpine:3.24@sha256:f59abe656b692d901e184be3445e084786602108599d2a51d229c0f5a48c71bf AS production

RUN apk upgrade --no-cache \
    && apk add --no-cache libstdc++ libgcc \
    && addgroup -S centrallog \
    && adduser -S -G centrallog centrallog

WORKDIR /app
ENV NODE_ENV=production

COPY --from=builder /usr/local/bin/node /usr/local/bin/node
COPY --from=dependencies --chown=centrallog:centrallog /app/node_modules ./node_modules
COPY --from=builder --chown=centrallog:centrallog /app/dist ./dist

USER centrallog

EXPOSE 5000

CMD ["node", "dist/server.js"]
