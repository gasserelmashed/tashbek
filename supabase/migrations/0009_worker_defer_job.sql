-- Put a claimed job back in the queue without spending one of its 3 attempts.
-- Used when the AI provider's rate limit (e.g. the AI Gateway free tier) is the only reason the job stopped;
-- results already written are kept, so the next run carries on where this one left off.
create or replace function public.worker_defer_job(p_id bigint, p_seconds integer, p_note text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.is_worker() then raise exception 'forbidden'; end if;
  update public.job_queue
     set status = 'queued',
         attempts = greatest(attempts - 1, 0),
         run_after = now() + make_interval(secs => greatest(p_seconds, 30)),
         last_error = p_note
   where id = p_id and status = 'running';
end $$;
