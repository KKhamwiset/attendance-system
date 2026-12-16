#!/bin/sh
# What CI runs for the API (`bun run test:ci`). Needs DATABASE_URL / TEST_DATABASE_URL like `bun test`.
set -e

# 1. every test file, in the usual order (this also applies the migrations to the test database)
bun test

# 2. the same files in reverse order: each file must start from an empty database (test/reset.ts) and pass whatever
#    ran before it. A test that leans on rows another file left behind fails here, not on some later pull request.
bun test $(ls test/*.test.ts | sort -r)

# 3. schema.prisma has no change without a migration: the test database now holds exactly the migrations,
#    and it must match the schema the app is built from
bunx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
