# Finanças

Controle financeiro pessoal (web + celular), com login por e-mail e senha e dados sincronizados pelo Supabase.

Sem as variáveis do Supabase, o app abre em **modo demonstração** (dados só no navegador).

## Rodar localmente

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # testes da lógica financeira
```

## 1. Supabase (banco + login)

1. Crie um projeto em https://supabase.com (região recomendada: São Paulo / `sa-east-1`).
2. **SQL Editor › New query**: cole o conteúdo de `supabase/schema.sql` e clique em **Run**.
3. **Project Settings › API**: copie a **Project URL** e a chave **anon / publishable**.
4. Crie `.env.local` (copie de `.env.example`) com:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=...
   ```

## 2. Login (e-mail e senha)

O app usa a autenticação padrão do Supabase: criar conta, entrar e "esqueci minha senha".

No Supabase, em **Authentication › URL Configuration**:
- **Site URL**: a URL da Vercel (ex.: `https://financas-xyz.vercel.app`)
- **Redirect URLs**: adicione `https://financas-xyz.vercel.app/**` e `http://localhost:5173/**`

Esses endereços são usados nos links de confirmação de e-mail e de recuperação de senha.

Por padrão o Supabase exige confirmar o e-mail antes do primeiro login (**Authentication › Sign In / Providers › Email › Confirm email**).
O servidor de e-mail gratuito do Supabase envia poucos e-mails por hora; para uso pessoal é suficiente.
Se preferir entrar direto sem confirmar, desative essa opção.

## 3. Publicar na Vercel

1. Suba esta pasta para um repositório no GitHub e importe em https://vercel.com/new
   (ou use `npx vercel` nesta pasta).
2. Framework: **Vite** (detectado automaticamente). Build: `npm run build`, saída: `dist`.
3. Em **Settings › Environment Variables**, adicione `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY`.
4. Faça o deploy e coloque a URL final no passo 2 acima (Site URL e Redirect URLs).

## 4. Adicionar à tela de início do celular

- **iPhone (Safari)**: abra o link › botão Compartilhar › **Adicionar à Tela de Início**.
- **Android (Chrome)**: abra o link › menu ⋮ › **Adicionar à tela inicial**.

O app abre em tela cheia, com ícone próprio. Segurando o ícone no Android aparecem os atalhos "Nova despesa" e "Nova receita".

## Funcionalidades

- **Lançamentos**: despesas, receitas, transferências e despesas de cartão; fixas (diária, semanal, quinzenal, mensal, anual) e parceladas; editar/excluir "só este" ou "este e os próximos"; pago/pendente; favoritos (atalhos no botão +); lembretes; ignorar transação; anexos; observações; moeda estrangeira com cotação.
- **Transações**: lista por dia, busca, filtros (tipo, situação, conta, cartão, categoria, tag), calendário do mês, seleção múltipla (pagar, editar, excluir em massa), exportar CSV.
- **Contas**: criar, editar, arquivar, desarquivar, excluir; conta favorita; somar ou não no saldo geral; ajustar saldo; saldo previsto; várias moedas.
- **Cartões de crédito**: limite e disponível, fechamento e vencimento, cartão padrão, conta de pagamento; fatura por mês (aberta, fechada, vencida, paga); pagar total, parcial ou adiantado; reabrir fatura; estorno; antecipar parcelas.
- **Planejamento**: limite mensal por categoria/subcategoria (só no mês ou todos os meses), limite geral, "categorias restantes", alertas de limite, copiar mês anterior, sugestão pela média.
- **Objetivos**: metas com prazo, depósitos e retiradas, histórico e quanto guardar por mês.
- **Relatórios**: despesas e receitas por categoria (com detalhamento de subcategorias), entradas x saídas, evolução do saldo, por tag e por cartão; filtro por período e conta.
- **Categorias e subcategorias** (criar, editar, arquivar, excluir, mover lançamentos) e **tags**.
- **Configurações**: moeda principal, cotações, modo viagem, tela inicial personalizável, notificações do navegador, importar OFX/CSV, exportar CSV, backup e restauração em JSON, apagar dados.
- Ocultar valores (ícone de olho), atalho de teclado **N** para novo lançamento.

Fora do escopo (dependem de serviços pagos ou de terceiros): Open Finance, IA no WhatsApp e leitura de SMS/notificações bancárias.
