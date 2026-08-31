SET FOREIGN_KEY_CHECKS = 0;
DELETE FROM api_outbox_events;
DELETE FROM api_idempotency_keys;
DELETE FROM api_sessions;
DELETE FROM imagens;
DELETE FROM documentos;
DELETE FROM concluido;
DELETE FROM espera;
DELETE FROM inter_tarefa;
DELETE FROM interatividade;
DELETE FROM tarefas_terc_andar;
DELETE FROM tarefas;
DELETE FROM atendimentos;
DELETE FROM atendimento_recorrencias;
DELETE FROM configuracao;
DELETE FROM itens;
DELETE FROM subcategorias;
DELETE FROM categorias;
DELETE FROM locais;
DELETE FROM pessoas;
DELETE FROM clientes_usuarios;
DELETE FROM running_balance;
DELETE FROM type_keys;
DELETE FROM categorias_subgrupo;
DELETE FROM user_permissions;
DELETE FROM role_permissions;
DELETE FROM user_roles;
DELETE FROM permissions;
DELETE FROM roles;
DELETE FROM clientes;
DELETE FROM usuarios;
SET FOREIGN_KEY_CHECKS = 1;

INSERT INTO usuarios
  (user_id, user_sts, user_nome, user_mail, user_cel, user_funcao, user_login,
   user_pass, user_modulo_03, tipo_usuario)
VALUES
  (101, 1, 'Operador Interno', 'internal@example.test', '0000000000', 2, 'internal',
   '$2b$10$C8qhHMoXaPolKv80EUuI4.fx8dzIqKa9OscJ9QJkQrpH6W6I06tJm', '1332220000', 1),
  (102, 1, 'Cliente Externo', 'external@example.test', '0000000000', 0, 'external',
   '$2b$10$C8qhHMoXaPolKv80EUuI4.fx8dzIqKa9OscJ9QJkQrpH6W6I06tJm', '1000000000', 2),
  (103, 1, 'Administrador Teste', 'admin@example.test', '0000000000', 2, 'admin',
   '$2b$10$C8qhHMoXaPolKv80EUuI4.fx8dzIqKa9OscJ9QJkQrpH6W6I06tJm', '0000000000', 1),
  (104, 1, 'Sem Permissao', 'denied@example.test', '0000000000', 0, 'denied',
   '$2b$10$C8qhHMoXaPolKv80EUuI4.fx8dzIqKa9OscJ9QJkQrpH6W6I06tJm', '0000000000', 1),
  (105, 1, 'Externo Sem Cliente', 'empty@example.test', '0000000000', 0, 'emptyexternal',
   '$2b$10$C8qhHMoXaPolKv80EUuI4.fx8dzIqKa9OscJ9QJkQrpH6W6I06tJm', '1000000000', 2),
  (106, 0, 'Usuario Inativo', 'inactive@example.test', '0000000000', 2, 'inactive',
   '$2b$10$y4zCcToPdoKCW1xbe9scm.1a1KZGLdq6OHGx52AC0T4YZSmA55DNW', '1332220000', 1),
  (107, 1, 'Tecnico Elegivel', 'eligible@example.test', '0000000000', 4, 'eligible',
   '$2b$10$C8qhHMoXaPolKv80EUuI4.fx8dzIqKa9OscJ9QJkQrpH6W6I06tJm', '1020000000', 1),
  (108, 1, 'Tecnico Inelegivel', 'ineligible@example.test', '0000000000', 8, 'ineligible',
   '$2b$10$C8qhHMoXaPolKv80EUuI4.fx8dzIqKa9OscJ9QJkQrpH6W6I06tJm', '1000000000', 1),
  (109, 1, 'DevOps Fixture', 'devops@example.test', '0000000000', 9, 'devops',
   '$2b$10$C8qhHMoXaPolKv80EUuI4.fx8dzIqKa9OscJ9QJkQrpH6W6I06tJm', '1000000000', 1),
  (110, 1, 'Marketing Fixture', 'marketing@example.test', '0000000000', 8, 'marketing',
   '$2b$10$C8qhHMoXaPolKv80EUuI4.fx8dzIqKa9OscJ9QJkQrpH6W6I06tJm', '1000000000', 1),
  (111, 1, 'QA Fixture', 'qa@example.test', '0000000000', 7, 'qa',
   '$2b$10$C8qhHMoXaPolKv80EUuI4.fx8dzIqKa9OscJ9QJkQrpH6W6I06tJm', '1000000000', 1);

