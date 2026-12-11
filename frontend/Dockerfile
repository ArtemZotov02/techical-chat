# Build context: repository root, because the frontend compiles the socket contract
# from backend/src/contracts. Ignore rules: frontend/Dockerfile.dockerignore

FROM node:24-alpine AS build
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
COPY backend/src/contracts /app/backend/src/contracts
RUN npm run build

FROM nginx:1.29-alpine
COPY frontend/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY frontend/nginx/40-api-upstream.sh /docker-entrypoint.d/40-api-upstream.sh
RUN chmod +x /docker-entrypoint.d/40-api-upstream.sh
COPY --from=build /app/frontend/dist /usr/share/nginx/html
