-- Versioned only. Never auto-applied by application startup.
CREATE TABLE IF NOT EXISTS api_sessions (
  id CHAR(36) NOT NULL,
  family_id CHAR(36) NOT NULL,
  user_id INT(4) NOT NULL,
  refresh_token_hash CHAR(64) NOT NULL,
  replaced_by_id CHAR(36) NULL,
  device_name VARCHAR(160) NULL,
  user_agent VARCHAR(500) NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  last_used_at DATETIME(6) NULL,
  expires_at DATETIME(6) NOT NULL,
  revoked_at DATETIME(6) NULL,
  revoke_reason VARCHAR(120) NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_api_sessions_token_hash (refresh_token_hash),
  KEY ix_api_sessions_user_active (user_id, revoked_at, expires_at),
  KEY ix_api_sessions_family (family_id),
  CONSTRAINT fk_api_sessions_user FOREIGN KEY (user_id) REFERENCES usuarios (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS api_idempotency_keys (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id INT(4) NOT NULL,
  idempotency_key VARCHAR(128) NOT NULL,
  request_method VARCHAR(10) NOT NULL,
  request_path VARCHAR(500) NOT NULL,
  request_hash CHAR(64) NOT NULL,
  response_status SMALLINT UNSIGNED NULL,
  response_body LONGTEXT NULL,
  locked_until DATETIME(6) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  expires_at DATETIME(6) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_api_idempotency_user_key (user_id, idempotency_key),
  KEY ix_api_idempotency_expiry (expires_at),
  CONSTRAINT fk_api_idempotency_user FOREIGN KEY (user_id) REFERENCES usuarios (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS api_outbox_events (
  id CHAR(36) NOT NULL,
  idempotency_key VARCHAR(190) NOT NULL,
  aggregate_type VARCHAR(80) NOT NULL,
  aggregate_id VARCHAR(80) NOT NULL,
  event_type VARCHAR(120) NOT NULL,
  payload LONGTEXT NOT NULL,
  attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  available_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  claimed_at DATETIME(6) NULL,
  processed_at DATETIME(6) NULL,
  last_error VARCHAR(1000) NULL,
  created_at DATETIME(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6),
  PRIMARY KEY (id),
  UNIQUE KEY uq_api_outbox_idempotency (idempotency_key),
  KEY ix_api_outbox_pending (processed_at, available_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
