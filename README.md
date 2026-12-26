to show you the things i have [done](https://www.andrxwliu.me/)

### stack

- **framework**: Next.js 15
- **language**: TypeScript
- **styling**: Tailwind CSS
- **object storage**: Cloudflare R2
- **database**: Neon +PostgreSQL
- **quality**: ESLint

### build

1. **install dependencies**:
```npm install```

2. **start development server**:
```npm run dev```

3. visit [http://localhost:3000](http://localhost:3000)

The pages run without any settings. To use the forms or live integrations locally, copy `.env.example` to `.env.local` and fill in what you need. Use a separate Neon branch, not the live database, because submitted forms are saved. The Prisma commands below read `.env` or exported variables, not `.env.local`.

### Forms and data

`/api/contact/`, `/api/rsvp/` and `/api/newsletter/` validate each request and save it through Prisma. The tables are defined in `prisma/schema.prisma`. No route lists submissions. Read them in the Neon SQL editor or with `npx prisma studio`. `ProjectView` is an unused table reserved for analytics.

---

*ib ziyile*

### Database rollout

The Next.js build generates its Prisma client and serves the existing API routes. Migrations run separately, using the direct Neon `DATABASE_URL`. Production application queries continue to prefer `DATABASE_URL_POOLING`.

1. Rehearse on a disposable branch of the live database. For an existing database managed with `db push`, compare its schema with the pre-change schema from commit `59d0587`. Use `git show 59d0587:prisma/schema.prisma > /tmp/portfolio-baseline.prisma`, then `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel /tmp/portfolio-baseline.prisma --exit-code`. Investigate any difference or existing migration history before proceeding.
2. For a matching existing database without migration history, run `npx prisma migrate resolve --applied 0_baseline` once. For an empty database, skip this step.
3. Run `npx prisma migrate deploy` on the rehearsal branch and verify the form flows. Run `npm run db:check` with the direct `DATABASE_URL` exported. This reads migration status and compares the deployed schema with Prisma. Investigate pending migrations or drift before releasing.
4. Confirm the production target and recovery point. Repeat the rehearsed rollout before deploying code that uses the new columns. CI checks both empty and seeded databases on its own PostgreSQL service. The build never runs production migrations.

The registration migration leaves existing subscriptions and RSVPs intact. It changes the default for new subscriptions, adds an RSVP pending flag and creates storage for Spotify credentials. If rolling back to code that predates the pending flag, close registrations and check pending RSVPs first. Older code counts every affirmative RSVP.

### Form ownership

Leave `RSVP_EVENT_IDS` empty between events. Set it to the comma-separated IDs accepting new registrations. Counts and token-authorized edits remain available for closed events. Public routes allow ten validated submissions per minute per form and client IP. The contact form uses the address for the expiring counter and omits it from new messages.

New newsletter subscriptions are inactive. New RSVPs wait for confirmation and do not count toward attendance. Both APIs acknowledge duplicate submissions without overwriting records or returning ownership credentials. The RSVP reply tells repeat visitors that an existing RSVP has not changed and to contact the organizer. There is no automatic email sender.

1. Review pending records in the private database. New newsletter requests have `isActive = false` and no unsubscribe date. Respect prior opt-outs.
2. In a private terminal connected to the intended database, run `node --env-file=.env.local scripts/issue-form-token.mjs rsvp RECORD_ID` or use `newsletter` in place of `rsvp`. Deliver the token privately to the address reported by the command. Reissuing a token invalidates its predecessor.
3. The owner repeats the POST with the intended fields and the header `Authorization: Bearer TOKEN`. A newsletter token works once within 30 minutes. The first authorized RSVP confirms the registration. Its token also permits later edits. Use the same issuance procedure for legacy RSVPs or lost tokens. Reconcile records that differ only by email casing manually.

### Optional integrations

- Contact messages are saved with status `NEW`. To receive alerts, configure `CONTACT_NOTIFICATION_URL` with a private HTTPS webhook accepting JSON fields `text` and `id`. Only a generic alert and submission ID leave the app. Delivery runs after the response and retries transient failures twice. Deduplicate by ID and monitor the database if delivery fails.
- Spotify uses the existing environment-only setup until `SPOTIFY_STORAGE_KEY` is configured. After migrating, set a private 32-byte key encoded as 64 hex characters in the server environment. Keep it separate from the database and stable across instances. The server then coordinates refreshes and stores encrypted tokens in PostgreSQL. Use separate authorizations for preview and production. A new authorization is required if the key is lost. Monitor the server logs for expiry or storage errors. Renew through `npm run spotify:auth`, replace the server-only refresh token and redeploy. Set a renewal reminder before six months.
- For R2, connect a custom domain to the existing bucket. Verify the same object paths and revision queries on the new HTTPS origin before setting `NEXT_PUBLIC_IMAGE_ORIGIN` and rebuilding. Leave the setting empty to use the original URLs. The metadata generator keeps stable source URLs. The app substitutes the delivery origin and accepts registered paths on either host.

### Publishing photographs

See `explanations/IMAGE_LOADING.md` for how photos get from the private originals to R2 and into a page.

`src/data/photo-collections.json` drives Works, the photo navigation, sitemap and collection previews. Unpublished templates are kept as `draft.tsx` in their route folders. Their old URLs temporarily redirect to Works. When publishing, replace sample images and text, register the collection, restore its page filename and remove its redirect. The homepage wall is curated separately. Run `npm run images:wall` after updating its WebP originals to rebuild smaller display sizes.
