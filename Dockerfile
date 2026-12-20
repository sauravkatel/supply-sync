FROM node:22-slim
RUN corepack enable
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile --filter api...
WORKDIR /app/apps/api
ENV PORT=8080
CMD ["pnpm", "start"]
