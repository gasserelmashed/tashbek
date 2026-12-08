-- Deleting an account must not be blocked by its messages or accepted intros.
alter table public.messages drop constraint messages_sender_id_fkey,
  add constraint messages_sender_id_fkey foreign key (sender_id) references public.profiles (id) on delete cascade;
alter table public.conversations drop constraint conversations_intro_request_id_fkey,
  add constraint conversations_intro_request_id_fkey foreign key (intro_request_id) references public.intro_requests (id) on delete cascade;
