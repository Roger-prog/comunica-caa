# Digo — publicar a versão final na Vercel

## 1. Reutilizar o projeto existente

Use o repositório e o projeto Vercel que já atendem o Digo. Extraia o ZIP e substitua o código-fonte na branch de atualização (a raiz da aplicação é a pasta `comunica-caa`, que contém `package.json`). Não apague o histórico Git, o projeto Vercel, as variáveis de ambiente existentes ou o banco Supabase. Preserve o domínio atual; faça backup do banco e do Storage antes de alterações.

Esta distribuição não possui credenciais reais e não publica automaticamente. O acesso de demonstração foi removido do código. O login, o cadastro, o Google e a recuperação utilizam o cliente Supabase do projeto configurado. A pequena ilustração interativa da página pública não autentica nem acessa dados de usuários.

## 2. Variáveis do ambiente de destino

Mantenha as variáveis já cadastradas no projeto Vercel. Caso faltem, use **Settings → Environment Variables** e os valores do mesmo projeto Supabase. Os nomes estão em `.env.example`.

| Variável | Valor |
| --- | --- |
| VITE_SUPABASE_URL | Project URL HTTPS do Supabase, no formato https://SEU_PROJETO.supabase.co |
| VITE_SUPABASE_PUBLISHABLE_KEY | Chave pública publishable do mesmo Supabase; alternativa legada VITE_SUPABASE_ANON_KEY |
| SUPABASE_SECRET_KEY | Chave privada secret do mesmo projeto, somente no servidor; alternativa legada SUPABASE_SERVICE_ROLE_KEY |
| COMMUNICATION_MODE_SECRET | Segredo exclusivo da funcionalidade de senha do modo comunicação, pelo menos 32 caracteres; preserve o existente |
| RESEND_API_KEY | Chave do serviço de recuperação da senha de comunicação por e-mail, se utilizado |
| COMMUNICATION_MODE_FROM | Remetente verificado do mesmo serviço |

Nunca coloque as três últimas variáveis ou a chave privada do Supabase em variáveis VITE_, no frontend, em um ZIP ou em um commit. Em desenvolvimento local, use `.env.local` não versionado. O preflight de publicação valida a presença e o formato da URL, da chave pública e da chave do servidor; ele não comprova a conexão com o banco real. A funcionalidade de modo comunicação e sua recuperação também dependem das variáveis específicas indicadas.

## 3. Banco e autenticação

- Use o Supabase existente. Não reinicie o banco. Confira as migrações já aplicadas e aplique apenas as pendentes de `supabase/migrations/` em ordem, primeiro em homologação isolada e após backup.
- Configure em Supabase Authentication → URL Configuration o endereço público correto e os redirecionamentos de e-mail, login Google e redefinição de senha (incluindo `/auth/callback`). Preserve rotas e domínios já cadastrados.
- Use ambiente Preview separado do banco de produção. O projeto contém proteção contra a URL de produção conhecida em Preview. Consulte HOMOLOGACAO.md.
- Habilite e teste o provedor Google e a entrega dos e-mails de autenticação, se utilizados.

## 4. Compilar e publicar

Node 24 (>= 24.15, < 25).

```bash
npm ci
npm run check
npm run preflight:publish
npm run build:publish
```

No projeto Vercel: preset Vite, comando `npm run build:publish`, diretório de saída `dist`, e Root Directory apontando para a pasta que contém `package.json`. As rotas e as funções `api/` estão incluídas. O build da Vercel e o build de publicação também recusam variáveis Supabase ausentes/inválidas, inclusive chaves privadas com prefixo VITE_. Não contorne essa verificação.

Use uma integração Git ou envio do código-fonte à Vercel (não basta enviar apenas a pasta dist a um host estático: as APIs de fotos, ARASAAC e modo comunicação precisam das funções).

## 5. Checklist de aceitação

- [ ] Login, cadastro, confirmação de e-mail, recuperação e Google em ambiente de teste real.
- [ ] Perfis de responsável e profissional, acesso à prancha, fala e histórico gravado.
- [ ] Categorias, menu de outras áreas, favoritos, Ops e personalização.
- [ ] Fotos privadas, segurança das tabelas/Storage, modo comunicação e recuperação.
- [ ] Offline em aparelho autorizado, reconexão e troca de conta.
- [ ] Usuários e profissionais revisam as novas imagens. As composições ARASAAC seguem CC BY-NC-SA 4.0; verifique permissões de uso antes de distribuir comercialmente.
- [ ] Após homologar, promover o deployment na Vercel, mantendo o domínio original e a opção de rollback.

A versão foi testada localmente com respostas sintéticas isoladas e testes de segurança do banco. Não foi verificada com o banco real ou publicada.
