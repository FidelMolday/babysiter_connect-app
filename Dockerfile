# Multi-stage Docker build for BabySitter Connect
# Stage 1: Build stage
FROM node:20-alpine AS builder

# Install pnpm
RUN npm install -g pnpm

WORKDIR /app

# Copy package files and patches first (better layer caching)
COPY package.json pnpm-lock.yaml ./
COPY patches ./patches

# Install all dependencies (including devDependencies for build)
RUN pnpm install

# Copy source code
COPY . .

# Run build (builds frontend with Vite + backend with esbuild)
RUN rm -rf dist/ && pnpm run build

# Stage 2: Production stage
FROM node:20-alpine

WORKDIR /app

# Install pnpm for production dependencies
RUN npm install -g pnpm

# Copy package files and patches
COPY --from=builder /app/package.json ./
COPY --from=builder /app/pnpm-lock.yaml ./
COPY --from=builder /app/patches ./patches

# Install only production dependencies
RUN pnpm install --prod

# Copy built artifacts from builder
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/drizzle ./drizzle

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/api/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})" || exit 1

CMD ["node", "dist/index.prod-minimal.cjs"]
