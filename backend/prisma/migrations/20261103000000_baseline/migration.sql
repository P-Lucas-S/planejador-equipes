-- Baseline do Planejador de Equipes (schema podado: sem camada financeira).
SET FOREIGN_KEY_CHECKS = 0;
CREATE TABLE `alocacao_logs` (
  `id` varchar(191) NOT NULL,
  `alocacao_id` varchar(191) NOT NULL,
  `colaborador_id` varchar(191) NOT NULL,
  `projeto_id` varchar(191) NOT NULL,
  `macro_entrega_id` varchar(191) NOT NULL,
  `micro_entrega_id` varchar(191) NOT NULL,
  `ano` int(11) NOT NULL,
  `mes` int(11) NOT NULL,
  `acao` varchar(20) NOT NULL,
  `horas_anteriores` decimal(6,2) DEFAULT NULL,
  `horas_novas` decimal(6,2) DEFAULT NULL,
  `usuario_id` varchar(191) NOT NULL,
  `criado_em` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `cessao_id` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `alocacao_logs_alocacao_id_idx` (`alocacao_id`),
  KEY `alocacao_logs_usuario_id_fkey` (`usuario_id`),
  CONSTRAINT `alocacao_logs_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `alocacoes` (
  `id` varchar(191) NOT NULL,
  `colaborador_id` varchar(191) NOT NULL,
  `projeto_id` varchar(191) NOT NULL,
  `macro_entrega_id` varchar(191) NOT NULL,
  `micro_entrega_id` varchar(191) NOT NULL,
  `ano` int(11) NOT NULL,
  `mes` int(11) NOT NULL,
  `horas_planejadas` decimal(6,2) NOT NULL,
  `horas_realizadas` decimal(6,2) DEFAULT NULL,
  `created_by_id` varchar(191) NOT NULL,
  `updated_by_id` varchar(191) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `alocacoes_colaborador_id_projeto_id_macro_entrega_id_micro_e_key` (`colaborador_id`,`projeto_id`,`macro_entrega_id`,`micro_entrega_id`,`ano`,`mes`),
  KEY `alocacoes_colaborador_id_ano_mes_idx` (`colaborador_id`,`ano`,`mes`),
  KEY `alocacoes_projeto_id_fkey` (`projeto_id`),
  KEY `alocacoes_macro_entrega_id_fkey` (`macro_entrega_id`),
  KEY `alocacoes_micro_entrega_id_fkey` (`micro_entrega_id`),
  KEY `alocacoes_created_by_id_fkey` (`created_by_id`),
  KEY `alocacoes_updated_by_id_fkey` (`updated_by_id`),
  CONSTRAINT `alocacoes_colaborador_id_fkey` FOREIGN KEY (`colaborador_id`) REFERENCES `colaboradores` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `alocacoes_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `alocacoes_macro_entrega_id_fkey` FOREIGN KEY (`macro_entrega_id`) REFERENCES `macro_entregas` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `alocacoes_micro_entrega_id_fkey` FOREIGN KEY (`micro_entrega_id`) REFERENCES `micro_entregas` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `alocacoes_projeto_id_fkey` FOREIGN KEY (`projeto_id`) REFERENCES `projetos` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `alocacoes_updated_by_id_fkey` FOREIGN KEY (`updated_by_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `alocacoes_horas_planejadas_nonneg` CHECK (`horas_planejadas` >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `categorias_projeto` (
  `id` varchar(191) NOT NULL,
  `nome` varchar(191) NOT NULL,
  `ativo` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `categorias_projeto_nome_key` (`nome`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `cessoes_remanejamento` (
  `id` varchar(191) NOT NULL,
  `solicitacao_id` varchar(191) NOT NULL,
  `gestor_cedente_id` varchar(191) NOT NULL,
  `horas_cedidas` decimal(6,2) NOT NULL,
  `idempotencia` varchar(191) NOT NULL,
  `alocacao_origem_id` varchar(191) NOT NULL,
  `origem_projeto_id` varchar(191) NOT NULL,
  `origem_macro_entrega_id` varchar(191) NOT NULL,
  `origem_micro_entrega_id` varchar(191) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cessoes_remanejamento_idempotencia_key` (`idempotencia`),
  KEY `cessoes_remanejamento_solicitacao_id_fkey` (`solicitacao_id`),
  KEY `cessoes_remanejamento_gestor_cedente_id_fkey` (`gestor_cedente_id`),
  CONSTRAINT `cessoes_remanejamento_gestor_cedente_id_fkey` FOREIGN KEY (`gestor_cedente_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `cessoes_remanejamento_solicitacao_id_fkey` FOREIGN KEY (`solicitacao_id`) REFERENCES `solicitacoes_remanejamento` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `colaboradores` (
  `id` varchar(191) NOT NULL,
  `nome` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `ativo` tinyint(1) NOT NULL DEFAULT 1,
  `created_by_id` varchar(191) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  `profissao_id` varchar(191) DEFAULT NULL,
  `capacidade_horas_mes` int(11) NOT NULL DEFAULT 220,
  PRIMARY KEY (`id`),
  UNIQUE KEY `colaboradores_email_key` (`email`),
  KEY `colaboradores_created_by_id_fkey` (`created_by_id`),
  KEY `colaboradores_profissao_id_fkey` (`profissao_id`),
  CONSTRAINT `colaboradores_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `colaboradores_profissao_id_fkey` FOREIGN KEY (`profissao_id`) REFERENCES `profissoes` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `configuracao_priorizacao` (
  `id` varchar(191) NOT NULL,
  `prazo_alta_dias` int(11) NOT NULL DEFAULT 7,
  `prazo_media_dias` int(11) NOT NULL DEFAULT 30,
  `teto_capacidade_sinal_pct` int(11) NOT NULL DEFAULT 95,
  `updated_at` datetime(3) NOT NULL,
  `updated_by_id` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `configuracao_priorizacao_updated_by_id_fkey` (`updated_by_id`),
  CONSTRAINT `configuracao_priorizacao_updated_by_id_fkey` FOREIGN KEY (`updated_by_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `fechamentos_mensais` (
  `id` varchar(191) NOT NULL,
  `ano` int(11) NOT NULL,
  `mes` int(11) NOT NULL,
  `fechado_por_id` varchar(191) NOT NULL,
  `fechado_em` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `fechamentos_mensais_ano_mes_key` (`ano`,`mes`),
  KEY `fechamentos_mensais_fechado_por_id_fkey` (`fechado_por_id`),
  CONSTRAINT `fechamentos_mensais_fechado_por_id_fkey` FOREIGN KEY (`fechado_por_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `macro_entregas` (
  `id` varchar(191) NOT NULL,
  `projeto_id` varchar(191) NOT NULL,
  `nome` varchar(255) NOT NULL,
  `descricao` text DEFAULT NULL,
  `deadline` datetime(3) DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'ativa',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `macro_entregas_projeto_id_fkey` (`projeto_id`),
  CONSTRAINT `macro_entregas_projeto_id_fkey` FOREIGN KEY (`projeto_id`) REFERENCES `projetos` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `micro_entregas` (
  `id` varchar(191) NOT NULL,
  `macro_entrega_id` varchar(191) NOT NULL,
  `nome` varchar(255) NOT NULL,
  `descricao` text DEFAULT NULL,
  `deadline` datetime(3) DEFAULT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'pendente',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `micro_entregas_macro_entrega_id_fkey` (`macro_entrega_id`),
  CONSTRAINT `micro_entregas_macro_entrega_id_fkey` FOREIGN KEY (`macro_entrega_id`) REFERENCES `macro_entregas` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `notifications` (
  `id` varchar(191) NOT NULL,
  `user_id` varchar(191) NOT NULL,
  `title` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `type` varchar(50) NOT NULL,
  `task_id` varchar(191) DEFAULT NULL,
  `read` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `notifications_user_id_read_idx` (`user_id`,`read`),
  CONSTRAINT `notifications_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `password_resets` (
  `id` varchar(191) NOT NULL,
  `user_id` varchar(191) NOT NULL,
  `token` varchar(255) NOT NULL,
  `expires_at` datetime(3) NOT NULL,
  `used` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `password_resets_token_key` (`token`),
  KEY `password_resets_user_id_fkey` (`user_id`),
  CONSTRAINT `password_resets_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `marcos` (
  `id` varchar(191) NOT NULL,
  `projeto_id` varchar(191) NOT NULL,
  `nome` varchar(255) NOT NULL DEFAULT 'Entrega',
  `data` date NOT NULL,
  PRIMARY KEY (`id`),
  KEY `marcos_projeto_id_idx` (`projeto_id`),
  CONSTRAINT `marcos_projeto_id_fkey` FOREIGN KEY (`projeto_id`) REFERENCES `projetos` (`id`) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `prioridade_logs` (
  `id` varchar(191) NOT NULL,
  `projeto_id` varchar(191) NOT NULL,
  `acao` varchar(20) NOT NULL,
  `usuario_id` varchar(191) NOT NULL,
  `criado_em` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `prioridade_logs_projeto_id_idx` (`projeto_id`),
  KEY `prioridade_logs_usuario_id_fkey` (`usuario_id`),
  CONSTRAINT `prioridade_logs_usuario_id_fkey` FOREIGN KEY (`usuario_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `profissoes` (
  `id` varchar(191) NOT NULL,
  `nome` varchar(191) NOT NULL,
  `ativo` tinyint(1) NOT NULL DEFAULT 1,
  `createdAt` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updatedAt` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `profissoes_nome_key` (`nome`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `projeto_excluido` (
  `id` varchar(191) NOT NULL,
  `codigo` varchar(50) NOT NULL,
  `nome` varchar(255) NOT NULL,
  `projeto_id_original` varchar(191) NOT NULL,
  `gestor_id_original` varchar(191) NOT NULL,
  `criado_por_id_original` varchar(191) NOT NULL,
  `solicitante_id` varchar(191) DEFAULT NULL,
  `aprovador_id` varchar(191) NOT NULL,
  `motivo` text DEFAULT NULL,
  `criado_em_original` datetime(3) DEFAULT NULL,
  `excluido_em` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `projeto_excluido_codigo_idx` (`codigo`),
  KEY `projeto_excluido_projeto_id_original_idx` (`projeto_id_original`),
  KEY `projeto_excluido_solicitante_id_fkey` (`solicitante_id`),
  KEY `projeto_excluido_aprovador_id_fkey` (`aprovador_id`),
  CONSTRAINT `projeto_excluido_aprovador_id_fkey` FOREIGN KEY (`aprovador_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `projeto_excluido_solicitante_id_fkey` FOREIGN KEY (`solicitante_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `projetos` (
  `id` varchar(191) NOT NULL,
  `codigo` varchar(50) NOT NULL,
  `nome` varchar(255) NOT NULL,
  `gestor_id` varchar(191) NOT NULL,
  `status` varchar(50) NOT NULL DEFAULT 'ativo',
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  `categoriaId` varchar(191) DEFAULT NULL,
  `criado_por_id` varchar(191) NOT NULL,
  `exclusao_solicitada_por_id` varchar(191) DEFAULT NULL,
  `motivo_exclusao` text DEFAULT NULL,
  `status_anterior_exclusao` varchar(50) DEFAULT NULL,
  `vigencia_fim` date DEFAULT NULL,
  `vigencia_inicio` date DEFAULT NULL,
  `prioridade_fixada` tinyint(1) NOT NULL DEFAULT 0,
  `prioridade_pausada` tinyint(1) NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `projetos_codigo_key` (`codigo`),
  KEY `projetos_gestor_id_fkey` (`gestor_id`),
  KEY `projetos_categoriaId_fkey` (`categoriaId`),
  KEY `projetos_criado_por_id_fkey` (`criado_por_id`),
  KEY `projetos_exclusao_solicitada_por_id_fkey` (`exclusao_solicitada_por_id`),
  CONSTRAINT `projetos_categoriaId_fkey` FOREIGN KEY (`categoriaId`) REFERENCES `categorias_projeto` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `projetos_criado_por_id_fkey` FOREIGN KEY (`criado_por_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `projetos_exclusao_solicitada_por_id_fkey` FOREIGN KEY (`exclusao_solicitada_por_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `projetos_gestor_id_fkey` FOREIGN KEY (`gestor_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `push_subscriptions` (
  `id` varchar(191) NOT NULL,
  `user_id` varchar(191) NOT NULL,
  `endpoint` text NOT NULL,
  `p256dh` varchar(255) NOT NULL,
  `auth` varchar(255) NOT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `push_subscriptions_user_id_idx` (`user_id`),
  CONSTRAINT `push_subscriptions_user_id_fkey` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `redelegacoes` (
  `id` varchar(191) NOT NULL,
  `projeto_id` varchar(191) NOT NULL,
  `gestor_anterior_id` varchar(191) NOT NULL,
  `gestor_novo_id` varchar(191) NOT NULL,
  `redelegado_por_id` varchar(191) NOT NULL,
  `criado_em` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  KEY `redelegacoes_projeto_id_idx` (`projeto_id`),
  KEY `redelegacoes_redelegado_por_id_fkey` (`redelegado_por_id`),
  CONSTRAINT `redelegacoes_redelegado_por_id_fkey` FOREIGN KEY (`redelegado_por_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `solicitacoes_remanejamento` (
  `id` varchar(191) NOT NULL,
  `solicitante_id` varchar(191) NOT NULL,
  `colaborador_id` varchar(191) NOT NULL,
  `projeto_destino_id` varchar(191) NOT NULL,
  `macro_entrega_destino_id` varchar(191) NOT NULL,
  `micro_entrega_destino_id` varchar(191) NOT NULL,
  `ano` int(11) NOT NULL,
  `mes` int(11) NOT NULL,
  `horas_solicitadas` decimal(6,2) NOT NULL,
  `status` varchar(20) NOT NULL,
  `fechado_em` datetime(3) DEFAULT NULL,
  `fechado_por_id` varchar(191) DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  `updated_at` datetime(3) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `solicitacoes_remanejamento_colaborador_id_ano_mes_status_idx` (`colaborador_id`,`ano`,`mes`,`status`),
  KEY `solicitacoes_remanejamento_solicitante_id_fkey` (`solicitante_id`),
  KEY `solicitacoes_remanejamento_projeto_destino_id_fkey` (`projeto_destino_id`),
  KEY `solicitacoes_remanejamento_macro_entrega_destino_id_fkey` (`macro_entrega_destino_id`),
  KEY `solicitacoes_remanejamento_micro_entrega_destino_id_fkey` (`micro_entrega_destino_id`),
  KEY `solicitacoes_remanejamento_fechado_por_id_fkey` (`fechado_por_id`),
  CONSTRAINT `solicitacoes_remanejamento_colaborador_id_fkey` FOREIGN KEY (`colaborador_id`) REFERENCES `colaboradores` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `solicitacoes_remanejamento_fechado_por_id_fkey` FOREIGN KEY (`fechado_por_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `solicitacoes_remanejamento_macro_entrega_destino_id_fkey` FOREIGN KEY (`macro_entrega_destino_id`) REFERENCES `macro_entregas` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `solicitacoes_remanejamento_micro_entrega_destino_id_fkey` FOREIGN KEY (`micro_entrega_destino_id`) REFERENCES `micro_entregas` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `solicitacoes_remanejamento_projeto_destino_id_fkey` FOREIGN KEY (`projeto_destino_id`) REFERENCES `projetos` (`id`) ON UPDATE CASCADE,
  CONSTRAINT `solicitacoes_remanejamento_solicitante_id_fkey` FOREIGN KEY (`solicitante_id`) REFERENCES `users` (`id`) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
CREATE TABLE `users` (
  `id` varchar(191) NOT NULL,
  `name` varchar(255) NOT NULL,
  `email` varchar(255) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `role` varchar(50) NOT NULL,
  `position` varchar(255) NOT NULL,
  `avatar_url` longtext DEFAULT NULL,
  `created_at` datetime(3) NOT NULL DEFAULT current_timestamp(3),
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_email_key` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
SET FOREIGN_KEY_CHECKS = 1;
