# Content Delivery API - Architecture

## System Overview

The Content Delivery API is designed as a high-performance, scalable content distribution system with integrated CDN support and sophisticated caching strategies. The architecture separates concerns across multiple layers: API gateway, business logic, data persistence, and cloud storage.

## Architecture Diagram

```
┌─────────────────────────────────────────────────────────────────┐
│                         CDN Edge Layer                          │
│              (Cloudflare, CloudFront, or Fastly)               │
├─────────────────────────────────────────────────────────────────┤
│                   HTTP Caching Layer                            │
│  (304 Not Modified, ETag Validation, Cache-Control Headers)    │
├─────────────────────────────────────────────────────────────────┤
│                    API Gateway & Routing                        │
│                 (Express.js Router, Rate Limit)                │
├─────────────────────────────────────────────────────────────────┤
│                    Controller Layer                             │
│   (AssetController, HealthController)                          │
├─────────────────────────────────────────────────────────────────┤
│                    Service Layer                                │
│  (AssetService, StorageService, CDNService)                    │
├─────────────────────────────────────────────────────────────────┤
│                    Model Layer (ORM)                            │
│  (Asset, AssetVersion, AccessToken Models)                     │
├─────────────────────────────────────────────────────────────────┤
│                   Data Persistence Layer                        │
│          ┌──────────────┬────────────┬──────────────┐           │
│          │  PostgreSQL  │ S3 Storage │ Token Manager│           │
│          └──────────────┴────────────┴──────────────┘           │
└─────────────────────────────────────────────────────────────────┘
```

## Component Architecture

### 1. Express.js Application (`src/index.js`)

**Purpose**: Main application entry point and middleware configuration.

**Responsibilities**:
- Initialize HTTP server on configured port
- Setup middleware (helmet for security, rate limiting, logging)
- Configure route handlers
- Handle global error handling
- Database connection management

**Key Features**:
- Helmet.js for security headers
- Express rate limiter to prevent abuse
- Request logging for monitoring
- Graceful shutdown handling

### 2. Routing Layer (`src/routes/`)

**Files**:
- `assets.js`: Asset management endpoints
- `health.js`: Health check endpoint

**Responsibilities**:
- Define REST endpoints and HTTP methods
- Configure multer for file uploads
- Route requests to appropriate controllers
- Parameter validation at route level

### 3. Controller Layer (`src/controllers/`)

**Files**:
- `AssetController.js`: Handles all asset-related requests
- `HealthController.js`: Health check responses

**Responsibilities**:
- Parse request parameters and body
- Call appropriate service methods
- Format responses
- Handle HTTP status codes
- Implement conditional request logic (ETags, If-None-Match)
- Set cache headers

**Key Methods**:
- `upload()`: POST /assets/upload
- `download()`: GET /assets/:id/download with 304 support
- `head()`: HEAD /assets/:id/download
- `publish()`: POST /assets/:id/publish
- `getPublicVersion()`: GET /assets/public/:version_id
- `getPrivate()`: GET /assets/private/:token
- `generateToken()`: POST /assets/:id/token

### 4. Service Layer (`src/services/`)

**Files**:
- `AssetService.js`: Business logic for asset management
- `StorageService.js`: Cloud storage operations
- `CDNService.js`: CDN cache invalidation

**AssetService Responsibilities**:
- Orchestrate asset upload workflow
- Manage versioning logic
- Generate and manage access tokens
- Handle asset deletion with cleanup
- Coordinate with Storage and CDN services

**StorageService Responsibilities**:
- Upload files to S3/MinIO
- Download files from storage
- Copy files for versioning
- Delete files from storage
- Generate signed URLs
- Check file existence

**CDNService Responsibilities**:
- Trigger cache invalidation on asset updates
- Support multiple CDN providers (Cloudflare, CloudFront, Fastly)
- Handle invalidation errors gracefully

### 5. Model Layer (`src/models/`)

**Files**:
- `Asset.js`: Asset data model
- `AssetVersion.js`: Version tracking model
- `AccessToken.js`: Token management model

**Responsibilities**:
- CRUD operations on database entities
- Query construction and execution
- Transaction management
- Data validation at model level

**Database Schema**:

