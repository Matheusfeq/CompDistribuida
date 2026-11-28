# syntax=docker/dockerfile:1

# Etapa 1: baixa dependências direto do registro npm com cache BuildKit e gera o build estático
FROM node:22-alpine AS build
WORKDIR /app

# Camada isolada de dependências (só invalida se package.json ou package-lock.json mudarem)
COPY package.json package-lock.json ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --no-audit --no-fund --prefer-offline

# Copia apenas o código-fonte (node_modules e dist locais são bloqueados pelo .dockerignore)
COPY . .
RUN npm run build

# Etapa 2: imagem final enxuta apenas com Nginx e os assets estáticos compilados
FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
