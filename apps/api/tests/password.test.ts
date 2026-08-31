import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { verifyPhpPassword } from '../src/modules/auth/auth.service.js';

describe('PHP password_verify compatibility', () => {
  it('accepts bcrypt $2y$ hashes without rewriting them', async () => {
    const hash2b = await bcrypt.hash('correct horse battery staple', 4);
    const hash2y = `$2y$${hash2b.slice(4)}`;
    await expect(verifyPhpPassword('correct horse battery staple', hash2y)).resolves.toBe(true);
    await expect(verifyPhpPassword('wrong', hash2y)).resolves.toBe(false);
  });

  it('fails closed for an unconfirmed algorithm', async () => {
    await expect(verifyPhpPassword('secret', '$argon2id$unknown')).resolves.toBe(false);
  });
});
