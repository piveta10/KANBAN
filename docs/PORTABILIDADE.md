# Portabilidade da versão de teste

Este documento registra o comportamento e as decisões técnicas da aplicação em `vercel (versao teste)` para que a versão aprovada possa ser reproduzida na Escala (PHP 8/MySQL). A implementação de teste é autônoma: não importe aqui usuários, frota, credenciais ou registros de produção.

## Ambiente e configuração

- Runtime: Next.js App Router, React, TypeScript e Node.js, implantável na Vercel.
- Banco: PostgreSQL no Neon, acessado por Drizzle ORM. A migração versionada está em `drizzle/`; `src/lib/schema.ts` é a definição de referência.
- Configure `DATABASE_URL` com a conexão do banco Neon exclusivo de teste.
- Configure `BOOTSTRAP_ADMIN_FIBRA`, `BOOTSTRAP_ADMIN_NAME` e `BOOTSTRAP_ADMIN_PASSWORD` para criar o primeiro Admin. A conta é criada uma única vez; a senha inicial deve ser trocada no primeiro acesso.
- O build Vercel executa migrações, bootstrap das dez unidades e criação condicional do primeiro Admin. Configure as variáveis no ambiente Vercel, nunca em código ou no repositório.
- Para execução local, consulte `README.md`. A conexão MySQL da Escala/HostGator não é compatível nem deve ser apontada para esta aplicação.

## Contas, acesso e autorização

- Fibra é identificador único; login aceita Fibra numérica e senha com mínimo de quatro caracteres.
- Senhas são armazenadas com bcrypt. Sessões usam token aleatório, guardam apenas o hash no banco e são entregues em cookie `HttpOnly`.
- O Admin cadastra motoristas e estagiários. A senha temporária é a Fibra e a troca é obrigatória.
- Há exatamente um Admin mestre, identificado por `users.is_master_admin`. Em uma instalação existente, a migração marca como mestre o Admin com menor `created_at` (desempate pelo identificador); em uma instalação nova, o bootstrap cria o primeiro Admin já como mestre. Uma restrição única parcial impede mais de um mestre.
- Somente o Admin mestre pode promover uma conta existente a Admin ou retirar esse perfil. Outros Admins podem administrar cadastros de motoristas/estagiários, mas não editar contas Admin nem conceder esse perfil. O mestre pode ajustar o próprio nome e Fibra, sem poder alterar a própria função ou desativar a conta; sua senha é alterada por ele mesmo em Meu perfil, não pelo gerenciamento de contas. Ao alterar o perfil de outra conta, suas sessões são invalidadas.
- A conta Admin também pode registrar revisões e abastecimentos em qualquer unidade; os registros identificam a conta Admin como responsável e os recursos administrativos permanecem disponíveis.
- No painel Admin, os indicadores da frota permanecem visíveis enquanto usuários, frota e históricos são organizados em submenus. As listas de usuários e VTRs são pesquisáveis e paginadas para 25 itens por página. O Admin pode editar nome, Fibra e unidades de contas de motorista/estagiário; a redefinição de senha restaura a senha para a Fibra e exige troca no próximo acesso.
- Motoristas podem pertencer a uma ou mais das dez unidades; estagiários pertencem a exatamente uma. Não há cadastro de novas unidades.
- Um motorista pode incluir estagiário ativo da mesma unidade na revisão. Um estagiário autenticado precisa selecionar um motorista supervisor ativo da mesma unidade.
- A leitura de históricos e as ações de cadastro/manutenção são autorizadas no servidor. Usuários não administrativos só acessam VTRs das unidades atribuídas à conta; o motorista vê a frota combinada dessas unidades. Seu histórico de revisão inclui registros em que foram responsáveis, motoristas ou estagiários. O histórico de abastecimento inclui os registros feitos pela própria conta.
- Ao redefinir senha ou desativar uma conta, as sessões correspondentes são invalidadas.

## Regras de negócio

### Unidades, frota e plantões

- O bootstrap cria apenas `Unidade 1` até `Unidade 10`. A frota inicia vazia; o Admin cadastra cada VTR, sua unidade, combustível (gasolina ou diesel S10) e limite de abastecimento (100 ou 200 km).
- Estados: Disponível, Revisada no plantão atual e Em manutenção. Somente Admin inicia e encerra manutenção; a mudança gera evento histórico. VTR inativa não aparece no Kanban.
- O plantão usa o fuso `America/Sao_Paulo`: diurno das 06:30 às 18:30 e noturno das 18:30 às 06:30. A revisão vale no intervalo corrente; não se altera nem apaga um lançamento ao trocar de plantão.

### Revisão

- A revisão registra leitura inteira de KM, quantidade inteira não negativa de cones, faixa de ARLA de 25%, 50%, 75% ou 100%, observações gerais e todos os 11 itens do checklist.
- Checklist: Farol, Farolete frontal, Farolete traseiro, Estrobos, Giroflex e sirene, Lataria, Pneus, Bomba, Motor, Acessórios da VTR e Cabine interna.
- Cada item precisa de resposta. Uma resposta “Não” exige descrição do defeito.
- A leitura não pode ser menor que o último KM da VTR. O sistema calcula KM rodado desde a leitura anterior e alerta quando a diferença é maior que 300 km.
- Se a revisão for registrada por estagiário, o motorista supervisor fica registrado como motorista responsável. A tela do Admin filtra revisões por unidade, VTR e participante (quem registrou, motorista ou estagiário).

### Abastecimento

