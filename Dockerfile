FROM node:22-slim AS build
WORKDIR /repo
RUN npm install --global pnpm@11.29.1
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages packages
COPY apps/api apps/api
COPY apps/web apps/web
RUN pnpm install --frozen-lockfile --filter @unite/api... --filter @unite/web...
RUN pnpm --filter @unite/api... --filter @unite/web... run build
RUN pnpm --filter @unite/api deploy --prod --legacy /app
# Only what runs here: no browser version, and no libraries for other systems.
RUN cd /app/node_modules/.pnpm \
  && rm -rf onnxruntime-web@*/node_modules/onnxruntime-web/dist/*.wasm \
    onnxruntime-node@*/node_modules/onnxruntime-node/bin/napi-v6/darwin \
    onnxruntime-node@*/node_modules/onnxruntime-node/bin/napi-v6/win32 \
  && mkdir /app/models

FROM node:22-slim
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 WEB_ROOT=/app/web MODEL_CACHE=/app/models
WORKDIR /app
COPY --from=build /app ./
COPY --from=build /repo/apps/web/dist web
RUN chown node:node models
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=30s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:3000/api/health').then(r => process.exit(r.ok ? 0 : 1), () => process.exit(1))"]
CMD ["node", "dist/main.js"]
