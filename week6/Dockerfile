FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund && npm cache clean --force
COPY app.js index.js ./
USER node
EXPOSE 3000
CMD ["node", "index.js"]
