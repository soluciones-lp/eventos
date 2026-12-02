# Imagen del servicio orders (Node.js + Express)
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

# Primero solo las dependencias: Docker reutiliza esta capa si package*.json no cambia
COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src
COPY sql ./sql

USER node
EXPOSE 3003
CMD ["node", "src/index.js"]
