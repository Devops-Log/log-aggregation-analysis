FROM golang:1.27.5-alpine3.24@sha256:73ccbb50bd7aee45389a12248d61e76f144a841429551fd6208201b535b09868 AS build
WORKDIR /src
ADD https://github.com/google/cadvisor.git#e7ac1ef01ef00f37ada9ee6ca523bc7ce41ea6aa /src
WORKDIR /src/cmd
ENV CGO_ENABLED=0 GOMAXPROCS=2 GOTOOLCHAIN=local
COPY go.mod go.sum ./
RUN --mount=type=cache,target=/go/pkg/mod --mount=type=cache,target=/root/.cache/go-build go build -mod=readonly -p 2 -trimpath -tags netgo -ldflags '-X github.com/google/cadvisor/lib/version.Version=v0.62.0 -X github.com/google/cadvisor/lib/version.Revision=e7ac1ef01ef00f37ada9ee6ca523bc7ce41ea6aa' -o /out/cadvisor .
FROM scratch
COPY --from=build /out/cadvisor /usr/bin/cadvisor
COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/ca-certificates.crt
COPY --from=build /src/LICENSE /LICENSE
EXPOSE 8080
ENTRYPOINT ["/usr/bin/cadvisor"]
