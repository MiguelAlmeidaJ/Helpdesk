
/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `usuarios` (
  `user_id` int(4) NOT NULL AUTO_INCREMENT,
  `user_sts` int(2) DEFAULT NULL,
  `user_nome` varchar(60) DEFAULT NULL,
  `user_mail` varchar(60) DEFAULT NULL,
  `user_cel` varchar(20) DEFAULT NULL,
  `user_funcao` int(1) DEFAULT NULL,
  `user_login` varchar(15) DEFAULT NULL,
  `user_pass` varchar(300) DEFAULT NULL,
  `user_modulo_01` char(10) NOT NULL DEFAULT '0000000000' COMMENT 'USUÁRIOS',
  `user_modulo_02` char(10) NOT NULL DEFAULT '0000000000' COMMENT 'CADASTROS',
  `user_modulo_03` char(10) NOT NULL DEFAULT '0000000000' COMMENT 'ATENDIMENTO',
  `user_modulo_04` char(10) NOT NULL DEFAULT '0000000000' COMMENT 'CONFIGURACAO',
  `user_modulo_05` char(10) NOT NULL DEFAULT '0000000000' COMMENT 'PROJETOS',
  `user_modulo_06` char(10) NOT NULL DEFAULT '0000000000' COMMENT 'FACILITY',
  `user_modulo_07` char(10) NOT NULL DEFAULT '0000000000' COMMENT 'FACILITY',
  `user_modulo_08` char(10) NOT NULL DEFAULT '0000000000' COMMENT 'FACILITY',
  `user_modulo_09` char(10) NOT NULL DEFAULT '0000000000',
  `tipo_usuario` int(11) NOT NULL DEFAULT 1 COMMENT '1=ADMINISTRADOR,2=CLIENTE',
  `link` varchar(50) DEFAULT NULL,
  `chavepix` varchar(255) DEFAULT NULL,
  `pix_type` int(11) DEFAULT NULL,
  PRIMARY KEY (`user_id`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=186 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci ROW_FORMAT=COMPACT COMMENT='Administração de Usuários e Controle de Acessos';
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `clientes` (
  `clt_id` int(11) NOT NULL AUTO_INCREMENT COMMENT 'ID',
  `clt_nomer` varchar(80) DEFAULT NULL COMMENT 'RAZÃO SOCIAL',
  `clt_nomef` varchar(80) DEFAULT NULL COMMENT 'NOME FANTAZIA',
  `clt_cnpj` varchar(22) DEFAULT NULL COMMENT 'CNPJ',
  `clt_end` varchar(100) DEFAULT NULL COMMENT 'END',
  `clt_city` varchar(50) DEFAULT NULL COMMENT 'CITY',
  `clt_uf` varchar(2) DEFAULT NULL COMMENT 'UF',
  `clt_mail` varchar(60) DEFAULT NULL COMMENT 'EMAIL',
  `clt_tel` varchar(50) DEFAULT NULL COMMENT 'TEL',
  `clt_sts` int(1) NOT NULL DEFAULT 1 COMMENT 'Status: 1=Ativo; 0=Inativo',
  `clt_ti` int(1) NOT NULL DEFAULT 0 COMMENT '1=Contratante; 0=Não contratante',
  `clt_adm` int(1) NOT NULL DEFAULT 0 COMMENT '1=Contratante; 0=Não contratante',
  `clt_mkt` int(1) NOT NULL DEFAULT 0 COMMENT '1=Contratante; 0=Não contratante',
  PRIMARY KEY (`clt_id`)
) ENGINE=InnoDB AUTO_INCREMENT=196 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
CREATE TABLE `categorias_subgrupo` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `id_grupo` int(11) NOT NULL,
  `nome` varchar(50) NOT NULL,
  `status` int(1) NOT NULL DEFAULT 1,
  `aplicavel` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
CREATE TABLE `type_keys` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `name_type` varchar(45) NOT NULL,
  `pix_type` int(11) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
CREATE TABLE `running_balance` (
  `id` int(30) unsigned NOT NULL AUTO_INCREMENT,
  `remarks` text NOT NULL,
  `clt_id` int(11) DEFAULT NULL,
  `cliente` varchar(255) NOT NULL,
  `amount` decimal(10,2) NOT NULL,
  `user_id` int(30) NOT NULL,
  `category_id` int(30) NOT NULL,
  `date_created` datetime NOT NULL DEFAULT current_timestamp(),
  `date_updated` datetime DEFAULT NULL,
  `pix` varchar(255) DEFAULT NULL,
  `pix_type` int(11) DEFAULT NULL,
  `input_flag` tinyint(1) NOT NULL DEFAULT 1,
  `aj` tinyint(1) NOT NULL DEFAULT 1,
  `aprovador_id` int(11) DEFAULT NULL,
  `remark_aprov` varchar(255) DEFAULT NULL,
  `pagador_id` int(11) DEFAULT NULL,
  `remark_pagador` varchar(255) DEFAULT NULL,
  `status` int(11) DEFAULT NULL,
  `id_agBancaria` int(11) DEFAULT 1,
  `anexos` text DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `clientes_usuarios` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `cliente_id` int(11) DEFAULT NULL,
  `usuario_id` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `FK__clientes` (`cliente_id`),
  KEY `FK__usuarios` (`usuario_id`),
  CONSTRAINT `FK__clientes` FOREIGN KEY (`cliente_id`) REFERENCES `clientes` (`clt_id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `FK__usuarios` FOREIGN KEY (`usuario_id`) REFERENCES `usuarios` (`user_id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB AUTO_INCREMENT=282 DEFAULT CHARSET=latin1 COLLATE=latin1_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `roles` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `slug` varchar(120) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `is_system` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_roles_slug` (`slug`)
) ENGINE=InnoDB AUTO_INCREMENT=26 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `permissions` (
  `id` int(10) unsigned NOT NULL AUTO_INCREMENT,
  `name` varchar(140) NOT NULL,
  `slug` varchar(160) NOT NULL,
  `module` varchar(60) NOT NULL,
  `description` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_permissions_slug` (`slug`),
  KEY `idx_permissions_module` (`module`)
) ENGINE=InnoDB AUTO_INCREMENT=81 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `role_permissions` (
  `role_id` int(10) unsigned NOT NULL,
  `permission_id` int(10) unsigned NOT NULL,
  `granted_at` datetime NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`role_id`,`permission_id`),
  KEY `idx_role_permissions_permission` (`permission_id`),
  CONSTRAINT `fk_role_permissions_permission` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_role_permissions_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_roles` (
  `user_id` int(11) NOT NULL,
  `role_id` int(10) unsigned NOT NULL,
  `assigned_at` datetime NOT NULL DEFAULT current_timestamp(),
  `assigned_by` int(11) DEFAULT NULL,
  PRIMARY KEY (`user_id`,`role_id`),
  KEY `idx_user_roles_role` (`role_id`),
  KEY `fk_user_roles_assigned_by` (`assigned_by`),
  CONSTRAINT `fk_user_roles_assigned_by` FOREIGN KEY (`assigned_by`) REFERENCES `usuarios` (`user_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_user_roles_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_roles_user` FOREIGN KEY (`user_id`) REFERENCES `usuarios` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `user_permissions` (
  `user_id` int(11) NOT NULL,
  `permission_id` int(10) unsigned NOT NULL,
  `effect` enum('allow','deny') NOT NULL DEFAULT 'allow',
  `assigned_at` datetime NOT NULL DEFAULT current_timestamp(),
  `assigned_by` int(11) DEFAULT NULL,
  PRIMARY KEY (`user_id`,`permission_id`),
  KEY `idx_user_permissions_permission` (`permission_id`),
  KEY `fk_user_permissions_assigned_by` (`assigned_by`),
  CONSTRAINT `fk_user_permissions_assigned_by` FOREIGN KEY (`assigned_by`) REFERENCES `usuarios` (`user_id`) ON DELETE SET NULL,
  CONSTRAINT `fk_user_permissions_permission` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_user_permissions_user` FOREIGN KEY (`user_id`) REFERENCES `usuarios` (`user_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `pessoas` (
  `pessoa_id` int(4) NOT NULL AUTO_INCREMENT,
  `pessoa_clt` int(4) DEFAULT NULL COMMENT 'ID do Cliente',
  `pessoa_nom` varchar(60) DEFAULT NULL COMMENT 'Nome da pessoa',
  `pessoa_cargo` varchar(60) DEFAULT NULL COMMENT 'Cargo da pessoa',
  `pessoa_tel` varchar(50) DEFAULT NULL,
  `pessoa_mail` varchar(60) DEFAULT NULL,
  `pessoa_sts` int(1) NOT NULL DEFAULT 1 COMMENT '1=Ativo; 0=Inativo',
  PRIMARY KEY (`pessoa_id`),
  KEY `idx_pessoas_cliente` (`pessoa_clt`)
) ENGINE=InnoDB AUTO_INCREMENT=2237 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='Pessoas de contato das empresas autorizadas a abrir chamados';
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `locais` (
  `local_id` int(4) NOT NULL AUTO_INCREMENT,
  `local_clt` int(4) DEFAULT NULL COMMENT 'ID do Cliente',
  `local_nom` varchar(60) DEFAULT NULL COMMENT 'Nome do Local',
  `local_end` varchar(100) DEFAULT NULL COMMENT 'END',
  `local_city` varchar(50) DEFAULT NULL COMMENT 'CITY',
  `local_uf` varchar(2) DEFAULT NULL COMMENT 'UF',
  `local_sts` int(1) NOT NULL DEFAULT 1 COMMENT '1=Ativo; 0=Inativo',
  PRIMARY KEY (`local_id`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=459 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci COMMENT='Locais para os quais os chamados podem ser abertos';
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `categorias` (
  `cat_id` int(3) NOT NULL AUTO_INCREMENT,
  `cat_nome` varchar(50) DEFAULT NULL,
  `cat_setor` int(1) DEFAULT NULL COMMENT '1=TI; 2=MKT; 3=ADM',
  `cat_sts` int(1) NOT NULL DEFAULT 1 COMMENT '1=Ativo; 0=Inativo',
  PRIMARY KEY (`cat_id`)
) ENGINE=InnoDB AUTO_INCREMENT=28 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `subcategorias` (
  `scat_id` int(3) NOT NULL AUTO_INCREMENT,
  `scat_cat` int(3) DEFAULT NULL COMMENT 'ID da categoria',
  `scat_nome` varchar(50) DEFAULT NULL,
  `scat_sts` int(3) NOT NULL DEFAULT 1 COMMENT '1=ativo; 2=inativo',
  PRIMARY KEY (`scat_id`)
) ENGINE=InnoDB AUTO_INCREMENT=199 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `itens` (
  `itens_id` int(3) NOT NULL AUTO_INCREMENT,
  `itens_scat` int(3) DEFAULT NULL COMMENT 'ID da Subcategoria',
  `itens_nome` varchar(50) DEFAULT NULL,
  `itens_sts` int(3) NOT NULL DEFAULT 1 COMMENT '1=ativo; 2=inativo',
  PRIMARY KEY (`itens_id`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=508 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `configuracao` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `tempo_alerta` int(11) NOT NULL DEFAULT 40 COMMENT 'Tempo para alerta de atraso nos chamados',
  `sla_n1` int(11) NOT NULL DEFAULT 60 COMMENT 'SLA Nível 1',
  `sla_n2` int(11) NOT NULL DEFAULT 120 COMMENT 'SLA Nível 2',
  `sla_n3` int(11) NOT NULL DEFAULT 180 COMMENT 'SLA Nível 3',
  `sla_n4` int(11) NOT NULL DEFAULT 60 COMMENT 'Rotina',
  `sla_n5` int(11) NOT NULL DEFAULT 60 COMMENT 'Administrativo',
  `sla_n6` int(11) NOT NULL DEFAULT 2880 COMMENT 'SLA Nível 6',
  `sla_n7` int(11) NOT NULL DEFAULT 7200 COMMENT 'SLA Nível 7',
  `sla_n8` int(11) NOT NULL DEFAULT 21600 COMMENT 'SLA Nível 8',
  `sla_n9` int(11) NOT NULL DEFAULT 43200 COMMENT 'SLA Nível 9',
  `sla_n10` int(11) NOT NULL DEFAULT 86400 COMMENT 'SLA Nível 10',
  `sla_n11` int(11) NOT NULL DEFAULT 129600 COMMENT 'SLA Nível 11',
  `sla_n12` int(11) NOT NULL DEFAULT 360,
  PRIMARY KEY (`id`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `atendimento_recorrencias` (
  `id` int unsigned NOT NULL AUTO_INCREMENT,
  `atendimento_modelo_id` int NOT NULL,
  `nome` varchar(180) NOT NULL,
  `cliente_id` int NOT NULL,
  `periodo` tinyint unsigned NOT NULL,
  `proxima_reabertura` datetime NOT NULL,
  `quantidade_modo` enum('fixa','continua') NOT NULL DEFAULT 'fixa',
  `quantidade_total` smallint unsigned DEFAULT NULL,
  `quantidade_restante` smallint unsigned NOT NULL DEFAULT 1,
  `ativo` tinyint(1) NOT NULL DEFAULT 1,
  `criado_por` int DEFAULT NULL,
  `atualizado_por` int DEFAULT NULL,
  `criado_em` datetime NOT NULL DEFAULT current_timestamp(),
  `atualizado_em` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_atendimento_recorrencias_modelo` (`atendimento_modelo_id`),
  KEY `idx_atendimento_recorrencias_execucao` (`ativo`,`proxima_reabertura`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `atendimentos` (
  `id` int(9) NOT NULL AUTO_INCREMENT,
  `area` int(1) DEFAULT 1 COMMENT '1=TI; 2=MKT; 3=ADM',
  `cliente` int(3) DEFAULT 1,
  `pessoa` int(4) DEFAULT NULL,
  `local` int(4) DEFAULT NULL,
  `tipo` int(1) DEFAULT NULL,
  `categoria` int(2) DEFAULT NULL,
  `subcategoria` int(3) DEFAULT NULL,
  `item` int(3) DEFAULT NULL,
  `nivel` int(1) DEFAULT 1,
  `forma` int(1) DEFAULT 1 COMMENT '1=Remoto; 2=Presencial',
  `desc_abertura` text DEFAULT NULL COMMENT 'Descrição de abertura',
  `desc_fechamento` text DEFAULT NULL COMMENT 'Descrição de fechamento',
  `abertura` datetime DEFAULT NULL,
  `fechamento` datetime DEFAULT NULL,
  `tecnico` int(3) DEFAULT NULL,
  `reincidente` int(1) DEFAULT 0 COMMENT '0=Não; 1=Sim',
  `status` int(11) DEFAULT 1 COMMENT '0=Cancelado; 1=Aguardando atendimento; 2=Em execução; 3=Em espera; 4=Concluído; 5=Finalizado',
  `recorrente` int(11) DEFAULT 1,
  `data_recorrencia` datetime DEFAULT NULL,
  `vezes_reabrir` int(11) DEFAULT 1,
  `vezes` int(11) DEFAULT 1,
  `semana` int(11) DEFAULT NULL,
  `prioridade` int(11) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_status` (`status`),
  KEY `idx_fechamento` (`fechamento`),
  KEY `idx_abertura` (`abertura`),
  KEY `idx_cliente` (`cliente`),
  KEY `idx_tecnico` (`tecnico`),
  KEY `idx_atd_status_fechamento` (`status`,`fechamento`),
  KEY `idx_atd_status_abertura` (`status`,`abertura`),
  KEY `idx_atd_cliente_status_abertura` (`cliente`,`status`,`abertura`)
) ENGINE=InnoDB AUTO_INCREMENT=57707 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `interatividade` (
  `inter_id` int(8) NOT NULL AUTO_INCREMENT,
  `inter_tipo` int(1) DEFAULT NULL COMMENT '0 = Excluído;\r\n1 = Abertura de Atendimento\r\n2 = Aceite de Atendimento\r\n3 = Devolução de Atendimento para fila\r\n4 = Transferência de Atendimento\r\n5 = Envio para espera\r\n6 = Retomada do atendimento\r\n7 = Interação com o solicitante\r\n8 = Conclusão de Atendimento',
  `inter_atd` int(1) DEFAULT NULL COMMENT 'ID do Atendimento',
  `inter_user` int(1) DEFAULT NULL COMMENT 'ID do Usuário',
  `inter_data` datetime DEFAULT NULL,
  `inter_desc` text DEFAULT NULL,
  PRIMARY KEY (`inter_id`),
  KEY `idx_inter_atd` (`inter_atd`),
  KEY `idx_inter_data` (`inter_data`)
) ENGINE=InnoDB AUTO_INCREMENT=395809 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `espera` (
  `espera_id` int(11) NOT NULL AUTO_INCREMENT,
  `espera_atd` int(11) DEFAULT NULL COMMENT 'ID do atendimento',
  `id_melhorias` int(11) DEFAULT NULL COMMENT 'ID Atd Melhorias',
  `espera_start` datetime DEFAULT NULL COMMENT 'INICIO da espera',
  `espera_prev` datetime DEFAULT NULL COMMENT 'PREVISÃO do fim da espera',
  `espera_desc` text DEFAULT NULL COMMENT 'Descrição Motivo Espera',
  `espera_end` datetime DEFAULT NULL COMMENT 'FIM da espera',
  `espera_user` int(11) DEFAULT NULL COMMENT 'ID do usuário que colocou em espera',
  `espera_causa` varchar(50) DEFAULT NULL COMMENT 'Causa da espera',
  `ultimo_registro` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`espera_id`),
  KEY `idx_espera_atd` (`espera_atd`)
) ENGINE=InnoDB AUTO_INCREMENT=43579 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci COMMENT='tabela para registro de espera de chamados';
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `concluido` (
  `concluido_id` int(11) NOT NULL AUTO_INCREMENT,
  `concluido_atd` int(11) DEFAULT NULL COMMENT 'ID do atendimento',
  `concluido_start` datetime DEFAULT NULL COMMENT 'INICIO da espera',
  `concluido_prev` datetime DEFAULT NULL COMMENT 'PREVISÃO do fim da espera',
  `concluido_desc` text DEFAULT NULL COMMENT 'Descrição Motivo Espera',
  `concluido_end` datetime DEFAULT NULL COMMENT 'FIM da espera',
  `concluido_user` int(11) DEFAULT NULL COMMENT 'ID do usuário que colocou em espera',
  PRIMARY KEY (`concluido_id`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=52357 DEFAULT CHARSET=utf8 COLLATE=utf8_general_ci ROW_FORMAT=DYNAMIC COMMENT='tabela para registro de espera de chamados';
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `documentos` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `atd_id` int(11) DEFAULT NULL,
  `user_id` int(11) DEFAULT NULL,
  `caminho_arquivo` varchar(255) NOT NULL,
  `nome_arquivo` varchar(255) NOT NULL,
  `tipo_arquivo` varchar(100) DEFAULT NULL,
  `data_upload` timestamp NOT NULL DEFAULT current_timestamp(),
  PRIMARY KEY (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=1465 DEFAULT CHARSET=latin1 COLLATE=latin1_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `imagens` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `atd_id` int(11) DEFAULT NULL,
  `user_id` int(11) DEFAULT NULL,
  `img_atd` longblob DEFAULT NULL,
  `data_atualizacao` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `atd_id` (`atd_id`),
  CONSTRAINT `imagens_ibfk_1` FOREIGN KEY (`atd_id`) REFERENCES `atendimentos` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=417 DEFAULT CHARSET=latin1 COLLATE=latin1_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `tarefas` (
  `id` int(9) NOT NULL AUTO_INCREMENT,
  `id_projeto` int(11) DEFAULT NULL,
  `tarefas_relacionadas` int(11) DEFAULT NULL,
  `nome_tarefa` text DEFAULT NULL,
  `area` int(1) DEFAULT 1 COMMENT '1=TI; 2=MKT; 3=ADM',
  `cliente` int(3) DEFAULT 1,
  `pessoa` int(4) DEFAULT NULL,
  `local` int(4) DEFAULT NULL,
  `tipo` int(1) DEFAULT NULL,
  `categoria` int(2) DEFAULT NULL,
  `subcategoria` int(3) DEFAULT NULL,
  `item` int(3) DEFAULT NULL,
  `nivel` int(1) DEFAULT 1,
  `forma` int(1) DEFAULT 1 COMMENT '1=Remoto; 2=Presencial',
  `desc_abertura` text DEFAULT NULL COMMENT 'Descrição de abertura',
  `desc_fechamento` text DEFAULT NULL COMMENT 'Descrição de fechamento',
  `abertura` datetime DEFAULT NULL,
  `fechamento` datetime DEFAULT NULL,
  `tecnico` int(3) DEFAULT NULL,
  `reincidente` int(1) DEFAULT 0 COMMENT '0=Não; 1=Sim',
  `dias` int(3) DEFAULT 1,
  `status` int(11) DEFAULT 1 COMMENT '0=Cancelado; 1=Aguardando atendimento; 2=Em execução; 3=Em espera; 4=Concluído',
  `porcentagem` int(11) DEFAULT 0,
  PRIMARY KEY (`id`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=4657 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci ROW_FORMAT=DYNAMIC;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `tarefas_terc_andar` (
  `id` int(11) NOT NULL AUTO_INCREMENT,
  `nome_tarefa` varchar(255) NOT NULL,
  `quantidade` int(10) unsigned NOT NULL DEFAULT 1,
  `urgencia` tinyint(1) NOT NULL DEFAULT 0,
  `area` varchar(150) DEFAULT NULL,
  `cliente` varchar(150) DEFAULT NULL,
  `pessoa` varchar(150) DEFAULT NULL,
  `local` varchar(150) DEFAULT NULL,
  `tipo` varchar(100) DEFAULT NULL,
  `categoria` varchar(100) DEFAULT NULL,
  `subcategoria` varchar(100) DEFAULT NULL,
  `item` varchar(100) DEFAULT NULL,
  `nivel` varchar(100) DEFAULT NULL,
  `forma` varchar(100) DEFAULT NULL,
  `desc_abertura` text DEFAULT NULL,
  `desc_fechamento` text DEFAULT NULL,
  `abertura` datetime DEFAULT NULL,
  `fechamento` datetime DEFAULT NULL,
  `concluido_em` datetime DEFAULT NULL,
  `concluido_por` int(11) DEFAULT NULL,
  `tecnico` varchar(150) DEFAULT NULL,
  `reincidente` tinyint(1) DEFAULT 0,
  `status` varchar(50) DEFAULT 'Aberta',
  `created_at` timestamp NOT NULL DEFAULT current_timestamp(),
  `updated_at` timestamp NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp(),
  PRIMARY KEY (`id`),
  KEY `idx_tarefas_marketing_urgencia` (`urgencia`,`status`,`tecnico`)
) ENGINE=InnoDB AUTO_INCREMENT=52 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!40101 SET character_set_client = utf8 */;
CREATE TABLE `inter_tarefa` (
  `inter_id` int(8) NOT NULL AUTO_INCREMENT,
  `inter_tipo` int(1) DEFAULT NULL COMMENT '0 = Excluído;\r\n1 = Abertura de Atendimento\r\n2 = Aceite de Atendimento\r\n3 = Devolução de Atendimento para fila\r\n4 = Transferência de Atendimento\r\n5 = Envio para espera\r\n6 = Retomada do atendimento\r\n7 = Interação com o solicitante\r\n8 = Conclusão de Atendimento',
  `inter_tarefa` int(1) DEFAULT NULL COMMENT 'ID do Atendimento',
  `inter_user` int(1) DEFAULT NULL COMMENT 'ID do Usuário',
  `inter_data` datetime DEFAULT NULL,
  `inter_desc` text DEFAULT NULL,
  PRIMARY KEY (`inter_id`) USING BTREE
) ENGINE=InnoDB AUTO_INCREMENT=23752 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci ROW_FORMAT=DYNAMIC;
/*!40101 SET character_set_client = @saved_cs_client */;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;
