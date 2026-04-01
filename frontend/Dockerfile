# ── Stage 1: Build ───────────────────────────────────────────────────────────
FROM node:20-alpine AS builder

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .

# VITE_API_URL can be passed as a build arg to override the default '/api'
# In most AWS setups the nginx proxy handles routing so the default is fine.
ARG VITE_API_URL=/api
ENV VITE_API_URL=${VITE_API_URL}

RUN npm run build

# ── Stage 2: Serve with nginx ─────────────────────────────────────────────────
FROM nginx:1.27-alpine

# Copy built static files
COPY --from=builder /app/dist /usr/share/nginx/html

# Place nginx config as a template — the official nginx image runs envsubst
# on files in /etc/nginx/templates/ at startup and writes them to conf.d/
COPY nginx.conf /etc/nginx/templates/default.conf.template

EXPOSE 80

# BACKEND_URL must be set at runtime, e.g.:
#   docker run -e BACKEND_URL=http://backend:7776 ...
# For docker-compose the default below is used via the compose env.
ENV BACKEND_URL=http://backend:7776

CMD ["nginx", "-g", "daemon off;"]
