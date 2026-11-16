// Configuration for k6 performance tests against Washly Laundry Backend API
// Defines base URLs, credentials, common thresholds, headers, and safety checks.

export const DEFAULT_BASE_URL = 'https://dev-api.washlylaundry.my.id';
export const DEFAULT_USERNAME = 'admin';
export const DEFAULT_PASSWORD = 'washly123';

export const config = {
  baseUrl: (__ENV.BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, ''),
  username: __ENV.WASHLY_USERNAME || DEFAULT_USERNAME,
  password: __ENV.WASHLY_PASSWORD || DEFAULT_PASSWORD,
};

// Strict safety check: Never run performance tests against production
export function enforceSafetyCheck(url) {
  const target = url || config.baseUrl;
  const productionPatterns = [
    /^https?:\/\/api\.washlylaundry\.my\.id/i,
    /^https?:\/\/washlylaundry\.my\.id/i,
  ];

  for (const pattern of productionPatterns) {
    if (pattern.test(target)) {
      throw new Error(
        `\n[SAFETY ABORT] Performance test DILARANG dijalankan terhadap PRODUCTION (${target})!\n` +
        `Gunakan https://dev-api.washlylaundry.my.id atau environment lokal.\n`
      );
    }
  }
}

// Common thresholds required:
// - p(95) http_req_duration < 500ms
// - http_req_failed < 1%
// - checks > 99%
export const commonThresholds = {
  http_req_duration: ['p(95)<500'],
  http_req_failed: ['rate<0.01'],
  checks: ['rate>0.99'],
};

// Standard authorization and content headers
export function getAuthHeaders(token) {
  return {
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
      'Authorization': `Bearer ${token}`,
    },
  };
}

export function getPublicHeaders() {
  return {
    headers: {
      'Content-Type': 'application/json',
      'Accept': 'application/json',
    },
  };
}
