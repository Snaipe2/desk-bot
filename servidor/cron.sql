create extension if not exists pg_cron;
create extension if not exists pg_net;
do $$ begin if not exists(select 1 from vault.secrets where name='desk_cron') then perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'desk_cron'); end if; end $$;
select cron.schedule('desk-robo','* * * * *',$c$select net.http_post(url:='https://whwrbaveqqgjnocasiex.supabase.co/functions/v1/desk', headers:=jsonb_build_object('content-type','application/json','x-desk-cron',(select decrypted_secret from vault.decrypted_secrets where name='desk_cron')), body:='{"a":"ciclo"}'::jsonb, timeout_milliseconds:=100000) from public.desk_nuvem where conta is not null$c$);
select cron.schedule('desk-limpa','17 4 * * *',$c$delete from cron.job_run_details where end_time < now()-interval '2 days'; delete from public.desk_sessao where visto < now()-interval '30 days'; delete from public.desk_cmd where criado < now()-interval '30 days'$c$);