UPDATE usuarios SET link = 'https://example.test/feedback/101' WHERE user_id = 101;
UPDATE usuarios SET user_modulo_09 = '1000000000', chavepix = 'pix-fixture', pix_type = 1
WHERE user_id = 101;

INSERT INTO permissions (id, name, slug, module)
VALUES
  (1, 'Visualizar relatórios', 'relatorios.visualizar', 'Relatórios'),
  (2, 'Visualizar atendimentos', 'atendimentos.visualizar', 'Atendimentos'),
  (3, 'Cadastrar atendimentos', 'atendimentos.criar', 'Atendimentos'),
  (4, 'Editar atendimentos', 'atendimentos.editar', 'Atendimentos'),
  (5, 'Executar atendimentos', 'atendimentos.executar', 'Atendimentos'),
  (6, 'Colocar atendimento em espera', 'atendimentos.colocar_espera', 'Atendimentos'),
  (7, 'Recusar atendimento', 'atendimentos.recusar', 'Atendimentos'),
  (8, 'Editar atendimentos de terceiros', 'atendimentos.editar_terceiros', 'Atendimentos'),
  (9, 'Gerenciar RDs', 'logistica.rd', 'Logística');
INSERT INTO roles (id, name, slug, is_system)
VALUES
  (1, 'Administrador', 'administrador', 1),
  (2, 'Sem acesso', 'sem-acesso', 1),
  (7, 'Atendimento - Operador', 'atendimento-operador', 1),
  (8, 'Atendimento - Gestor', 'atendimento-gestor', 1),
  (24, 'Cliente', 'cliente', 1);
INSERT INTO role_permissions (role_id, permission_id)
VALUES
  (1, 1), (1, 2), (1, 3), (1, 4), (1, 5), (1, 6), (1, 7), (1, 8), (1, 9),
  (7, 2), (7, 3), (7, 5), (7, 7),
  (8, 2), (8, 3), (8, 4), (8, 5), (8, 6), (8, 7), (8, 8),
  (24, 2), (24, 3);
INSERT INTO user_roles (user_id, role_id, assigned_by)
VALUES
  (101, 1, 103),
  (102, 24, 103),
  (103, 1, 103),
  (104, 2, 103),
  (105, 24, 103),
  (107, 7, 103),
  (108, 7, 103),
  (109, 7, 103),
  (110, 7, 103),
  (111, 7, 103);

INSERT INTO clientes
  (clt_id, clt_nomer, clt_nomef, clt_cnpj, clt_sts, clt_ti, clt_adm, clt_mkt)
VALUES
  (201, 'Cliente Autorizado Ltda', 'Cliente Autorizado', '00.000.000/0000-00', 1, 1, 0, 0),
  (202, 'Cliente Fora Escopo Ltda', 'Cliente Fora Escopo', '11.111.111/1111-11', 1, 1, 0, 0);
INSERT INTO clientes_usuarios (id, cliente_id, usuario_id)
VALUES (1, 201, 102);

INSERT INTO categorias_subgrupo (id, id_grupo, nome, status, aplicavel)
VALUES
  (43, 1, 'Nota de Serviço PJ', 1, 'RD'),
  (44, 1, 'Transporte', 1, 'Ambos'),
  (45, 1, 'Categoria Inativa', 0, 'RD');
INSERT INTO type_keys (id, name_type, pix_type)
VALUES (1, 'CPF', 1), (2, 'E-mail', 2);
INSERT INTO running_balance
  (id, remarks, clt_id, cliente, amount, user_id, category_id, date_created,
   pix, pix_type, status, aj, anexos)
VALUES
  (8001, 'Despesa aguardando', 201, 'Cliente Autorizado', 125.50, 101, 44, NOW(),
   'pix-fixture', 1, 1, 1, NULL),
  (8002, 'Despesa recebida', 201, 'Cliente Autorizado', 80.00, 101, 43, NOW(),
   'pix-fixture', 1, 4, 1, NULL),
  (8003, 'Despesa de outro usuário', 202, 'Cliente Fora Escopo', 99.90, 102, 44, NOW(),
   'outro-pix', 2, 1, 1, NULL);

INSERT INTO pessoas
  (pessoa_id, pessoa_clt, pessoa_nom, pessoa_cargo, pessoa_tel, pessoa_mail, pessoa_sts)
VALUES
  (301, 201, 'Solicitante Autorizado', 'Teste', '0000000000', 'requester@example.test', 1),
  (302, 202, 'Solicitante Externo', 'Teste', '0000000000', 'outside@example.test', 1);
INSERT INTO locais
  (local_id, local_clt, local_nom, local_end, local_city, local_uf, local_sts)
