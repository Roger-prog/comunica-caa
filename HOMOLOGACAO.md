# Comunica CAA 2 em homologação

A branch feat/comunica-caa-2 está em desenvolvimento. Mantenha a produção em main. Não importe contas, arquivos ou históricos reais.

## Preparar o ambiente

1. Crie um projeto Supabase separado, com Storage e Auth próprios. Revise as migrações existentes e aplique em ordem as que faltarem. A 021 protege o Modo Comunicação, a 022 registra dispositivos e revogação, a 023 amplia a capacidade das configurações, a 024 corrige a criação de perfis de criança após a 011, a 025 cria o perfil pessoal privado e a 026 habilita as pranchas profissionais. Verifique permissões de gatilhos em auth.users, políticas RLS e acesso negado entre duas contas fictícias. Desative login anônimo preservando contas antigas para revisão.
2. Na Vercel, selecione apenas Preview e a branch de desenvolvimento. Configure VITE_SUPABASE_URL e VITE_SUPABASE_PUBLISHABLE_KEY do projeto isolado. Cadastre as URLs de retorno do Google, confirmação e recuperação no ambiente correspondente. Verifique também fotos e redirecionamentos.
3. No servidor, configure SUPABASE_SECRET_KEY ou SUPABASE_SERVICE_ROLE_KEY do mesmo projeto, COMMUNICATION_MODE_SECRET aleatório com pelo menos 32 caracteres, RESEND_API_KEY e COMMUNICATION_MODE_FROM de remetente verificado. Nunca exponha esses valores no cliente. Use Node 24.15 ou superior da série 24. Valide entrega, expiração, limites e uso único com caixa de teste controlada. A senha do modo é independente. A recuperação requer rede.
4. Execute npm ci, npm run lint e npm run check. Use o ambiente da Vercel para validar as funções. O servidor Vite isolado não reproduz toda a infraestrutura.
5. Para inspeção local sem conta real, gere o build com VITE_SUPABASE_URL=https://isolated.invalid e VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_isolated. Instale Chrome, curl e os auxiliares com npm install --no-save --package-lock=false playwright-core axe-core. Rode node scripts/check-board.cjs para capturas e verificações ou acrescente --inspect-board para explorar a prancha com respostas sintéticas restritas ao navegador de teste. Feche a aba ao terminar. Não use credenciais reais. Os pictogramas públicos dependem da disponibilidade do ARASAAC.

## Validar a continuidade

Após a primeira abertura e instalação do cache, desligue a rede. Verifique seleção, fala local e reabertura. No compartilhado, confira que a reabertura não mostra dados privados. No pessoal, autorize e atualize a cópia do perfil, teste credencial errada e correta, revogue em outro aparelho e reconecte. Teste também troca de conta, expiração, duas abas e perda de armazenamento. A cópia local cobre um perfil por vez. A revogação remota exige reconexão. Uma instalação nova ou com armazenamento apagado precisa de rede. A fala depende dos recursos de áudio presentes.

Confirme vínculos, relatórios, ajustes antigos, imagens, LIBRAS, teclado, acionador e leitor de tela em dispositivos reais. Revise termos dos pictogramas e a adequação linguística com profissionais e usuários. Registre regressões antes de liberar.

## Publicação e retorno

Confirme no painel Vercel domínio, deployment ativo, branch e SHA. Compare com o GitHub e registre o identificador para retorno. Após homologação entregue o endereço do preview e aguarde aprovação explícita. Antes da mudança, faça backup separado de banco e Storage e ensaie a restauração. Revise compatibilidade de clientes antigos com as políticas novas. Gere o build com variáveis do destino e confira novamente o domínio e o SHA após a troca.

Em falha, interrompa a promoção e restaure o deployment anterior compatível. Se necessário publique uma correção do service worker que substitua o cache antigo sem apagar cópias pessoais. A troca do frontend não reverte SQL. Preserve registros recentes, prefira migração corretiva revisada e restaure backups em ambiente separado para conciliação. Teste acesso e comunicação antes de reabrir.
