export interface Env {
  DB: D1Database;
  /** see wrangler.jsonc */
  ALLOWED_ORIGINS: string;
  /**
   * the Clerk instance's public key (a PEM, or the modulus of its JWKS key):
   * verifies tokens without a network call
   */
  CLERK_JWT_KEY?: string;
  /** the Clerk secret key: verifies tokens with the instance's JWKS */
  CLERK_SECRET_KEY?: string;
  /** how many grids one account can save (default 100) */
  MAX_GRIDS_PER_USER?: string;
}
