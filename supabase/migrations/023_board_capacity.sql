begin;
set local lock_timeout='5s';
alter table public.caa_board_settings add constraint caa_board_settings_v2_size
 check (jsonb_typeof(settings)='object' and octet_length(settings::text)<=262144) not valid;
alter table public.caa_board_settings validate constraint caa_board_settings_v2_size;
alter table public.caa_board_settings drop constraint caa_board_settings_settings_check;
commit;
