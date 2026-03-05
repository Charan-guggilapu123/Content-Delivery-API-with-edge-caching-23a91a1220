# Content Delivery API - High-Performance CDN-Integrated Content Distribution

A robust, production-grade content delivery API built with Node.js and Express, designed to minimize latency for global users and maximize cache hit rates at the edge.

## Features

- **HTTP Caching**: Full support for ETags, Last-Modified headers, and Cache-Control directives
- **Conditional Requests**: 304 Not Modified responses for unchanged content using If-None-Match headers
- **Asset Versioning**: Immutable content versioning for permanent caching
- **Private Asset Access**: Secure temporary access tokens for private content
- **CDN Integration**: Seamless integration with major CDNs (Cloudflare, CloudFront, Fastly)
- **Object Storage Integration**: Support for AWS S3, Google Cloud Storage, and MinIO

## Quick Start

### Prerequisites

- Node.js 20+
- Docker and Docker Compose

### Setup

1. **Install dependencies**

```bash
npm install
```

2. **Configure environment**

```bash
cp .env.example .env
```

3. **Start services**

```bash
docker-compose up -d
```

4. **Initialize database**

```bash
npm run migrate
```

5. **Verify API**

```bash
curl http://localhost:3000/health/health
```

## Usage

### Upload Asset

```bash
curl -X POST http://localhost:3000/assets/upload \
  -F "file=@/path/to/file"
```

### Download Asset

```bash
curl http://localhost:3000/assets/{asset-id}/download
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/assets/upload` | Upload new asset |
| GET | `/assets/:id/download` | Download asset |
| HEAD | `/assets/:id/download` | Check metadata |
| POST | `/assets/:id/publish` | Create new version |
| GET | `/assets/public/:version_id` | Get versioned asset |
| POST | `/assets/:id/token` | Generate access token |
| GET | `/assets/private/:token` | Access private asset |

## Testing

```bash
npm test
npm run benchmark
```

## Documentation

- [ARCHITECTURE.md](./docs/ARCHITECTURE.md) - System design
- [API_DOCS.md](./docs/API_DOCS.md) - API specification
- [PERFORMANCE.md](./docs/PERFORMANCE.md) - Performance metrics

## License

MIT