# syntax=docker/dockerfile:1
# The Sicaya app as one container: one Node process serves the built front end and /api (the dummy back end).
# It is the scripted app. Real mode (SICAYA_REAL) needs Python and the company's own program, which are not in here.
#
#   docker build -t sicaya-app:local .
#   docker run --rm -p 8860:8860 sicaya-app:local        then open http://localhost:8860
#
# The image holds no cloud's name. On Kubernetes it runs from the chart in deploy/helm/sicaya-app.

ARG NODE_IMAGE=node:24-bookworm-slim

# 1. Build the front end (dist) and the back end (dist-server) with every dependency.
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json vite.config.ts ./
COPY public ./public
COPY shared ./shared
COPY src ./src
COPY server ./server
RUN npm run build

# 2. Only what the built app needs when it runs.
FROM ${NODE_IMAGE} AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force

# 3. The image that runs.
FROM ${NODE_IMAGE}
ENV NODE_ENV=production \
    PORT=8860
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY --from=build /app/dist ./dist
COPY --from=build /app/dist-server ./dist-server
# The starting data is read from server/data when the app starts and on a reset (server/data.ts).
COPY server/data ./server/data
COPY deploy/start.mjs ./deploy/start.mjs
# The only folder the app writes to: the saved data (server/persist.ts). On Kubernetes a volume is mounted here.
RUN mkdir -p /app/.sicaya-state && chown node:node /app/.sicaya-state
# The user "node" of the base image, by number so Kubernetes can check that it is not root.
USER 1000:1000
EXPOSE 8860
CMD ["node", "deploy/start.mjs"]
