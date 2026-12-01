# Servidor ClarityPass (sincronização + versão web)
FROM node:22-alpine
WORKDIR /app
COPY server ./server
COPY src ./src
ENV PORT=8787 DATA_DIR=/data
VOLUME /data
EXPOSE 8787
USER node
CMD ["node", "server/server.js"]
