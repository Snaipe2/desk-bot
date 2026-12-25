create extension if not exists pg_cron;
select cron.schedule('desk-limpa','17 4 * * *',$c$delete from cron.job_run_details where end_time < now()-interval '2 days'; delete from public.desk_sessao where visto < now()-interval '30 days'; delete from public.desk_cmd where criado < now()-interval '30 days'$c$);
