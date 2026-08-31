import type { Pool, RowDataPacket } from 'mysql2/promise';
import { loadEnv } from '../../config/env.js';
import { createAuthPool, createPool } from '../../database/pool.js';
import { permissionCatalog } from '../permissions/permission.service.js';
import { AuthRepository } from '../auth/auth.repository.js';
import { AuthV2Repository } from '../auth/auth-v2.repository.js';

export const initialRoles = [
  {
    name: 'Usuário do App', slug: 'usuario-app',
    description: 'Acesso básico ao aplicativo e abertura de atendimentos.',
    permissions: ['atendimentos.visualizar', 'atendimentos.criar'],
  },
  {
    name: 'Técnico', slug: 'tecnico', description: 'Execução operacional de atendimentos.',
    permissions: [
      'atendimentos.visualizar', 'atendimentos.iniciar', 'atendimentos.direcionar',
      'atendimentos.recusar', 'atendimentos.interagir', 'atendimentos.retomar',
      'atendimentos.concluir', 'atendimentos.anexar', 'atendimentos.excluir_anexo',
    ],
  },
  {
    name: 'Qualidade', slug: 'qualidade', description: 'Validação e controle de qualidade.',
    permissions: [
      'atendimentos.visualizar', 'atendimentos.interagir', 'atendimentos.colocar_espera',
      'atendimentos.finalizar', 'atendimentos.editar', 'atendimentos.anexar',
      'atendimentos.anexar_terceiros', 'atendimentos.excluir_anexo',
      'atendimentos.excluir_anexo_terceiros',
    ],
  },
  {
    name: 'Gerência', slug: 'gerencia', description: 'Acompanhamento e edição gerencial.',
    permissions: ['atendimentos.visualizar', 'atendimentos.interagir', 'atendimentos.editar'],
  },
  {
    name: 'Administrador de Acesso', slug: 'administrador-acesso',
    description: 'Administração de usuários, papéis, permissões e auditoria.',
    permissions: [
      'acesso.visualizar', 'acesso.usuarios.gerenciar', 'acesso.papeis.gerenciar',
      'acesso.permissoes.atribuir', 'acesso.auditoria.visualizar',
    ],
  },
] as const;

interface IdRow extends RowDataPacket { id: number }

export async function seedAuthorization(
  authDb: Pool,
  actorId: number | null = null,
): Promise<void> {
  for (const permission of permissionCatalog) {
    await authDb.execute(
      `INSERT INTO permissions (slug, name, module, permission_group)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), module = VALUES(module),
         permission_group = VALUES(permission_group)`,
      [permission.slug, permission.name, permission.module, permission.group],
    );
  }
  for (const role of initialRoles) {
    await authDb.execute(
      `INSERT INTO roles (name, slug, description, is_system, active)
       VALUES (?, ?, ?, 1, 1)
       ON DUPLICATE KEY UPDATE name = VALUES(name), description = VALUES(description), active = 1`,
      [role.name, role.slug, role.description],
    );
    const [roleRows] = await authDb.execute<IdRow[]>('SELECT id FROM roles WHERE slug = ?', [role.slug]);
    const roleId = roleRows[0]?.id;
    if (!roleId) throw new Error(`Papel não encontrado após seed: ${role.slug}`);
    for (const slug of role.permissions) {
      await authDb.execute(
        `INSERT IGNORE INTO role_permissions (role_id, permission_id, assigned_by)
         SELECT ?, id, ? FROM permissions WHERE slug = ?`,
        [roleId, actorId, slug],
      );
    }
  }
}

async function main() {
  const env = loadEnv();
  if (!env.AUTH_DATABASE_NAME) throw new Error('Banco Auth V2 não configurado.');
  const authDb = createAuthPool(env);
  const legacyDb = createPool(env);
  try {
    await seedAuthorization(authDb);
    if (env.AUTH_BOOTSTRAP_LEGACY_USER_ID) {
      const legacy = await new AuthRepository(legacyDb).findById(env.AUTH_BOOTSTRAP_LEGACY_USER_ID);
      if (!legacy?.active) throw new Error('Usuário de bootstrap não existe ou está inativo.');
      const authUser = await new AuthV2Repository(authDb).materialize(legacy, true);
      await authDb.execute(
        `INSERT IGNORE INTO user_roles (user_id, role_id, assigned_by)
         SELECT ?, id, ? FROM roles
         WHERE slug IN ('usuario-app', 'tecnico', 'qualidade', 'administrador-acesso')`,
        [authUser.id, authUser.id],
      );
      process.stdout.write(`Administrador inicial configurado para legacy_user_id=${String(legacy.id)}.\n`);
    }
    process.stdout.write('Catálogo e papéis iniciais do Auth V2 sincronizados.\n');
  } finally {
    await Promise.all([authDb.end(), legacyDb.end()]);
  }
}

if (process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js')) await main();
