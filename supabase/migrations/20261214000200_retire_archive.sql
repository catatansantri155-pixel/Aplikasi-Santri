-- Preserve historical rows for operator-led rotation. No client access.
revoke all privileges on table public.arsip_kredensial from public, anon, authenticated, service_role;
revoke insert (profile_id, nama, email, sandi, peran) on public.arsip_kredensial from authenticated;
comment on table public.arsip_kredensial is 'Retired. Operator access only pending password rotation.';
notify pgrst, 'reload schema';
