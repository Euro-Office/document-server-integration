# ==============================================================================
# MODULE DOCKERFILE
# This file is not meant to be built standalone. It is consumed by the 
# docker-bake.hcl files in the parent monorepos.
# ==============================================================================

#### BASE ####
FROM ubuntu:24.04 AS web-base
    # apt doesn't retry a 404 or a size mismatch, which a mirror server that
    # lags behind the index gives for a while: try again on a fresh index
    RUN for attempt in 1 2 3 4 5; do \
            apt-get update && \
            apt-get install -y ca-certificates curl gnupg openjdk-21-jdk wget zip brotli bzip2 \
                patch build-essential python3 && \
            curl -fsSL https://deb.nodesource.com/setup_26.x | bash - && \
            apt-get install -y nodejs && \
            npm install -g @yao-pkg/pkg@6.24.0 grunt-cli && \
            break; \
            [ "$attempt" -lt 5 ] || exit 1; \
            sleep 60; \
        done && \
        rm -rf /var/lib/apt/lists/*

#### DOCUMENTSERVER-EXAMPLE ####
FROM web-base AS build-example
    ARG TARGETARCH
    ARG BRANDING_DIR
    ARG COMPANY_NAME

    COPY document-server-integration/web/documentserver-example/nodejs/package*.json /app/
    RUN --mount=type=cache,target=/root/.npm cd /app && npm install
    COPY document-server-integration/web/documentserver-example/nodejs /app

    ### Branding
    ENV COMPANY_NAME=${COMPANY_NAME}
    COPY --from=brand-icons /[d]ocument-server-integration/web/documentserver-example/nodejs /app/
    RUN find /app/config/ -type f -name '*.json' \
        -exec sed -i "s/Euro-Office/${COMPANY_NAME}/g" {} +


    WORKDIR /app
    RUN TARGETARCH_PKG=$(echo "$TARGETARCH" | sed 's/amd64/x64/') && \
        pkg . -t node26-linux-"$TARGETARCH_PKG" --options max_old_space_size=4096 -o /app/example

FROM scratch AS example
    COPY --from=build-example /app/ /example