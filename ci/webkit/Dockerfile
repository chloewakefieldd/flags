# Keep the same Ubuntu release, Node major and Playwright version as production QA.
FROM node:22-bookworm-slim AS node-runtime
FROM ubuntu:24.04
LABEL org.opencontainers.image.source="https://github.com/chloewakefieldd/flags"
LABEL org.opencontainers.image.description="WebKit-only Flags browser QA (Playwright 1.55.0)"
ENV DEBIAN_FRONTEND=noninteractive LANG=C.UTF-8 LC_ALL=C.UTF-8 PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=node-runtime /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/npm
RUN ln -s ../lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm && \
    ln -s ../lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx && \
    apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=20 update && \
    apt-get -o Acquire::Retries=2 -o Acquire::http::Timeout=20 install -y --no-install-recommends ca-certificates curl && \
    npm install --prefix /tmp/webkit-client --no-save --package-lock=false --no-audit --no-fund playwright@1.55.0 && \
    node /tmp/webkit-client/node_modules/playwright/cli.js install --with-deps webkit && \
    chmod -R a+rX /ms-playwright && \
    node --input-type=commonjs -e 'const {webkit}=require("/tmp/webkit-client/node_modules/playwright"); (async()=>{const b=await webkit.launch();try{const p=await b.newPage();await p.setContent("<h1>WebKit ready</h1>");if(await p.locator("h1").textContent()!=="WebKit ready")throw Error("Smoke test failed");}finally{await b.close();}})().catch(e=>{console.error(e);process.exitCode=1;})' && \
    rm -rf /tmp/webkit-client /root/.npm /var/lib/apt/lists/*
