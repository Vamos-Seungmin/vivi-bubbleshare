FROM node:24.22.3-bookworm-slim AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM dependencies AS application
COPY --chown=node:node . .
RUN npm run build && chown -R node:node .next
USER node
EXPOSE 3000
CMD ["sh", "-c", "npm run db:migrate && npm run db:seed && exec node node_modules/next/dist/bin/next start --hostname 0.0.0.0"]
