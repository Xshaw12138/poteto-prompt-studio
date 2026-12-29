FROM node:22-alpine

WORKDIR /workspace

COPY app/package.json app/server.mjs app/cli.mjs app/mcp-server.mjs ./app/
COPY app/engine ./app/engine
COPY app/public ./app/public
COPY knowledge-base/structured ./knowledge-base/structured
COPY sources/manifest.json ./sources/manifest.json
COPY docs/presets ./docs/presets

RUN mkdir -p /workspace/app/data && chown -R node:node /workspace

USER node
WORKDIR /workspace/app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3456 \
    POTETO_USER_KB_PATH=/workspace/app/data/user-kb.json

EXPOSE 3456

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3456) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server.mjs"]
