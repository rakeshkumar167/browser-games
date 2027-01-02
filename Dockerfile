# FRACTURE is TypeScript, so it is built here first. The other games are plain files.
FROM node:22-alpine AS fracture
WORKDIR /arcade/fracture-src
COPY fracture-src/package.json fracture-src/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY fracture-src ./
RUN npm run build

# CHRONO likewise.
FROM node:22-alpine AS chrono
WORKDIR /arcade/chrono-src
COPY chrono-src/package.json chrono-src/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY chrono-src ./
RUN npm run build

FROM nginx:1.27-alpine
# nginx image renders /etc/nginx/templates/*.template with env vars (PORT) at start
ENV PORT=8080
COPY nginx.conf.template /etc/nginx/templates/default.conf.template
COPY index.html /usr/share/nginx/html/index.html
COPY bite-club /usr/share/nginx/html/bite-club
COPY cloudbreaker /usr/share/nginx/html/cloudbreaker
COPY breakwater /usr/share/nginx/html/breakwater
COPY emberwing /usr/share/nginx/html/emberwing
COPY deepdive /usr/share/nginx/html/deepdive
COPY orbital /usr/share/nginx/html/orbital
COPY prism /usr/share/nginx/html/prism
COPY --from=chrono /arcade/chrono /usr/share/nginx/html/chrono
COPY --from=fracture /arcade/fracture /usr/share/nginx/html/fracture