VALUES
  (401, 201, 'Local Autorizado', 'Rua de Teste', 'Cidade Teste', 'SP', 1),
  (402, 202, 'Local Fora Escopo', 'Rua Externa', 'Cidade Teste', 'SP', 1);

INSERT INTO categorias (cat_id, cat_nome, cat_setor, cat_sts)
VALUES (501, 'Categoria Fixture', 1, 1);
INSERT INTO subcategorias (scat_id, scat_cat, scat_nome, scat_sts)
VALUES
  (601, 501, 'Subcategoria Fixture', 1),
  (97, 501, 'Subcategoria Especial 97', 1);
INSERT INTO itens (itens_id, itens_scat, itens_nome, itens_sts)
VALUES
  (701, 601, 'Item Fixture', 1),
  (702, 97, 'Item Especial', 1);
INSERT INTO configuracao
  (id, tempo_alerta, sla_n1, sla_n2, sla_n3, sla_n4, sla_n5, sla_n6,
   sla_n7, sla_n8, sla_n9, sla_n10, sla_n11, sla_n12)
VALUES
  (1, 40, 40, 60, 100, 40, 1440, 2880, 7200, 21600, 43200, 86400, 129600, 360);

INSERT INTO atendimentos
  (id, area, cliente, pessoa, local, tipo, categoria, subcategoria, item, nivel,
   forma, desc_abertura, desc_fechamento, abertura, fechamento, tecnico,
   reincidente, status, recorrente, data_recorrencia, vezes_reabrir, vezes,
   semana, prioridade)
VALUES
  (1001, 1, 201, 301, 401, 3, 501, 601, 701, 1, 1, 'Agendado fixture', NULL,
   DATE_ADD(NOW(), INTERVAL 1 DAY), NULL, 0, 0, 0, 1, NULL, 0, 0, NULL, 1),
  (1002, 1, 201, 301, 401, 3, 501, 601, 701, 1, 1, 'SLA normal fixture', NULL,
   DATE_SUB(NOW(), INTERVAL 10 MINUTE), NULL, 0, 0, 1, 1, NULL, 0, 0, NULL, 1),
  (1003, 1, 201, 301, 401, 3, 501, 601, 701, 2, 1, 'Em execucao fixture', NULL,
   DATE_SUB(NOW(), INTERVAL 30 MINUTE), NULL, 101, 0, 2, 1, NULL, 0, 0, NULL, 2),
  (1004, 1, 201, 301, 401, 3, 501, 601, 701, 2, 1, 'Em espera fixture', NULL,
   DATE_SUB(NOW(), INTERVAL 2 HOUR), NULL, 101, 0, 3, 1, NULL, 0, 0, NULL, 2),
  (1005, 1, 201, 301, 401, 3, 501, 601, 701, 1, 1, 'Finalizado fixture',
   'Fechamento fixture', '2026-07-10 09:00:00', '2026-07-10 10:00:00', 101, 0, 4, 1, NULL, 0, 0, NULL, 1),
  (1006, 1, 201, 301, 401, 3, 501, 601, 701, 1, 1, 'Concluido fixture', NULL,
   '2026-07-15 09:00:00', NULL, 101, 0, 5, 1, NULL, 0, 0, NULL, 1),
  (1007, 1, 201, 301, 401, 3, 501, 601, 701, 1, 1, 'Status desconhecido fixture', NULL,
   DATE_SUB(NOW(), INTERVAL 1 HOUR), NULL, 101, 0, 2287, 1, NULL, 0, 0, NULL, 1),
  (1008, 1, 202, 302, 402, 3, 501, 601, 701, 1, 1, 'Fora do escopo fixture', NULL,
   DATE_SUB(NOW(), INTERVAL 15 MINUTE), NULL, 0, 0, 1, 1, NULL, 0, 0, NULL, 1),
  (1009, 1, 201, 301, 401, 3, 501, 601, 701, 1, 1, 'Sem tecnico fixture', NULL,
   DATE_SUB(NOW(), INTERVAL 20 MINUTE), NULL, 0, 0, 1, 1, NULL, 0, 0, NULL, 1),
  (1010, 1, 201, 301, 401, 3, 501, 97, 702, 1, 1, 'SLA vencido especial fixture', NULL,
   DATE_SUB(NOW(), INTERVAL 5 HOUR), NULL, 101, 0, 2, 1, NULL, 0, 0, NULL, 4),
  (1011, 1, 201, 301, 401, 6, 501, 601, 701, 1, 1, 'Reincidente fixture', NULL,
   DATE_SUB(NOW(), INTERVAL 5 MINUTE), NULL, 107, 1, 1, 2, DATE_ADD(NOW(), INTERVAL 1 DAY), 2, 3, 0, 2),
  (1012, 1, 201, 301, 401, 3, 501, 601, 701, 1, 1, 'DevOps ranking fixture',
   'Fechado', '2026-07-11 09:00:00', '2026-07-11 10:00:00', 109, 0, 4, 1, NULL, 0, 0, NULL, 1);

