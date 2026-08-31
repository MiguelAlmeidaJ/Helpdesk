import { loadEnv } from '../../config/env.js';
import { createAuthPool, createPool } from '../../database/pool.js';
import { AuthRepository } from '../auth/auth.repository.js';
import { AuthV2Repository } from '../auth/auth-v2.repository.js';

const env = loadEnv();
const legacyDb = createPool(env);
const authDb = createAuthPool(env);
try {
  const legacy = new AuthRepository(legacyDb);
  const v2 = new AuthV2Repository(authDb);
  let afterId = 0;
  let synchronized = 0;
  let hasMore = true;
  while (hasMore) {
    const users = await legacy.allUsers(afterId);
    if (!users.length) {
      hasMore = false;
      continue;
    }
    for (const user of users) await v2.materialize(user, true);
    synchronized += users.length;
    afterId = users.at(-1)?.id ?? afterId;
  }
  process.stdout.write(`Usuários materializados/sincronizados: ${String(synchronized)}.\n`);
} finally {
  await Promise.all([legacyDb.end(), authDb.end()]);
}
