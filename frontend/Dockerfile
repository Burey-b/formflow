# Frontend image: build React with Vite, then serve with Nginx.

# ---- build stage ----
FROM node:20-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---- runtime stage ----
FROM nginx:1.27-alpine

# Replace default Nginx config with our SPA + /api proxy config.
COPY nginx.conf /etc/nginx/conf.d/default.conf

# Copy built static files.
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
