export const permissionCatalog = [
  { slug: 'relatorios.visualizar', name: 'Visualizar relatórios', module: 'Relatórios', group: 'Consulta' },
  { slug: 'logistica.rd', name: 'Gerenciar RD', module: 'Logística', group: 'RD' },
  { slug: 'atendimentos.visualizar', name: 'Visualizar atendimentos', module: 'Atendimentos', group: 'Consulta' },
  { slug: 'atendimentos.criar', name: 'Criar atendimento', module: 'Atendimentos', group: 'Cadastro' },
  { slug: 'atendimentos.iniciar', name: 'Iniciar atendimento', module: 'Atendimentos', group: 'Execução' },
  { slug: 'atendimentos.retomar', name: 'Retomar atendimento', module: 'Atendimentos', group: 'Execução' },
  { slug: 'atendimentos.concluir', name: 'Concluir atendimento', module: 'Atendimentos', group: 'Execução' },
  { slug: 'atendimentos.direcionar', name: 'Direcionar atendimento', module: 'Atendimentos', group: 'Redistribuição' },
  { slug: 'atendimentos.recusar', name: 'Recusar ou redistribuir', module: 'Atendimentos', group: 'Redistribuição' },
  { slug: 'atendimentos.colocar_espera', name: 'Colocar em espera', module: 'Atendimentos', group: 'Qualidade' },
  { slug: 'atendimentos.finalizar', name: 'Finalizar atendimento', module: 'Atendimentos', group: 'Qualidade' },
  { slug: 'atendimentos.editar', name: 'Editar atendimento', module: 'Atendimentos', group: 'Qualidade' },
  { slug: 'atendimentos.interagir', name: 'Adicionar interação', module: 'Atendimentos', group: 'Conteúdo' },
  { slug: 'atendimentos.anexar', name: 'Anexar no próprio atendimento', module: 'Atendimentos', group: 'Conteúdo' },
  { slug: 'atendimentos.anexar_terceiros', name: 'Anexar em atendimento de terceiros', module: 'Atendimentos', group: 'Conteúdo' },
  { slug: 'atendimentos.excluir_anexo', name: 'Excluir anexo do próprio atendimento', module: 'Atendimentos', group: 'Conteúdo' },
  { slug: 'atendimentos.excluir_anexo_terceiros', name: 'Excluir anexo de terceiros', module: 'Atendimentos', group: 'Conteúdo' },
  { slug: 'acesso.visualizar', name: 'Visualizar administração de acesso', module: 'Acesso', group: 'Administração' },
  { slug: 'acesso.usuarios.gerenciar', name: 'Gerenciar papéis de usuários', module: 'Acesso', group: 'Administração' },
  { slug: 'acesso.papeis.gerenciar', name: 'Gerenciar papéis', module: 'Acesso', group: 'Administração' },
  { slug: 'acesso.permissoes.atribuir', name: 'Atribuir permissões individuais', module: 'Acesso', group: 'Administração' },
  { slug: 'acesso.auditoria.visualizar', name: 'Visualizar auditoria de acesso', module: 'Acesso', group: 'Administração' },
] as const;

export type AppPermission = (typeof permissionCatalog)[number]['slug'];
export const appPermissions: readonly AppPermission[] = permissionCatalog.map(({ slug }) => slug);

const knownPermissions = new Set<string>(appPermissions);

export function isAppPermission(value: string): value is AppPermission {
  return knownPermissions.has(value);
}