```sql
-- Assets table: Core asset metadata
CREATE TABLE assets (
  id UUID PRIMARY KEY,
  object_storage_key VARCHAR(255) UNIQUE NOT NULL,
  filename VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT NOT NULL,
  etag VARCHAR(255) NOT NULL,  -- Strong ETag (SHA-256)
  current_version_id UUID,      -- Latest version reference
  is_private BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP,
  updated_at TIMESTAMP
);

-- Versions table: Immutable version history
CREATE TABLE asset_versions (
  id UUID PRIMARY KEY,
  asset_id UUID NOT NULL REFERENCES assets(id),
  object_storage_key VARCHAR(255) UNIQUE NOT NULL,
  etag VARCHAR(255) NOT NULL,
  created_at TIMESTAMP
);

-- Tokens table: Temporary access credentials
CREATE TABLE access_tokens (
  token VARCHAR(255) PRIMARY KEY,  -- Cryptographically secure random string
  asset_id UUID NOT NULL REFERENCES assets(id),
  expires_at TIMESTAMP NOT NULL,
  created_at TIMESTAMP
);
```

### 6. Utilities (`src/utils/`)

**Files**:
- `crypto.js`: Cryptographic operations

**Functions**:
- `generateETag()`: SHA-256 hash of file content
- `generateSecureToken()`: Cryptographic random token generation
- `generateStorageKey()`: Unique storage key generation
- `parseIfNoneMatch()`: ETag parser for conditional requests

### 7. Middleware (`src/middleware/`)

**Files**:
- `cache.js`: Caching-related middleware

**Features**:
- ETag validation
- Origin shielding (prevent direct access)

### 8. Configuration (`src/config/`)

**Files**:
- `database.js`: PostgreSQL connection pool
- `storage.js`: S3/MinIO client initialization

## Request Flow Diagrams

### Public Asset Download Flow

```
Client Request
    ↓
CDN Edge Cache
    ↓ (cache miss or conditional)
API Rate Limiter
    ↓
GET /assets/:id/download Handler
    ↓
Parse If-None-Match Header
    ↓
AssetController.download()
    ↓
AssetService.downloadAsset()
    ↓
Get Asset Metadata (Database)
    ↓
Get File from Storage (S3/MinIO)
    ↓
Compare ETags
    ├─ Match → Return 304 Not Modified (empty body)
    └─ No Match → Return 200 OK with file content
    ↓
Set Cache-Control Headers
("public, s-maxage=3600, max-age=60")
    ↓
Return Response to Client
    ↓
CDN Cache Response
    ↓
Client Receives Content
```

### Asset Upload and Versioning Flow

```
Client Upload Request
    ↓
POST /assets/upload Handler
    ↓
Multer File Processing
    ↓
AssetController.upload()
    ↓
AssetService.uploadAsset()
    ├─ Generate Storage Key
    ├─ Upload to S3/MinIO
    ├─ Generate Strong ETag (SHA-256)
    ├─ Create Asset Record (DB)
    ├─ Create Initial Version
    └─ Link Version to Asset
    ↓
Return 201 Created with Asset Metadata
```

### Publish New Version Flow

```
Client Publish Request
    ↓
POST /assets/:id/publish Handler
    ↓
AssetController.publish()
    ↓
AssetService.publishVersion()
    ├─ Get Current Asset
    ├─ Generate New Storage Key
    ├─ Upload New File to S3/MinIO
    ├─ Generate New ETag
    ├─ Create AssetVersion Record
    ├─ Update Asset.current_version_id
    ├─ Trigger CDN Cache Invalidation
    │  └─ Call CDNService.purgeUrl()
    └─ Return Version Info
    ↓
Return 200 OK with Version Metadata
```

### Private Asset Access Flow

```
Client Request for Token
    ↓
POST /assets/:id/token Handler
    ↓
AssetController.generateToken()
    ↓
AssetService.createAccessToken()
    ├─ Generate Secure Random Token
    ├─ Calculate Expiration (60 min default)
    ├─ Store Token in Database
    └─ Return Token to Client
    ↓
Return 201 Created with Token & Expiration
    ↓
    ↓
Client Request with Token
    ↓
GET /assets/private/:token Handler
    ↓
AssetController.getPrivate()
    ↓
AssetService.getPrivateAsset()
    ├─ Validate Token Exists
    ├─ Check Token Not Expired
    ├─ Get Associated Asset
    ├─ Fetch File from Storage
    └─ Return File with Private Cache Headers
    ↓
Return 200 OK with Private Cache Headers
("private, no-store, no-cache, must-revalidate")
```

## Caching Strategy

### Cache Control Headers

**Public Mutable Assets**:
```
Cache-Control: public, s-maxage=3600, max-age=60
```
- `public`: Cacheable by all caches (CDN and browser)
- `s-maxage=3600`: Shared cache (CDN) valid for 1 hour
- `max-age=60`: Browser cache valid for 60 seconds
- Strategy: Short-lived at edge, very short at browser

**Immutable Versioned Assets**:
```
Cache-Control: public, max-age=31536000, immutable
```
- `immutable`: Instructs browser content unchanged
- `max-age=31536000`: Valid for 1 year (10,950 days)
- Strategy: Cache forever, rely on version URL changes

