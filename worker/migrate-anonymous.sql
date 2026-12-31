-- Once, for a counter that still has the old table of name hashes. In this order:
--   1. npx wrangler d1 execute kibitz-users --remote --file=schema.sql
--   2. npx wrangler d1 execute kibitz-users --remote --file=migrate-anonymous.sql
--   3. npx wrangler deploy
--   4. npx wrangler d1 execute kibitz-users --remote --command="DROP TABLE users"
UPDATE counter SET n = (SELECT COUNT(*) FROM users) WHERE id = 1;
