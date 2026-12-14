import type { CollectionConfig } from 'payload'

export const Users: CollectionConfig = {
  slug: 'users',
  admin: {
    useAsTitle: 'email',
  },
  // Admin protection lives here, together with the private admin path (src/lib/adminRoute.ts).
  // Cloudflare Access on /admin was removed: it broke admin background requests and did not
  // cover /api. No WAF rule on login (Free plan). See docs/infrastructure/vps-firewall-cloudflare-access.md §2.
  auth: {
    maxLoginAttempts: 5,
    lockTime: 15 * 60 * 1000,
    // Idle limit; the open admin tab refreshes the token by itself.
    tokenExpiration: 2 * 60 * 60,
    useSessions: true,
    cookies: {
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'Lax',
    },
  },
  fields: [
    // Email added by default
    // Add more fields as needed
  ],
}