**Private Assets**:
```
Cache-Control: private, no-store, no-cache, must-revalidate
```
- `private`: Only browser cache allowed
- `no-store`: Don't store at all
- `no-cache`: Must revalidate before using
- `must-revalidate`: Strict validation
- Strategy: No caching unless absolutely necessary

### ETag Implementation

**Strong ETags**:
- Generated using SHA-256 hash of file content
- Format: `"sha256hash"`
- Recalculated on file upload/update
- Stored in database to avoid recalculation

**Conditional Requests**:
1. Client sends `If-None-Match: "etag1", "etag2"`
2. Server compares against current ETag
3. If match found: Return `304 Not Modified`
4. If no match: Return `200 OK` with full content

## Storage Architecture

### Multi-Tier Storage Design

```
┌──────────────────────────┐
│   Browser Cache          │
│   (max-age: 60s)         │
└──────────────────────────┘
           ↓
┌──────────────────────────┐
│   CDN Edge Cache         │
│   (s-maxage: 3600s)      │
│   (95%+ hit ratio target)│
└──────────────────────────┘
           ↓
┌──────────────────────────┐
│   Origin Shield / API    │
│   (Conditional requests) │
└──────────────────────────┘
           ↓
┌──────────────────────────┐
│   Object Storage         │
│   (S3/MinIO)             │
│   (Permanent storage)    │
└──────────────────────────┘
```

### Storage Key Structure

```
assets/{timestamp}/{random_string}/{filename}

Example: assets/1709618400000/a1b2c3d4/document.pdf
```

This structure:
- Groups by timestamp for organization
- Uses random string to avoid collisions
- Preserves original filename
- Enables easy garbage collection

## Security Architecture

### Access Control

1. **Public Assets**: Accessible to anyone via `/assets/:id/download`
2. **Versioned Assets**: Immutable, cacheable forever via `/assets/public/:version_id`
3. **Private Assets**: Require valid token via `/assets/private/:token`

### Token Security

- Generated using `crypto.randomBytes(32)` → 256-bit random
- Stored in database with expiration time
- Tokens expire after configured duration (default: 60 minutes)
- Tokens are single-use time-limited credentials

### Origin Shielding

```
Client → CDN → Origin Shield Check → API Server → Storage

Origin Shield Password:
X-Origin-Shield: {configured_password}
```

Prevents direct API access and forces CDN routing.

### Vulnerability Mitigations

- **CORS**: Helmet.js configured strictly
- **XSS**: Content-Type headers enforced
- **CSRF**: Rate limiting on POST operations
- **Token Leakage**: Tokens only in secure storage, not logs
- **File Traversal**: Storage keys sanitized and unique

## Scaling Considerations

### Horizontal Scaling

1. **Stateless API**: Each instance can handle any request
2. **Shared Database**: PostgreSQL connection pooling
3. **Shared Storage**: S3/MinIO accessible from all instances
4. **Session Independence**: No server-side sessions

### Vertical Scaling

1. **Database Connection Pool**: Configurable pool size
2. **Memory Management**: Streaming file uploads
3. **CPU Optimization**: Async operations throughout

### Performance Optimizations

1. **ETag Pre-calculation**: Stored at upload time
2. **CDN Cache Headers**: Optimized for multiple layers
3. **Connection Pooling**: Reuse database connections
4. **File Streaming**: Don't load full files into memory

## Monitoring and Observability

### Health Checks

- Endpoint: `GET /health/health`
- Response includes: status, timestamp, uptime
- Used by CDN origin health monitoring

### Metrics Collection Points

1. Upload duration
2. Download duration
3. Cache hit/miss ratio
4. Token generation and usage
5. CDN invalidation calls
6. Database query performance

### Error Logging

- All errors logged with context
- Request ID for tracing
- Error type classification
- Stack traces in development

## Disaster Recovery

### Data Backup Strategy

1. **Database**: PostgreSQL automated backups
2. **Storage**: S3 versioning enabled
3. **Access Tokens**: Short-lived, re-issuable
4. **ETags**: Recalculable from file content

### Recovery Procedures

1. **Database Failure**: Restore from backup, replay tokens
2. **Storage Failure**: Restore from S3 versioning
3. **API Failure**: Stateless, redeploy instances
4. **CDN Failure**: Direct access via API (slower)

## Future Enhancements

1. **Multi-CDN Support**: Failover between providers
2. **Compression**: Automatic gzip/brotli support
3. **Streaming Upload**: Handle large files better
4. **Search Index**: Elasticsearch integration
5. **Analytics Dashboard**: Metrics and insights
6. **Rate Limiting Strategy**: Per-user quotas
7. **Content Deduplication**: Same content, different assets
