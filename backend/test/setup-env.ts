// Values that make tests fast and deterministic. Real env vars win over .env in ConfigModule.
process.env.NODE_ENV = 'test';
process.env.PRESENCE_GRACE_MS = '150';
process.env.AUTH_RATE_LIMIT = '1000';
process.env.REDIS_URL = '';
