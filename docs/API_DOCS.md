# Content Delivery API - API Documentation

Complete API specification with request/response examples and error handling.

## Base URL

```
http://localhost:3000
```

For production, configure CDN endpoint.

## Authentication

Currently, the API uses token-based access for private content only. Token generation is demonstrated in the **Access Tokens** section.

## Common Response Format

### Success Response

```json
{
  "success": true,
  "data": {
    // Response data
  }
}
```

### Error Response

```json
{
  "error": "Error message"
}
```

## HTTP Status Codes

- `200 OK` - Successful request
- `201 Created` - Resource created
- `304 Not Modified` - Conditional request match
- `400 Bad Request` - Invalid input
- `403 Forbidden` - Access denied
- `404 Not Found` - Resource not found
- `500 Internal Server Error` - Server error

## Endpoints

### 1. Health Check

**Endpoint**: `GET /health/health`

**Description**: Check API health status

**Response**: `200 OK`

```json
{
  "status": "ok",
  "timestamp": "2026-03-05T10:00:00.000Z",
  "uptime": 1234.56
}
```

---

### 2. Upload Asset

**Endpoint**: `POST /assets/upload`

**Description**: Upload a new asset to the system

**Request**:
- **Content-Type**: `multipart/form-data`
- **Parameters**:
  - `file` (required, form-data): The file to upload
  - `private` (optional, form-data): `"true"` for private asset, default is `"false"`

**Example**:
```bash
curl -X POST http://localhost:3000/assets/upload \
  -F "file=@document.pdf" \
  -F "private=false"
```

**Response**: `201 Created`

```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "filename": "document.pdf",
    "mime_type": "application/pdf",
    "size_bytes": 1024000,
    "etag": "\"sha256hash...\"",
    "is_private": false,
    "created_at": "2026-03-05T10:00:00.000Z"
  }
}
```

**Errors**:
- `400 Bad Request`: No file provided

---

### 3. Get Asset Metadata

**Endpoint**: `GET /assets/:id`

**Description**: Retrieve asset metadata without downloading content

**Path Parameters**:
- `id` (required): Asset UUID

**Example**:
```bash
curl http://localhost:3000/assets/550e8400-e29b-41d4-a716-446655440000
```

**Response**: `200 OK`

```json
{
  "success": true,
  "data": {
    "id": "550e8400-e29b-41d4-a716-446655440000",
    "filename": "document.pdf",
    "mime_type": "application/pdf",
    "size_bytes": 1024000,
    "etag": "\"sha256hash...\"",
    "is_private": false,
    "created_at": "2026-03-05T10:00:00.000Z",
    "updated_at": "2026-03-05T10:00:00.000Z"
  }
}
```

**Errors**:
- `404 Not Found`: Asset not found

---

### 4. Download Asset

**Endpoint**: `GET /assets/:id/download`

**Description**: Download asset content with conditional request support

**Path Parameters**:
- `id` (required): Asset UUID

**Headers** (optional):
- `If-None-Match`: ETag value from previous response

**Example - Regular Download**:
```bash
curl http://localhost:3000/assets/550e8400-e29b-41d4-a716-446655440000/download \
  -H "Accept: application/pdf"
```

**Example - Conditional Download**:
```bash
curl http://localhost:3000/assets/550e8400-e29b-41d4-a716-446655440000/download \
  -H "If-None-Match: \"sha256hash...\""
```

**Response - New Content**: `200 OK`

```
[Binary file content]
```

**Headers**:
- `Content-Type`: Detected MIME type
- `Content-Length`: File size in bytes
- `ETag`: Strong ETag value
- `Last-Modified`: RFC-7231 formatted date
- `Cache-Control`: Caching directive (see below)

**Response - Not Modified**: `304 Not Modified`

```
[Empty body]
```

**Cache-Control Headers**:
- Public asset: `public, s-maxage=3600, max-age=60`
- Private asset: `private, no-store, no-cache, must-revalidate`

**Errors**:
- `404 Not Found`: Asset not found

---

### 5. Check Asset (HEAD)

**Endpoint**: `HEAD /assets/:id/download`

**Description**: Check asset metadata without downloading content body

**Path Parameters**:
- `id` (required): Asset UUID

**Example**:
```bash
curl -I http://localhost:3000/assets/550e8400-e29b-41d4-a716-446655440000/download
```

**Response**: `200 OK`

```
HTTP/1.1 200 OK
Content-Type: application/pdf
Content-Length: 1024000
ETag: "sha256hash..."
Last-Modified: Wed, 05 Mar 2026 10:00:00 GMT
Cache-Control: public, s-maxage=3600, max-age=60
```

