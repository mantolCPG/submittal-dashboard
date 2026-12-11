# Submittal Dashboard: one container for Render (testing) or Azure App Service (production).
FROM node:22-bookworm-slim

# LibreOffice converts vendor Word/Excel/PowerPoint files to PDF.
RUN apt-get update \
  && apt-get install -y --no-install-recommends libreoffice-writer libreoffice-calc libreoffice-impress fonts-dejavu fonts-liberation openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci
COPY . .
RUN npx prisma generate && npm run build

ENV NODE_ENV=production
ENV PORT=10000
ENV STORAGE_DIR=/app/storage
EXPOSE 10000

# Apply database migrations and load the starting CSI list / submittal types, then start.
CMD ["sh", "-c", "npx prisma migrate deploy && npx prisma db seed && npm start"]
