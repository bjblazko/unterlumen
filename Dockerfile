# ── Stage 1: build ───────────────────────────────────────────────────────────
# A glibc builder: the binary loads ONNX Runtime with dlopen (ADR-0051), so
# it names the system's loader, and the linker takes the builder's — musl on
# Alpine, which the Debian runtime below does not have.
FROM golang:1.27-trixie AS builder

WORKDIR /build/src

ARG VERSION=dev

# Cache dependencies before copying source
COPY src/go.mod src/go.sum ./
RUN go mod download

COPY src/ .

RUN CGO_ENABLED=0 GOOS=linux \
    go build -ldflags="-s -w -X main.Version=${VERSION}" -o /unterlumen .

# ExifTool from its maker rather than Debian: trixie's 13.25 runs Perl code
# hidden in a photo when tags are copied from it (CVE-2026-151084), which
# export and crop do, and Debian has no fix for trixie. Pinned and checked
# against the SHA-256 that https://exiftool.org/checksums.txt published.
ARG EXIFTOOL_VERSION=13.69
ARG EXIFTOOL_SHA256=6426f72d4c1e4f5893f0d00da7b4131512c31722bed07fc15f189f50b2c9af36
RUN curl -fsSL -o /tmp/exiftool.tar.gz \
        "https://sourceforge.net/projects/exiftool/files/Image-ExifTool-${EXIFTOOL_VERSION}.tar.gz/download" \
    && echo "${EXIFTOOL_SHA256}  /tmp/exiftool.tar.gz" | sha256sum -c - \
    && mkdir /exiftool \
    && tar -xzf /tmp/exiftool.tar.gz -C /exiftool --strip-components=1

# ── Stage 2: runtime ─────────────────────────────────────────────────────────
FROM debian:trixie-slim

# Unterlumen is Apache-2.0. The tools below keep their own licenses (GPL and
# LGPL among them); /usr/share/doc/unterlumen/README.txt says where their
# license texts and sources are.
LABEL org.opencontainers.image.licenses="Apache-2.0" \
      org.opencontainers.image.source="https://github.com/bjblazko/unterlumen"

# Install external tools bundled in the image:
#   ffmpeg            — HEIF/HEIC embedded preview extraction, WebP export (built with libwebp),
#                       videos' still frames, metadata and hover clips (H.264 through Debian's
#                       libx264; ADR-0058 records the patent note)
#   libheif-examples  — heif-convert; primary HEIC decoder on Linux; handles Fujifilm HEIC
#                       files that have no embedded JPEG stream ffmpeg can probe.
#   libheif-plugin-libde265 — libheif's HEVC decoder. Since libheif 1.16 (trixie) decoders
#                       are plugins of their own; without it heif-convert reports
#                       "Unsupported codec" for every HEIC file.
#   webp              — cwebp; fallback WebP encoder used when ffmpeg lacks libwebp (rare on
#                       Debian, but present in minimal/custom ffmpeg builds or arm64 variants)
#   perl              — runs ExifTool, which comes from the builder stage (see there)
#   ca-certificates   — TLS roots (for future HTTPS or CDN map tiles)
# upgrade first: the base image can lag behind trixie-security, and install
# alone leaves its own packages as they are.
RUN apt-get update \
    && apt-get upgrade -y \
    && apt-get install -y --no-install-recommends \
        ffmpeg \
        libheif-examples \
        libheif-plugin-libde265 \
        webp \
        perl \
        ca-certificates \
    && rm -rf /var/lib/apt/lists/*

COPY --from=builder /exiftool /opt/exiftool
RUN ln -s /opt/exiftool/exiftool /usr/local/bin/exiftool && exiftool -ver

# Non-root user. /data and /cache exist in the image and are writable for any
# user, because a NAS often runs the container as the owner of the photos
# (user: in compose) rather than as 1000, and a named volume takes its
# permissions from here.
RUN useradd -u 1000 -m unterlumen \
    && mkdir -p /data /cache \
    && chmod 0777 /data /cache
USER unterlumen

COPY --from=builder /unterlumen /unterlumen
# Fails the build if the binary cannot start here, e.g. for want of its loader.
RUN /unterlumen -h >/dev/null 2>&1; [ $? -ne 127 ]

# Licenses and where the sources of everything in the image are.
COPY LICENSE packaging/docker/README.txt /usr/share/doc/unterlumen/
COPY src/web/licenses/*.txt /usr/share/doc/unterlumen/licenses/

# Defaults suitable for container use:
#   UNTERLUMEN_BIND=0.0.0.0      — listen on all interfaces
#   UNTERLUMEN_PORT=8080         — standard port
#   UNTERLUMEN_ROOT_PATH=/photos — server mode, navigation locked to mount
#   UNTERLUMEN_CACHE_DIR=/cache  — persistent cache volume; mount /cache for reuse across restarts
#   UNTERLUMEN_LIB_DIR=/data     — libraries, their thumbnails and what Publish builds; mount
#                                  /data, or they are gone when the container is replaced
ENV UNTERLUMEN_BIND=0.0.0.0 \
    UNTERLUMEN_PORT=8080 \
    UNTERLUMEN_ROOT_PATH=/photos \
    UNTERLUMEN_CACHE_DIR=/cache \
    UNTERLUMEN_LIB_DIR=/data

VOLUME /photos
VOLUME /cache
VOLUME /data
EXPOSE 8080

ENTRYPOINT ["/unterlumen"]