**Errors**:
- `404 Not Found`: Asset not found

---

### 6. Publish New Version

**Endpoint**: `POST /assets/:id/publish`

**Description**: Create immutable version of asset and trigger cache invalidation

**Path Parameters**:
- `id` (required): Asset UUID

**Request**:
- **Content-Type**: `multipart/form-data`
- **Parameters**:
  - `file` (required, form-data): New version of the file

**Example**:
```bash
curl -X POST http://localhost:3000/assets/550e8400-e29b-41d4-a716-446655440000/publish \
  -F "file=@document-v2.pdf"
```

**Response**: `200 OK`

```json
{
  "success": true,
  "data": {
    "version_id": "660e8400-e29b-41d4-a716-446655440001",
    "asset_id": "550e8400-e29b-41d4-a716-446655440000",
    "etag": "\"newsha256hash...\"",
    "created_at": "2026-03-05T10:05:00.000Z"
  }
}
```

**Behavior**:
- Creates immutable AssetVersion record
- Updates Asset.current_version_id
- Triggers CDN cache invalidation if enabled
- Clients should request new version via `/assets/public/{version_id}`

**Errors**:
- `400 Bad Request`: No file provided
- `404 Not Found`: Asset not found

---

### 7. Get Asset Versions

**Endpoint**: `GET /assets/:id/versions`

**Description**: List all versions of an asset

**Path Parameters**:
- `id` (required): Asset UUID

**Query Parameters** (optional):
- `limit` (int, default: 50): Number of versions to return
- `offset` (int, default: 0): Number of versions to skip

**Example**:
```bash
curl "http://localhost:3000/assets/550e8400-e29b-41d4-a716-446655440000/versions?limit=10&offset=0"
```

**Response**: `200 OK`

```json
{
  "success": true,
  "data": {
    "asset_id": "550e8400-e29b-41d4-a716-446655440000",
    "versions": [
      {
        "id": "660e8400-e29b-41d4-a716-446655440001",
        "etag": "\"newsha256hash...\"",
        "created_at": "2026-03-05T10:05:00.000Z"
      },
      {
        "id": "550e8400-e29b-41d4-a716-446655440002",
        "etag": "\"sha256hash...\"",
        "created_at": "2026-03-05T10:00:00.000Z"
      }
    ],
    "count": 2,
    "limit": 10,
    "offset": 0
  }
}
```

**Errors**:
- `404 Not Found`: Asset not found

---

### 8. Get Versioned Asset (Public)

**Endpoint**: `GET /assets/public/:version_id`

**Description**: Download specific immutable version with aggressive caching headers

**Path Parameters**:
- `version_id` (required): Version UUID

**Example**:
```bash
curl http://localhost:3000/assets/public/660e8400-e29b-41d4-a716-446655440001
```

**Response**: `200 OK`

```
[Binary file content]
```

**Headers**:
- `Cache-Control: public, max-age=31536000, immutable`
- All immutable versions cacheable forever
- Clients should encode version ID in URL for permanent references

**CDN Caching**: Excellent for long-term caching patterns

**Errors**:
- `404 Not Found`: Version not found

---

### 9. Generate Access Token

**Endpoint**: `POST /assets/:id/token`

**Description**: Generate temporary access token for private asset

**Path Parameters**:
- `id` (required): Asset UUID

**Example**:
```bash
curl -X POST http://localhost:3000/assets/550e8400-e29b-41d4-a716-446655440000/token
```

**Response**: `201 Created`

```json
{
  "success": true,
  "data": {
    "token": "a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6",
    "asset_id": "550e8400-e29b-41d4-a716-446655440000",
    "expires_at": "2026-03-05T11:00:00.000Z",
    "expires_in": 60
  }
}
```

**Security**:
- Token is 32 random hex characters (128-bit entropy)
- Expires after configured time (default: 60 minutes)
- Should be transmitted securely (HTTPS)
- Each request generates new token

**Errors**:
- `404 Not Found`: Asset not found or not private

---

### 10. Access Private Asset

**Endpoint**: `GET /assets/private/:token`

**Description**: Download private asset using temporary access token

**Path Parameters**:
- `token` (required): Access token from `/assets/:id/token`

**Example**:
```bash
curl http://localhost:3000/assets/private/a1b2c3d4e5f6g7h8i9j0k1l2m3n4o5p6
```

**Response - Valid Token**: `200 OK`

```
[Binary file content]
```

