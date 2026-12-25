DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM "ContactSubmission" WHERE id = 'contact' AND message = 'Saved before upgrade')
    OR NOT EXISTS (SELECT FROM "EventRSVP" WHERE id = 'guest' AND "guestCount" = 4 AND attending = 'YES' AND NOT pending)
    OR NOT EXISTS (SELECT FROM "NewsletterSubscription" WHERE id = 'inactive' AND NOT "isActive")
    OR NOT EXISTS (SELECT FROM "NewsletterSubscription" WHERE id = 'active' AND "isActive")
  THEN RAISE EXCEPTION 'Existing form data changed during migration';
  END IF;
END $$;
