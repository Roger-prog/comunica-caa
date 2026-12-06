-- INSERT ... RETURNING checks SELECT policies before a STABLE function can see
-- the new row. Compare ownership on the row itself and keep the existing
-- co-guardian rule. No account gains access to additional patients.
begin;
set local lock_timeout = '5s';
alter policy criancas_select_own on public.criancas using (
  (usuario_id = (select auth.uid()) and comunica_react_private.has_role('responsavel'))
  or comunica_links_private.can_view_child_as_guardian(id)
);
commit;
