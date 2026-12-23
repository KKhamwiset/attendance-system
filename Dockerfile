# One service: Elysia API on $PORT that also serves the built SvelteKit SPA.
# The "pdf" stage is also the local PDF sandbox: docker build --target pdf -t attendance-pdf .
# the official node image via its ECR Public mirror: Docker Hub rate-limits anonymous pulls (CI and builders share IPs)
FROM public.ecr.aws/docker/library/node:22-slim AS pdf
# WeasyPrint + Jinja render the printable reports (python3 /opt/pdf/bin/python) in Sarabun (api/pdf/fonts, copied below;
# TLWG's Laksaman made copied Thai text garble), fonts-dejavu-core the ✓ that Sarabun lacks. pip in a venv, not apt: Debian's weasyprint drags in scipy/sympy/gcc (~1.3GB).
# PyMuPDF cuts the school's FET timetable PDF into one image per room (split_timetable.py).
RUN npm install -g bun@1.3 && apt-get update && apt-get install -y --no-install-recommends \
	openssl ca-certificates python3-venv libpango-1.0-0 libpangoft2-1.0-0 fonts-dejavu-core \
	&& rm -rf /var/lib/apt/lists/* \
	&& python3 -m venv /opt/pdf && /opt/pdf/bin/pip install --no-cache-dir weasyprint==70.0 jinja2==3.1.6 pymupdf==2.2
# fontconfig reads /usr/local/share/fonts by default
COPY api/pdf/fonts/ /usr/local/share/fonts/sarabun/

FROM pdf AS app
WORKDIR /app/web
COPY web/package.json web/package-lock.json ./
RUN npm ci
COPY web/ ./
RUN npm run build

WORKDIR /app/api
COPY api/package.json api/bun.lock ./
RUN bun install --frozen-lockfile
COPY api/ ./
# prisma.config.ts reads DATABASE_URL; generate does not connect, so a placeholder is enough here.
RUN DATABASE_URL=postgresql://build:build@localhost:5432/build bunx prisma generate \
	&& groupadd --system app && useradd --system --gid app --home-dir /app app \
	&& chown -R app:app /app

USER app
ENV NODE_ENV=production WEB_DIR=/app/web/build
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
	CMD ["bun", "-e", "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then((r) => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"]
CMD ["sh", "-c", "bunx prisma migrate deploy && bun prisma/seed-if-empty.ts && bun src/index.ts"]
