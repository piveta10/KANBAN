# Kanban Motorista — ambiente de teste

Aplicação autônoma para validar o Kanban de viaturas. Este app usa um banco Neon PostgreSQL separado; não configure nele a conexão MySQL da Escala/HostGator.

## Stack

- Next.js App Router + TypeScript.
- Neon PostgreSQL via `postgres` e Drizzle ORM/migrations.
- Senhas com bcrypt e sessões aleatórias armazenadas como hashes em cookie `HttpOnly`.
- Execução e deploy destinados à Vercel.

## Configuração local

1. Crie um projeto/banco de teste no Neon, sem dados de produção.
2. Copie `.env.example` para `.env.local`; preencha `DATABASE_URL` e as três variáveis `BOOTSTRAP_ADMIN_*` com credenciais temporárias.
3. Execute:

   ```powershell
   npm install
   npm run db:migrate
   npm run db:seed
   npm run dev
   ```

4. Entre com a Fibra e senha inicial do Admin; o primeiro acesso exige uma senha nova (mínimo de quatro caracteres).

Para produção de teste na Vercel, configure essas quatro variáveis no projeto Vercel. O script `vercel-build` aplica migrações e inicializa as dez unidades fixas e o primeiro Admin se ainda não existir.

## Publicar no GitHub

Execute `github.bat` nesta pasta para preparar o Git e enviar o conteúdo para `https://github.com/piveta10/KANBAN`, na branch `main`. O repositório é público: o script lista os arquivos, bloqueia arquivos `.env*` (exceto `.env.example`) e exige confirmação antes de criar o commit e fazer push. Não coloque credenciais reais no código nem em arquivos versionados.

## Comandos

```powershell
npm run dev
npm run db:generate
npm run db:migrate
npm run db:seed
npm run test
npm run lint
npm run typecheck
npm run build
```

`db:generate` gera uma nova migração após mudança de `src/lib/schema.ts`. Revise a SQL gerada antes de aplicá-la. Dados e credenciais da versão oficial não devem ser importados para este banco de teste.

## Regras de dados

- São criadas apenas `Unidade 1` a `Unidade 10`; a frota inicia vazia. O Admin cadastra VTRs, combustível (gasolina ou diesel S10) e limite de abastecimento (100 ou 200 km).
- O Admin pode vincular um motorista a várias unidades; estagiários permanecem vinculados a uma unidade. O motorista vê as VTRs de todas as unidades atribuídas.
- A conta Admin também pode registrar revisões e abastecimentos em VTRs de qualquer unidade, sem perder as funções administrativas; o lançamento fica em nome da conta autenticada.
- Existe um único Admin mestre. Em bancos já usados, a migração marca como mestre o Admin mais antigo; em instalações novas, o Admin criado pelo bootstrap é o mestre. Só ele pode conceder ou retirar o perfil Admin. No painel, o mestre pode ajustar o próprio nome e Fibra, mas não pode alterar sua função, redefinir a própria senha nem desativar a conta; a senha é alterada em Meu perfil.
- O painel Admin mantém os indicadores gerais visíveis e separa usuários, frota e históricos em submenus. As listas de pessoas e VTRs oferecem busca e paginação de 25 itens; cadastros são editados ao selecionar uma linha.
- O limite da VTR alerta para abastecer quando a leitura atingir a distância desde o último abastecimento. A primeira leitura de abastecimento não inventa distância nem média.
- Revisões e abastecimentos geram lançamentos separados e imutáveis no histórico; os textos WhatsApp são preservados no lançamento para recriação sem novo registro.
- A revisão inclui quantidade inteira de cones (zero ou mais); esse número é gravado no registro, no histórico e na mensagem pronta do WhatsApp.
- Consulte `docs/PORTABILIDADE.md` para regras, estrutura de dados, variáveis e adaptação futura a PHP 8/MySQL.
