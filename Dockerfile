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
