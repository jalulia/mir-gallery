-- Trigger functions are never called through the API. Postgres gives EXECUTE to everyone by default, and the
-- security advisor flags the three that run with their owner's rights. Triggers keep firing: the privilege is
-- checked when a trigger is created, not when it runs.
revoke execute on function public.launch_figures_guard(), public.launch_media_guard(), public.launch_provision_editor(),
  public.launch_documents_guard(), public.launch_no_change() from public, anon, authenticated;
