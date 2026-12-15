# ---- Build stage: compile the React app ----
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# ---- Run stage: serve the built files with nginx ----
FROM nginx:1.27-alpine
# nginx fills in ${BACKEND_URL} from the environment at start-up
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
ENV BACKEND_URL=https://todo-warmup-backend.onrender.com \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
EXPOSE 80
