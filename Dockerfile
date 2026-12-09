FROM node:20-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Chemin de base servi, fige dans le paquet par Next. Vide = la racine du
# domaine, ce qui est le cas normal depuis le passage a un domaine dedie.
ARG BASE_PATH=""
ENV BASE_PATH=$BASE_PATH
COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund --legacy-peer-deps
COPY . .
RUN mkdir -p public && npm run build
FROM node:20-alpine AS runtime
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000
RUN addgroup -S nodejs && adduser -S nextjs -G nodejs
COPY --from=build /app/package.json /app/package-lock.json* ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/next.config.* ./
USER nextjs
EXPOSE 3000
CMD ["npm", "run", "start"]
