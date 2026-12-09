FROM node:22-bookworm-slim

ENV DEBIAN_FRONTEND=noninteractive
RUN apt-get update && apt-get install -y --no-install-recommends nginx ca-certificates gettext-base && rm -rf /var/lib/apt/lists/*
RUN npm install --global genieacs@1.2.16

RUN mkdir -p /run/nginx
COPY genieacs-render/nginx.conf.template /etc/nginx/nginx.conf.template
COPY genieacs-render/start.sh /usr/local/bin/start-genieacs.sh
RUN chmod +x /usr/local/bin/start-genieacs.sh

ENV CWMP_INTERFACE=127.0.0.1 \
    CWMP_PORT=7547 \
    CWMP_WORKER_PROCESSES=1 \
    NBI_INTERFACE=127.0.0.1 \
    NBI_PORT=7557 \
    NBI_WORKER_PROCESSES=1

EXPOSE 10000
CMD ["/usr/local/bin/start-genieacs.sh"]
