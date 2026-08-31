DROP INDEX IF EXISTS uq_auth_users_login ON auth_users;
CREATE INDEX IF NOT EXISTS ix_auth_users_login ON auth_users (login);
