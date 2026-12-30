FROM golang:1.27.5-alpine3.24@sha256:73ccbb50bd7aee45389a12248d61e76f144a841429551fd6208201b535b09868 AS build
RUN apk add --no-cache bash
WORKDIR /src
ADD https://github.com/prometheus/prometheus.git#8d4afb1da02452495817b84b30206c3ef13415e2 /src
ENV CGO_ENABLED=0 GOMAXPROCS=2 GOTOOLCHAIN=local
ADD --checksum=sha256:02c12ea91c3934730713cb7e6b4d90cc5575c198f86c67009b8e9f1d37794d10 https://github.com/prometheus/prometheus/releases/download/v3.13.7/prometheus-web-ui-3.13.7.tar.gz /tmp/ui.tar.gz
RUN tar -xzf /tmp/ui.tar.gz -C web/ui && sed -i 's/\r$//' scripts/compress_assets.sh && bash scripts/compress_assets.sh
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build go build -mod=readonly -p 2 -trimpath -tags netgo,builtinassets -ldflags '-X github.com/prometheus/common/version.Version=3.13.7 -X github.com/prometheus/common/version.Revision=8d4afb1da02452495817b84b30206c3ef13415e2' -o /out/ ./cmd/prometheus ./cmd/promtool
RUN mkdir -p /prometheus && chown 65532:65532 /prometheus
FROM scratch
COPY --from=build /out/ /bin/
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=build --chown=65532:65532 /prometheus /prometheus
COPY --from=build /src/documentation/examples/prometheus.yml /etc/prometheus/prometheus.yml
COPY --from=build /src/LICENSE /src/NOTICE /licenses/
USER 65532:65532
WORKDIR /prometheus
EXPOSE 9090
ENTRYPOINT ["/bin/prometheus"]
CMD ["--config.file=/etc/prometheus/prometheus.yml","--storage.tsdb.path=/prometheus"]
