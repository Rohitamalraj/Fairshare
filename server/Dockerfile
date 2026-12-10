# Fairshare API. Secrets come from the host's environment variables, never from the image.
FROM node:26-slim
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
COPY data ./data
COPY public ./public
ENV NODE_ENV=production PORT=8787 DATABASE_PATH=/data/fairshare.db
RUN mkdir -p /data
EXPOSE 8787
CMD ["npx", "tsx", "src/index.ts"]
