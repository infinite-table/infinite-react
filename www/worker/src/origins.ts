/*
 * The pages allowed to call the API: ALLOWED_ORIGINS, a comma-separated list
 * of origins where `*` stands for one DNS label or a port
 * (`https://*.previews.infinite-table.com`, `http://localhost:*`).
 *
 * The same list checks the `azp` claim of Clerk session tokens: the page the
 * token was issued to.
 */

export type Origins = RegExp[];

export function parseOrigins(value: string): Origins {
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => {
      const pattern = origin
        .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
        .replace(/\*/g, '[a-z0-9-]+');
      return new RegExp(`^${pattern}$`, 'i');
    });
}

export function isAllowedOrigin(origin: string, origins: Origins) {
  return origins.some((pattern) => pattern.test(origin));
}

/** the CORS headers for a page on an allowed origin */
export function withCors(response: Response, origin: string | null) {
  const headers = new Headers(response.headers);
  headers.append('vary', 'Origin');
  if (origin) {
    headers.set('access-control-allow-origin', origin);
    headers.set(
      'access-control-allow-methods',
      'GET, POST, PUT, DELETE, OPTIONS',
    );
    headers.set('access-control-allow-headers', 'authorization, content-type');
    headers.set('access-control-max-age', '86400');
  }
  return new Response(response.body, {
    status: response.status,
    headers,
  });
}
