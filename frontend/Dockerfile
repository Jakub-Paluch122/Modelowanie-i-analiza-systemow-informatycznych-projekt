FROM node:22-alpine@sha256:fe4f6d74e20370acb04ad889077d14d0f64a9c8ea6a42bc60cddf1e844699914 AS build
WORKDIR /workspace
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
ARG FRONTEND_OUTPUT=dist/service-desk/browser
RUN npm run build -- --configuration production && test -f "$FRONTEND_OUTPUT/index.html" && mkdir /web && cp -a "$FRONTEND_OUTPUT/." /web/
FROM nginx:stable-alpine@sha256:0e52bd054126cdc040b1276c0af347aeb02a41b9cfe305d6094767ac30e97949
COPY --from=build /web /usr/share/nginx/html
COPY nginx.conf /etc/nginx/nginx.conf
USER 101:101
EXPOSE 8080
HEALTHCHECK --interval=5s --timeout=3s --retries=10 CMD wget -q -O /dev/null http://127.0.0.1:8080/
ENTRYPOINT ["nginx", "-g", "daemon off;"]
