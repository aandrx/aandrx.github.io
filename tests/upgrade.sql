-- Rehearse the documented pre-migration rollout on a separate disposable DB.
INSERT INTO "ContactSubmission" ("id", "name", "email", "message", "updatedAt")
VALUES ('contact', 'Test', 'test@example.org', 'Saved before upgrade', NOW());
INSERT INTO "EventRSVP" ("id", "eventId", "name", "email", "guestCount", "attending", "updatedAt")
VALUES ('guest', 'legacy', 'Test', 'test@example.org', 4, 'YES', NOW());
INSERT INTO "NewsletterSubscription" ("id", "email", "isActive")
VALUES ('inactive', 'inactive@example.org', false), ('active', 'active@example.org', true);
