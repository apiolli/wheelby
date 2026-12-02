# Frontend de Wheelby: se compila con Node y se sirve como archivos estáticos con nginx.
# Lo levanta el servicio "web" de docker-compose.yml (http://localhost:5173).

# 1. Build: dependencias exactas del lock y build de producción.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# URL pública de la API que usa el navegador (no es un secreto). Vite la fija al compilar.
ARG VITE_API_URL=http://localhost:8080
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build

# 2. Servir: solo el resultado del build (ni código fuente ni .env).
FROM nginx:alpine
RUN rm -rf /usr/share/nginx/html/*
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
