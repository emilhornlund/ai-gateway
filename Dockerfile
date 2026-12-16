FROM docker.io/library/node:24.23.0-bookworm-slim@sha256:f3690d9da7fcdea20facb2f14f08cbd0f6e442164d8b4bae44f11e850597b48f AS base
WORKDIR /app

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install --global "$(node -p 'require("./package.json").packageManager')"
RUN pnpm install --frozen-lockfile
COPY tsconfig*.json ./
COPY src ./src
COPY scripts/build-codex-catalog.mjs ./scripts/build-codex-catalog.mjs
RUN pnpm build

FROM build AS production-deps
RUN pnpm prune --prod

FROM base AS runtime
# The native Codex CLI uses the system trust store for device login and inference.
RUN mkdir -p /etc/ssl/certs && \
    node -e "require('node:fs').writeFileSync('/etc/ssl/certs/ca-certificates.crt', require('node:tls').rootCertificates.join('\n') + '\n', {mode: 0o644})"
ENV NODE_ENV=production GATEWAY_BIND=0.0.0.0
COPY --from=production-deps /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY scripts/codex-exec.mjs ./scripts/codex-exec.mjs
RUN install -d -m 0700 -o node -g node /var/lib/ai-gateway/codex /var/lib/ai-gateway/jobs
USER node
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD ["node","-e","fetch('http://127.0.0.1:8080/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node","dist/main.js"]
