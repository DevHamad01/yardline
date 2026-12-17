# Yardline web app: built with Vite, served by nginx, which also forwards the API and the
# live socket to the server container. Built from the repo root: docker compose up --build
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace @yardline/web --workspace @yardline/shared --include-workspace-root=false
COPY packages/shared packages/shared
COPY apps/web apps/web
RUN npm run build --workspace @yardline/web

FROM nginx:1.29-alpine
COPY apps/web/docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
