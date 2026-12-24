# Dashboard web : build Vite puis service statique par nginx
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
# URL de l'API vue par le navigateur (injectée au build par Vite)
ARG VITE_API_URL=http://localhost:8000
ARG VITE_MLFLOW_URL=http://localhost:5000
ARG VITE_KAFKA_UI_URL=http://localhost:8081
ENV VITE_API_URL=$VITE_API_URL VITE_MLFLOW_URL=$VITE_MLFLOW_URL VITE_KAFKA_UI_URL=$VITE_KAFKA_UI_URL
RUN npm run build

FROM nginx:1.29-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
