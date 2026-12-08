# Office Giant API

Node.js + Express + TypeScript + MongoDB backend for Office Giant.

## Setup

```bash
cp .env.example .env
pnpm install
pnpm dev
```

API base: `http://localhost:4000/api/v1`

## Scripts

| Command | Description |
|---------|-------------|
| `pnpm dev` | Start with hot reload |
| `pnpm build` | Compile TypeScript |
| `pnpm start` | Run compiled `dist/server.js` |

Successful responses are `{ success: true, message, data }`. Errors are `{ success: false, message }`, with `errors` added when validation fails.

## Endpoints

- `GET /api/v1/health`
- `POST /api/v1/auth/register/vendor`
- `POST /api/v1/auth/login`
- `GET /api/v1/auth/me`
- `POST /api/v1/auth/logout`
