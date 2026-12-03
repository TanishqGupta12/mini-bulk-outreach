FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
COPY packages/shared/package.json packages/shared/
COPY packages/db/package.json packages/db/
COPY packages/queue/package.json packages/queue/
COPY apps/worker/package.json apps/worker/
RUN npm install --workspace=@outreach/shared --workspace=@outreach/db --workspace=@outreach/queue --workspace=@outreach/worker

FROM node:20-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY packages packages
COPY apps/worker apps/worker
RUN npm run build -w @outreach/shared && npm run build -w @outreach/db && npm run build -w @outreach/queue && npm run build -w @outreach/worker

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages ./packages
COPY --from=build /app/apps/worker ./apps/worker
WORKDIR /app/apps/worker
CMD ["node", "dist/index.js"]
