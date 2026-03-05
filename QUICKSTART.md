# QuickStart Guide - Content Delivery API

## Prerequisites

- Node.js 20+
- Docker and Docker Compose
- 4GB RAM minimum
- Port 3000, 5432, 9000, 9001 available

## Start in 5 Minutes

### 1. Copy Environment File

```bash
cp .env.example .env
```

### 2. Start Services

```bash
docker-compose up -d
```

Wait 10-15 seconds for PostgreSQL and MinIO to initialize.

### 3. Initialize Database

```bash
npm install
npm run migrate
```

### 4. Verify Setup

```bash
curl http://localhost:3000/health/health
```

Expected response:
```json
{"status":"ok","timestamp":"...","uptime":...}
```

## Basic Usage

### Upload File

```bash
curl -X POST http://localhost:3000/assets/upload \
  -F "file=@myfile.pdf"
```

Save the returned `id` for next steps.

### Download File

```bash
curl http://localhost:3000/assets/{id}/download > downloaded.pdf
```

### Create Private Asset

```bash
curl -X POST http://localhost:3000/assets/upload \
  -F "file=@secret.pdf" \
  -F "private=true"
```

### Generate Access Token

```bash
curl -X POST http://localhost:3000/assets/{id}/token
```

Use returned token to access private asset:
```bash
curl http://localhost:3000/assets/private/{token} > secret.pdf
```

## Run Tests

```bash
npm test
```

Expected: All tests passing ✓

## Run Benchmark

```bash
npm run benchmark
```

Generates benchmark-results.json with performance metrics.

## Access Interfaces

### API
- Endpoint: http://localhost:3000
- Health: http://localhost:3000/health/health

### MinIO Console (Object Storage)
- URL: http://localhost:9001
- Username: minioadmin
- Password: minioadmin

### PostgreSQL Database
- Host: localhost:5432
- Username: user
- Password: password
- Database: content_delivery_api

Use any PostgreSQL client to connect.

## Stop Services

```bash
docker-compose down
```

Remove volumes (delete data):
```bash
docker-compose down -v
```

## Troubleshooting

### Port Already in Use

If ports 3000, 5432, or 9000 are in use:

**Option 1**: Kill existing processes
```bash
# Windows
Get-Process | Where-Object {$_.Port -eq 3000} | Stop-Process
```

**Option 2**: Change ports in docker-compose.yml

### Database Connection Failed

Wait 15 seconds after `docker-compose up -d`, then retry.

```bash
docker-compose logs postgres
```

### API Not Responding

Check if container is running:
```bash
docker-compose ps
```

View logs:
```bash
docker-compose logs app-service
```

## Development Mode

Start with auto-reload:
```bash
npm run dev
```

Code changes automatically reload the server.

## Production Deployment

### Build Docker Image

```bash
docker build -t content-delivery-api:latest .
```

### Deploy

1. Set production environment variables in `.env`
2. Configure CDN (Cloudflare, CloudFront, etc.)
3. Deploy using your cloud platform
4. Monitor using health endpoints

## Configuration

Key environment variables for customization:

```env
PORT=3000                           # API port
TOKEN_EXPIRY_MINUTES=60             # Token lifetime
CACHE_MAX_AGE_PUBLIC=31536000       # Public asset cache
CDN_ENABLED=false                   # Enable CDN integration
CDN_PROVIDER=cloudflare             # CDN provider
CDN_ZONE_ID=your_zone_id           # Cloudflare zone
CDN_API_TOKEN=your_api_token       # Cloudflare token
```

See `.env.example` for complete configuration.

## Next Steps

1. **Read Full Documentation**
   - [README.md](./README.md) - Complete project overview
   - [API_DOCS.md](./docs/API_DOCS.md) - All endpoints
   - [ARCHITECTURE.md](./docs/ARCHITECTURE.md) - System design

2. **Configure for Production**
   - Set up PostgreSQL production database
   - Configure S3/Cloud Storage
   - Setup CDN integration
   - Configure security credentials

3. **Integrate with Frontend**
   - Use API endpoints for uploads
   - Download files with conditional requests
   - Handle private access tokens

4. **Monitor Performance**
   - Watch cache hit ratios
   - Monitor response times
   - Track error rates

## Support

For issues or questions:
1. Check [README.md](./README.md)
2. Review [API_DOCS.md](./docs/API_DOCS.md)
3. Check logs: `docker-compose logs`

Happy coding! 🚀