- Abastecimento é lançamento separado da revisão: KM atual, litros e valor total.
- KM não pode regredir em relação à última leitura da VTR. KM desde o último abastecimento, preço por litro e média km/l são calculados; o primeiro abastecimento não recebe distância nem média inventadas.
- O limite de 100/200 km é por VTR e alerta quando a distância desde o último abastecimento alcança esse limite. É independente do alerta de revisão acima de 300 km.

### Mensagens e histórico

- Revisões e abastecimentos são registros separados, persistidos em transação junto da leitura de KM e, para revisão, dos itens do checklist.
- O texto de WhatsApp é guardado como snapshot no registro. A ação “Recriar mensagem” lê esse snapshot e abre uma URL de WhatsApp com o texto preenchido; não grava outro evento e não envia a mensagem automaticamente.
- O histórico apresenta registros, defeitos, valores e médias; relatórios PDF e XLSX aceitam filtros de unidade, VTR e motorista/estagiário.

## Modelo relacional para reproduzir

| Tabela | Responsabilidade / campos essenciais |
|---|---|
| `units` | Dez unidades fixas: `number` e `name`. |
| `users` | Nome, Fibra única, hash da senha, perfil (`admin`, `motorista`, `estagiario`), `is_master_admin`, unidade principal, ativo e troca obrigatória da senha. `is_master_admin` é verdadeiro em no máximo uma conta Admin; Admin não tem unidade própria, mas pode operar em todas; contas de motorista/estagiário mantêm uma unidade principal compatível com dados antigos. |
| `user_units` | Vínculos de acesso por usuário e unidade, com chave única composta. A migração inicializa os vínculos existentes a partir de `users.unit_number`; motorista pode ter vários, estagiário exatamente um. |
| `sessions` | Hash único do token, usuário, expiração e criação; nunca persistir o token em claro. |
| `vehicles` | Unidade, nome único dentro da unidade, combustível, limite de abastecimento, manutenção, ativo e timestamps. |
| `vehicle_readings` | Leituras imutáveis por VTR com KM, origem (`revisao` ou `abastecimento`), autor e timestamp. |
| `reviews` | VTR, leitura única, autor do registro, motorista responsável, estagiário/supervisor opcionais, ARLA, quantidade de cones, KM rodado, alerta, observações, início do plantão e mensagem snapshot. |
| `review_items` | Resposta e defeito de cada item, chave única por revisão; defeito obrigatório quando `passed = false`. |
| `fuel_records` | VTR, leitura única, autor, litros em milésimos, total em centavos, distância e média calculadas, mensagem snapshot. |
| `vehicle_status_events` | Histórico de entrada/retorno de manutenção, observação, autor e timestamp. |

Valores monetários são inteiros em centavos; litros são inteiros em milésimos. Em MySQL, usar `BIGINT`/`INT` com limites adequados, evitando `FLOAT` para moeda. UUIDs podem ser mantidos como `CHAR(36)` ou trocados por chaves inteiras durante uma migração, desde que todas as referências e unicidades sejam preservadas. Timestamps são armazenados com fuso e comparados em UTC; conversões de tela usam `America/Sao_Paulo`.

## Roteiro de implementação em PHP 8/MySQL

1. Recriar as tabelas, chaves estrangeiras, índices e unicidades acima; importar somente cadastros oficiais autorizados na implantação real.
2. Preservar campos e semântica de cada registro; usar transações para gravar leitura + revisão + checklist, ou leitura + abastecimento. Bloquear a linha da VTR durante validação do KM para evitar gravações concorrentes inconsistentes.
3. Implementar autenticação com `password_hash`/`password_verify`, sessões seguras no servidor e cookies `HttpOnly`, `Secure` em HTTPS e `SameSite`; nunca portar os hashes de sessão do protótipo como tokens em claro.
4. Reproduzir verificações de perfil, unidades atribuídas, estado ativo e associação motorista/estagiário na mesma unidade da VTR no servidor, não só na interface. Preservar a autorização exclusiva do Admin mestre para conceder/remover perfil Admin e a proteção da própria conta mestre; no MySQL, impor unicidade do mestre com uma coluna gerada/índice único ou mecanismo equivalente.
5. Reimplementar o cálculo do plantão e as regras de KM/ARLA/combustível em funções de domínio independentes da interface; cobrir as fronteiras de 06:30 e 18:30 e os limites de 300, 100 e 200 km com testes.
6. Manter a mensagem snapshot junto ao registro e fazer a ação de WhatsApp somente abrir a URL com o texto escapado; não inserir registro na ação de recriação.
7. Validar o comportamento com o usuário na versão Neon antes de integrar a Escala. Definir separadamente o mapeamento oficial de Fibra, unidades, permissões e possíveis registros já existentes.

## Limites atuais

- Não há conexão Neon configurada nem deploy verificado neste ambiente; variáveis e credenciais são necessárias para validar a integração ponta a ponta.
- A lista oficial de VTRs não estava nos materiais de referência: a frota fica vazia até o Admin inserir os veículos de teste.
- Os dados da versão de teste não são sincronizados nem importados para a Escala.
- A auditoria das dependências de produção não apontou vulnerabilidades. A auditoria completa reporta quatro advisories moderados em `esbuild` antigo, trazido como dependência de desenvolvimento transitiva do `drizzle-kit`; a versão atual do `drizzle-kit` é a mais recente publicada e não há correção compatível indicada sem downgrade forçado. Reavaliar ao atualizar as ferramentas.