**Headers**:
- `Cache-Control: private, no-store, no-cache, must-revalidate`
- `Content-Type`: File MIME type
- `ETag`: Asset ETag
- `Last-Modified`: Asset update time

**Response - Invalid/Expired Token**: `403 Forbidden`

```json
{
  "error": "Invalid or expired token"
}
```

**Errors**:
- `403 Forbidden`: Token invalid, expired, or doesn't exist

---

### 11. Delete Asset

**Endpoint**: `DELETE /assets/:id`

**Description**: Permanently delete asset and all associated versions

**Path Parameters**:
- `id` (required): Asset UUID

**Example**:
```bash
curl -X DELETE http://localhost:3000/assets/550e8400-e29b-41d4-a716-446655440000
```

**Response**: `200 OK`

```json
{
  "success": true,
  "message": "Asset deleted"
}
```

**Behavior**:
- Deletes asset record from database
- Deletes all associated versions
- Deletes all access tokens
- Removes files from object storage
- Cascading deletes via foreign keys

**Errors**:
- `404 Not Found`: Asset not found

---

## Error Handling

### Error Response Format

```json
{
  "error": "Descriptive error message"
}
```

### Common Errors

| Status | Error | Cause |
|--------|-------|-------|
| 400 | No file provided | POST without file |
| 404 | Asset not found | Invalid asset ID |
| 403 | Invalid or expired token | Bad/expired token |
| 500 | Internal Server Error | Server-side issue |

---

## Rate Limiting

- **Rate Limit**: 100 requests per 15 minutes per IP
- **Headers**: `X-RateLimit-Limit`, `X-RateLimit-Remaining`
- **Exceeded**: Returns `429 Too Many Requests`

---

## Conditional Request Support

### Example: Using ETags

**First Request**:
```bash
curl -i http://localhost:3000/assets/{id}/download

# Response headers:
# ETag: "abc123def456"
# Cache-Control: public, s-maxage=3600, max-age=60
```

**Subsequent Request with If-None-Match**:
```bash
curl -i http://localhost:3000/assets/{id}/download \
  -H "If-None-Match: \"abc123def456\""

# Response: 304 Not Modified (no body, no bandwidth used)
```

---

## Cache Control Directives

### For CDN (s-maxage)

- `public`: Cacheable by all caches
- `s-maxage=3600`: Shared cache validity (1 hour)
- Applies to CDN edge servers

### For Browser (max-age)

- `max-age=60`: Browser cache validity (60 seconds)
- Typically shorter than s-maxage

### For Private Assets

- `private`: Only browser cache allowed, not shared caches
- `no-store`: Don't persist to disk
- `no-cache`: Must revalidate before use
- `must-revalidate`: Strict re-validation requirement

---

## Integration Examples

### JavaScript Fetch

```javascript
// Download with conditional request
async function downloadAsset(assetId, etag) {
  const response = await fetch(
    `/assets/${assetId}/download`,
    { headers: { 'If-None-Match': etag } }
  );
  
  if (response.status === 304) {
    console.log('Using cached version');
    return cachedData;
  }
  
  const data = await response.blob();
  return data;
}
```

### Node.js Axios

```javascript
const axios = require('axios');

// Upload asset
const formData = new FormData();
formData.append('file', fs.createReadStream('document.pdf'));

const response = await axios.post('/assets/upload', formData);
const assetId = response.data.data.id;
```

### cURL Examples

```bash
# Upload
curl -X POST http://localhost:3000/assets/upload \
  -F "file=@test.pdf"

# Download with conditional header
curl http://localhost:3000/assets/asset-id/download \
  -H "If-None-Match: \"etag-value\""

# Create private asset
curl -X POST http://localhost:3000/assets/upload \
  -F "file=@secret.pdf"   -F "private=true"

# Get token for private access
curl -X POST http://localhost:3000/assets/asset-id/token

# Access with token
curl http://localhost:3000/assets/private/token-value
```

---

## Implementation Notes

### Strong ETags

- Format: `"sha256-hash-value"`
- Recalculated on every upload/publish
- Stored in database for efficient comparison
- Used for conditional request validation

### Versioning Strategy

- Each publish creates new AssetVersion
- Original asset always points to latest version
- Public versioned assets immutable (cacheable forever)
- Old versions still accessible via version ID

### Private Asset Security

- Tokens are cryptographically random
- Stored with expiration time
- Expired tokens automatically cleaned up
- Single-use pattern recommended (new token per access)

### Cache Control Optimization

- **Mutable Public**: Short browser, longer CDN cache
- **Immutable Versioned**: Maximum cache everywhere
- **Private**: Minimal/no caching for security

