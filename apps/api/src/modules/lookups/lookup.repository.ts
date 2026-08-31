import type { Pool, RowDataPacket } from 'mysql2/promise';
import type { AuthContext } from '../../shared/security/authorization.js';
import { sqlClientScope } from '../../shared/security/authorization.js';

export interface LookupRow extends RowDataPacket {
  id: number;
  name: string;
}

export class LookupRepository {
  constructor(
    private readonly pool: Pool,
    private readonly authDb: Pool | null = null,
  ) {}

  private async query(sql: string, values: (string | number)[]): Promise<LookupRow[]> {
    const [rows] = await this.pool.execute<LookupRow[]>(sql, values);
    return rows;
  }

  clients(auth: AuthContext, q: string, limit: number, offset: number) {
    const scope = sqlClientScope(auth, 'c.clt_id');
    return this.query(
      `SELECT c.clt_id AS id, COALESCE(c.clt_nomef, c.clt_nomer) AS name
       FROM clientes c WHERE c.clt_sts = 1 AND ${scope.sql}
         AND (? = '' OR c.clt_nomef LIKE ? OR c.clt_nomer LIKE ?)
       ORDER BY c.clt_nomef LIMIT ? OFFSET ?`,
      [...scope.values, q, `%${q}%`, `%${q}%`, limit, offset],
    );
  }

  requesters(clientId: number, q: string, limit: number, offset: number) {
    return this.query(
      `SELECT p.pessoa_id AS id, p.pessoa_nom AS name FROM pessoas p
       WHERE p.pessoa_clt = ? AND p.pessoa_sts = 1 AND (? = '' OR p.pessoa_nom LIKE ?)
       ORDER BY p.pessoa_nom LIMIT ? OFFSET ?`,
      [clientId, q, `%${q}%`, limit, offset],
    );
  }

  locations(clientId: number, q: string, limit: number, offset: number) {
    return this.query(
      `SELECT l.local_id AS id, l.local_nom AS name FROM locais l
       WHERE l.local_clt = ? AND l.local_sts = 1 AND (? = '' OR l.local_nom LIKE ?)
       ORDER BY l.local_nom LIMIT ? OFFSET ?`,
      [clientId, q, `%${q}%`, limit, offset],
    );
  }

  technicians(q: string, limit: number, offset: number) {
    return this.query(
      `SELECT u.user_id AS id, u.user_nome AS name FROM usuarios u
        WHERE u.user_sts = 1
          AND u.user_funcao IN (1,2,3,4,5,6,7,9,10,11,12,13,14)
          AND (? = '' OR u.user_nome LIKE ?) ORDER BY u.user_nome LIMIT ? OFFSET ?`,
      [q, `%${q}%`, limit, offset],
    );
  }

  async techniciansV2(q: string, limit: number, offset: number): Promise<LookupRow[]> {
    if (!this.authDb) return [];
    const [rows] = await this.authDb.execute<LookupRow[]>(
      `SELECT u.legacy_user_id AS id, u.name
       FROM auth_users u WHERE u.active = 1 AND (
         EXISTS (
           SELECT 1 FROM user_roles ur INNER JOIN roles r ON r.id = ur.role_id AND r.active = 1
           INNER JOIN role_permissions rp ON rp.role_id = r.id
           INNER JOIN permissions p ON p.id = rp.permission_id
           WHERE ur.user_id = u.id AND p.slug = 'atendimentos.iniciar'
         ) OR EXISTS (
           SELECT 1 FROM user_permissions up INNER JOIN permissions p ON p.id = up.permission_id
           WHERE up.user_id = u.id AND p.slug = 'atendimentos.iniciar' AND up.effect = 'ALLOW'
         )
       ) AND NOT EXISTS (
         SELECT 1 FROM user_permissions up INNER JOIN permissions p ON p.id = up.permission_id
         WHERE up.user_id = u.id AND p.slug = 'atendimentos.iniciar' AND up.effect = 'DENY'
       ) AND (? = '' OR u.name LIKE ?)
       ORDER BY u.name LIMIT ? OFFSET ?`,
      [q, `%${q}%`, limit, offset],
    );
    return rows;
  }

  categories(q: string, limit: number, offset: number) {
    return this.query(
      `SELECT c.cat_id AS id, c.cat_nome AS name FROM categorias c
       WHERE c.cat_sts = 1 AND c.cat_setor = 1 AND (? = '' OR c.cat_nome LIKE ?)
       ORDER BY c.cat_nome LIMIT ? OFFSET ?`,
      [q, `%${q}%`, limit, offset],
    );
  }

  subcategories(categoryId: number, q: string, limit: number, offset: number) {
    return this.query(
      `SELECT s.scat_id AS id, s.scat_nome AS name FROM subcategorias s
       WHERE s.scat_cat = ? AND s.scat_sts = 1 AND (? = '' OR s.scat_nome LIKE ?)
       ORDER BY s.scat_nome LIMIT ? OFFSET ?`,
      [categoryId, q, `%${q}%`, limit, offset],
    );
  }

  items(subcategoryId: number, q: string, limit: number, offset: number) {
    return this.query(
      `SELECT i.itens_id AS id, i.itens_nome AS name FROM itens i
       WHERE i.itens_scat = ? AND i.itens_sts = 1 AND (? = '' OR i.itens_nome LIKE ?)
       ORDER BY i.itens_nome LIMIT ? OFFSET ?`,
      [subcategoryId, q, `%${q}%`, limit, offset],
    );
  }
}
