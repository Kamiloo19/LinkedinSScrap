FROM node:22-bookworm-slim

WORKDIR /app

ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright

COPY package.json package-lock.json ./
RUN npm ci --omit=dev

# Installs the Chromium build that matches the Playwright version in package-lock.json
RUN npx playwright install --with-deps --only-shell chromium \
  && rm -rf /var/lib/apt/lists/*

COPY src ./src
COPY api ./api
COPY public ./public

# Everything that must survive a restart lives in /app/data (the Liara disk).
# The daily scheduler stays off until SCHEDULER_ENABLED=true is set.
ENV NODE_ENV=production \
    PORT=3000 \
    CONFIG_PATH=/app/data/config.json \
    OUTPUT_DIR=data/out \
    SCHEDULER_ENABLED=false

EXPOSE 3000
CMD ["node", "src/server.js"]
