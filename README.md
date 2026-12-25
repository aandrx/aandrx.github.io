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

---

*ib ziyile*

### Database rollout

The Next.js build generates its Prisma client and serves the existing API routes. Migrations run separately, using the direct Neon `DATABASE_URL`. Production application queries continue to prefer `DATABASE_URL_POOLING`.

1. Rehearse on a disposable branch of the live database. For an existing database managed with `db push`, compare its schema with the pre-change schema from commit `59d0587`. Use `git show 59d0587:prisma/schema.prisma > /tmp/portfolio-baseline.prisma`, then `npx prisma migrate diff --from-schema-datasource prisma/schema.prisma --to-schema-datamodel /tmp/portfolio-baseline.prisma --exit-code`. Investigate any difference or existing migration history before proceeding.
2. For a matching existing database without migration history, run `npx prisma migrate resolve --applied 0_baseline` once. For an empty database, skip this step.
3. Run `npx prisma migrate deploy` and verify the form flows on the branch. Before releasing the new application, repeat the verified procedure against the intended production database with a recovery point available. The form-controls migration adds nullable fields and a counter table. Rolling the app back can leave these additions in place. CI runs migrations only against its own PostgreSQL service.
4. Set `RSVP_EVENT_IDS` to the comma-separated IDs accepting new registrations. Counts and token-authorized edits remain available for closed events. The public routes allow ten validated submissions per minute per form and client IP.

### Form ownership

New RSVPs return an `editToken` on creation. Save it and send it as `Authorization: Bearer TOKEN` when posting an edit. Duplicate newsletter signups preserve the original record. Reactivation and preference updates use the same bearer header with a single-use confirmation token valid for 30 minutes.

For a legacy RSVP, lost edit token, or newsletter change, the site operator runs `node --env-file=.env.local scripts/issue-form-token.mjs rsvp RECORD_ID` or uses `newsletter` in place of `rsvp`. Deliver the token privately to the email address the command reports. Reissuing a token invalidates the previous one. Existing records that differ only by email casing require manual reconciliation before edits. No migration merges or deletes them.

Spotify credential expiry is reported in server logs. Renew with `npm run spotify:auth`, copy the value from the local callback page into the server-only refresh-token setting, and redeploy.

### Image delivery

For R2, connect a custom domain to the existing bucket. Verify the same object paths and revision queries on the new HTTPS origin before setting `NEXT_PUBLIC_IMAGE_ORIGIN` and rebuilding. Leave the setting empty to use the original URLs. The metadata generator keeps stable source URLs. The app substitutes the delivery origin and accepts registered paths on either host.

### Publishing photographs

`src/data/photo-collections.json` drives Works, the photo navigation, sitemap and collection previews. Unpublished templates are kept as `draft.tsx` beside their styles. Their old URLs temporarily redirect to Works. When publishing, replace sample images and text, register the collection, restore its page filename and remove its redirect. The homepage wall is curated separately. Run `npm run images:wall` after updating its WebP originals to rebuild smaller display sizes.
