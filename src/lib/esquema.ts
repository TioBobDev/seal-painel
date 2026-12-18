// As tabelas do painel (criadas por scripts/criar-tabelas.mjs; pode rodar de novo sem estragar nada).
export const TABELAS = [
  `CREATE TABLE IF NOT EXISTS usuarios (
    id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    nome VARCHAR(80) NOT NULL DEFAULT '',
    senha_hash VARCHAR(255) NOT NULL,
    ativo TINYINT(1) NOT NULL DEFAULT 1,
    admin TINYINT(1) NOT NULL DEFAULT 0,
    trocar_senha TINYINT(1) NOT NULL DEFAULT 1,
    tentativas INT NOT NULL DEFAULT 0,
    bloqueado_ate DATETIME NULL,
    sessao_desde DATETIME NULL,
    ultimo_acesso DATETIME NULL,
    criado_em DATETIME NOT NULL,
    atualizado_em DATETIME NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS usuario_areas (
    usuario_id INT UNSIGNED NOT NULL,
    area VARCHAR(30) NOT NULL,
    PRIMARY KEY (usuario_id, area),
    CONSTRAINT fk_area_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
  `CREATE TABLE IF NOT EXISTS registro (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    quando DATETIME NOT NULL,
    quem VARCHAR(254) NOT NULL,
    acao VARCHAR(30) NOT NULL,
    alvo VARCHAR(400) NOT NULL,
    INDEX idx_registro_quando (quando)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,
];
