FROM golang:1.27.5-bookworm@sha256:d545147393d9f53226bb60624f0f53a6173493c9d3eb456ec800e15b9152036e AS builder
ENV CGO_ENABLED=1 GOTOOLCHAIN=local GOMAXPROCS=2 GOGC=50
ADD --checksum=sha256:8e0cb693bfcff9e2a66d042da70023501070af7fbbc92cebd85159f1d0b3fddd https://codeload.github.com/grafana/grafana/tar.gz/78dbf8b6f4c31b0781eb958e129b72ab130e3ac4 /tmp/source.tar.gz
RUN mkdir /src && tar -xzf /tmp/source.tar.gz -C /src --strip-components=1 && rm /tmp/source.tar.gz
WORKDIR /src
COPY disable-tempo.patch /tmp/disable-tempo.patch
RUN git apply --check /tmp/disable-tempo.patch && git apply /tmp/disable-tempo.patch
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build go build -mod=readonly -p 2 -trimpath -buildvcs=false -tags oss -ldflags '-X main.version=13.1.13 -X main.commit=010505766bf14d22c5297fec5eb90e74ebc62398 -X main.buildBranch=v13.1.13' -o /out/grafana ./pkg/cmd/grafana
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build go test -trimpath -mod=readonly -p 2 -tags oss ./pkg/services/pluginsintegration/coreplugin
RUN go version -m /out/grafana > /out/build-info.txt && ! grep -F 'github.com/grafana/tempo' /out/build-info.txt
FROM dhi.io/grafana:13.1.13@sha256:77e475aaaabc21e15f65f32fb512b951bc6becfaffae2b804fb19165647abb3a AS application
FROM cgr.dev/chainguard/wolfi-base@sha256:0832f44406b8c9adac5783a829e2cae1daa7a7f32f56e61135f13151995385fc
RUN apk add --no-cache libstdc++=16.2.0-r5 tzdata=2026f-r1
COPY --from=application /usr/share/grafana /usr/share/grafana
COPY --from=application /etc/grafana /etc/grafana
COPY --from=builder /out/grafana /usr/share/grafana/bin/grafana
RUN rm -rf /usr/share/grafana/data/plugins-bundled/tempo && mkdir -p /var/lib/grafana /var/log/grafana && chown -R 65532:65532 /var/lib/grafana /var/log/grafana
ENV GF_PLUGINS_ALLOW_LOADING_UNSIGNED_PLUGINS="" GF_PLUGINS_PREINSTALL_AUTO_UPDATE=false GRAFANA_VERSION=13.1.13 PATH=/usr/share/grafana/bin:/usr/sbin:/sbin:/usr/bin:/bin
USER 65532:65532
WORKDIR /var/lib/grafana
EXPOSE 3000
ENTRYPOINT ["grafana","server","--homepath=/usr/share/grafana","--config=/etc/grafana/grafana.ini","--packaging=docker","cfg:default.log.mode=console","cfg:default.paths.data=/var/lib/grafana","cfg:default.paths.logs=/var/log/grafana","cfg:default.paths.plugins=/var/lib/grafana/plugins","cfg:default.paths.provisioning=/etc/grafana/provisioning"]
