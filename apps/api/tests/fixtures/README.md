# Fixtures de integração

Use somente um snapshot sanitizado e descartável, nunca `nivel3` diretamente.

O conjunto mínimo deve conter:

- usuários interno, externo com um cliente, externo sem cliente e administrador;
- hashes bcrypt de teste sem reutilizar credenciais reais;
- clientes, solicitantes e locais ativos/inativos;
- categorias, subcategorias e itens com relações válidas e inválidas;
- atendimentos anônimos nos status 0..5 e um status desconhecido;
- esperas aberta/encerrada, conclusão e interações tipos 1..12;
- documento em diretório temporário e imagem BLOB sintética;
- linhas sintéticas de `tarefas`, `tarefas_terc_andar` e `inter_tarefa`;
- uma linha sintética de `configuracao`;
- as três tabelas `api_*` criadas pela migration revisada.

Os testes de mutação devem iniciar uma transação/fixture própria e restaurar o
estado do banco descartável ao final. `TEST_DATABASE_URL` deve apontar para esse
banco e o runner deve recusar explicitamente o nome `nivel3`.