INSERT INTO espera
  (espera_id, espera_atd, espera_start, espera_prev, espera_desc, espera_end, espera_user, espera_causa)
VALUES
  (1, 1004, DATE_SUB(NOW(), INTERVAL 30 MINUTE), DATE_ADD(NOW(), INTERVAL 30 MINUTE),
   'Espera aberta fixture', NULL, 101, 'Teste'),
  (2, 1003, DATE_SUB(NOW(), INTERVAL 20 MINUTE), NULL,
   'Espera encerrada fixture', DATE_SUB(NOW(), INTERVAL 10 MINUTE), 101, 'Teste');
INSERT INTO concluido
  (concluido_id, concluido_atd, concluido_start, concluido_desc, concluido_user)
VALUES (1, 1006, DATE_SUB(NOW(), INTERVAL 10 MINUTE), 'Conclusao fixture', 101);

INSERT INTO interatividade
  (inter_id, inter_tipo, inter_atd, inter_user, inter_data, inter_desc)
VALUES
  (1, 1, 1003, 101, DATE_SUB(NOW(), INTERVAL 50 MINUTE), 'Abertura fixture'),
  (2, 2, 1003, 101, DATE_SUB(NOW(), INTERVAL 45 MINUTE), 'Inicio fixture'),
  (3, 3, 1003, 101, DATE_SUB(NOW(), INTERVAL 44 MINUTE), 'Recusa fixture'),
  (4, 4, 1003, 101, DATE_SUB(NOW(), INTERVAL 43 MINUTE), 'Direcionamento fixture'),
  (5, 5, 1003, 101, DATE_SUB(NOW(), INTERVAL 42 MINUTE), 'Espera fixture'),
  (6, 6, 1003, 101, DATE_SUB(NOW(), INTERVAL 41 MINUTE), 'Retomada fixture'),
  (7, 7, 1003, 101, DATE_SUB(NOW(), INTERVAL 40 MINUTE), '<script>remover</script><strong>Interacao segura</strong>'),
  (8, 8, 1003, 101, DATE_SUB(NOW(), INTERVAL 39 MINUTE), 'Finalizacao fixture'),
  (9, 9, 1003, 101, DATE_SUB(NOW(), INTERVAL 38 MINUTE), 'Edicao fixture'),
  (10, 10, 1003, 101, DATE_SUB(NOW(), INTERVAL 37 MINUTE), 'Conclusao fixture'),
  (11, 11, 1003, 101, DATE_SUB(NOW(), INTERVAL 36 MINUTE), 'Exclusao anexo fixture'),
  (12, 12, 1003, 101, DATE_SUB(NOW(), INTERVAL 35 MINUTE), 'Adicao anexo fixture'),
  (13, 1, 1010, 101, DATE_SUB(NOW(), INTERVAL 110 MINUTE), 'Especial 97 fixture'),
  (14, 1, 1005, 111, '2026-07-12 08:00:00', 'QA mensal fixture');

INSERT INTO documentos
  (id, atd_id, user_id, caminho_arquivo, nome_arquivo, tipo_arquivo)
VALUES (1, 1003, 101, '../uploads/test-document.pdf', 'fixture.pdf', 'application/pdf');
INSERT INTO imagens (id, atd_id, user_id, img_atd)
VALUES (1, 1003, 101, X'FFD8FFE000104A46494600010100000100010000FFD9');

INSERT INTO tarefas
  (id, nome_tarefa, abertura, fechamento, tecnico, status)
VALUES (1, 'Tarefa DevOps fixture', '2026-07-12 09:00:00', '2026-07-12 10:00:00', 109, 4);
INSERT INTO tarefas_terc_andar
  (id, nome_tarefa, fechamento, tecnico, status)
VALUES (1, 'Arte Marketing fixture', '2026-07-13 10:00:00', '110', '4');
INSERT INTO inter_tarefa
  (inter_id, inter_tipo, inter_tarefa, inter_user, inter_data, inter_desc)
VALUES (1, 1, 1, 111, '2026-07-14 10:00:00', 'QA tarefa fixture');
