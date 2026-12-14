CREATE TABLE IF NOT EXISTS billing_customers (
  user_id TEXT PRIMARY KEY REFERENCES users(user_id) ON DELETE CASCADE,
  stripe_customer_id TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS billing_subscriptions (
  stripe_subscription_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  stripe_customer_id TEXT NOT NULL,
  product_id TEXT NOT NULL DEFAULT 'nova-suite',
  plan TEXT NOT NULL CHECK (plan IN ('basic','pro')),
  status TEXT NOT NULL,
  current_period_end INTEGER,
  cancel_at_period_end INTEGER NOT NULL DEFAULT 0,
  last_event_created INTEGER NOT NULL DEFAULT 0,
  risk_review_required INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS billing_subscriptions_user ON billing_subscriptions(user_id,status,current_period_end);
CREATE INDEX IF NOT EXISTS billing_subscriptions_customer ON billing_subscriptions(stripe_customer_id);

CREATE TABLE IF NOT EXISTS billing_webhook_events (
  event_id TEXT PRIMARY KEY,
  event_type TEXT NOT NULL,
  event_created INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('processing','processed','failed')),
  received_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
