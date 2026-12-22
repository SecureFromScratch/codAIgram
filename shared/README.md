# Shared infrastructure

Reserved for infrastructure shared by Codaigram projects.
# Shared infrastructure

This project holds infrastructure used by the client, server, and scanner.

Keyed class-diagram types use `JsonMap` from `@untrust/vv/zod`. Keys are
validated VV values, such as `CodingIdentifier`; parse string-keyed JSON
through a VV `recordMap` schema so keys become validated values at the boundary.

The root TypeScript solution builds `shared` before the client, server, and
scanner. Run `npm install` at the project root to link workspace packages, and
build the TypeScript solution before running a consumer so `dist` files exist.
