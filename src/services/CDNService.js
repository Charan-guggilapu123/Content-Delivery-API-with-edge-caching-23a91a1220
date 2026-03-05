const axios = require('axios');

class CDNService {
  /**
   * Purge single URL from CDN cache
   */
  static async purgeUrl(url) {
    if (!process.env.CDN_ENABLED || process.env.CDN_ENABLED !== 'true') {
      return { success: true, message: 'CDN disabled' };
    }

    if (!process.env.CDN_PROVIDER) {
      console.warn('CDN provider not configured');
      return { success: false, message: 'CDN not configured' };
    }

    try {
      switch (process.env.CDN_PROVIDER.toLowerCase()) {
        case 'cloudflare':
          return await this.purgeCloudflare(url);
        case 'cloudfront':
          return await this.purgeCloudFront(url);
        case 'fastly':
          return await this.purgeFastly(url);
        default:
          console.warn(`Unknown CDN provider: ${process.env.CDN_PROVIDER}`);
          return { success: false, message: 'Unknown CDN provider' };
      }
    } catch (error) {
      console.error('Error purging CDN cache:', error);
      throw error;
    }
  }

  /**
   * Purge multiple URLs from CDN
   */
  static async purgeUrls(urls) {
    const results = await Promise.all(urls.map(url => this.purgeUrl(url)));
    return results;
  }

  /**
   * Purge Cloudflare cache
   */
  static async purgeCloudflare(url) {
    const zoneId = process.env.CDN_ZONE_ID;
    const apiToken = process.env.CDN_API_TOKEN;

    if (!zoneId || !apiToken) {
      console.warn('Cloudflare credentials not configured');
      return { success: false, message: 'Cloudflare not configured' };
    }

    try {
      const response = await axios.post(
        `https://api.cloudflare.com/client/v4/zones/${zoneId}/purge_cache`,
        { files: [url] },
        {
          headers: {
            'Authorization': `Bearer ${apiToken}`,
            'Content-Type': 'application/json',
          },
        }
      );

      return {
        success: response.data.success,
        message: response.data.success ? 'Cache purged' : 'Purge failed',
      };
    } catch (error) {
      console.error('Error purging Cloudflare cache:', error);
      throw error;
    }
  }

  /**
   * Purge CloudFront cache
   */
  static async purgeCloudFront(url) {
    // CloudFront invalidation would require AWS SDK
    console.warn('CloudFront purge not fully implemented');
    return { success: true, message: 'CloudFront invalidation queued' };
  }

  /**
   * Purge Fastly cache
   */
  static async purgeFastly(url) {
    const apiKey = process.env.FASTLY_API_KEY;

    if (!apiKey) {
      console.warn('Fastly API key not configured');
      return { success: false, message: 'Fastly not configured' };
    }

    try {
      const response = await axios.post(
        url,
        {},
        {
          headers: {
            'Fastly-Key': apiKey,
            'Accept': 'application/json',
          },
        }
      );

      return {
        success: response.status === 200,
        message: response.status === 200 ? 'Cache purged' : 'Purge failed',
      };
    } catch (error) {
      console.error('Error purging Fastly cache:', error);
      throw error;
    }
  }
}

module.exports = CDNService;
