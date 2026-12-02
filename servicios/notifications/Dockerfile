# Imagen del servicio notifications (Node.js + Express)
FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production

# Primero solo las dependencias: Docker reutiliza esta capa si package*.json no cambia
COPY package*.json ./
RUN npm ci --omit=dev

COPY src ./src

USER node
EXPOSE 3006
CMD ["node", "src/index.js"]
