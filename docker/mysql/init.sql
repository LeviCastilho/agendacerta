-- Roda uma vez, na criação do contêiner. Cria o banco dos testes e o banco
-- auxiliar que o "prisma migrate dev" usa para comparar migrations.
CREATE DATABASE IF NOT EXISTS `agendacerta_test`;
CREATE DATABASE IF NOT EXISTS `agendacerta_shadow`;
GRANT ALL PRIVILEGES ON `agendacerta%`.* TO 'agendacerta'@'%';
