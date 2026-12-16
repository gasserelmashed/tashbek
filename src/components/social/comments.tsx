"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { addComment, updatePost, type CommentState, type PostState } from "@/lib/actions/social";
import { actorName, type Identity } from "@/lib/social";
import { Button } from "../ui/button";
import { Avatar } from "./avatar";

function identityValue(i: Identity) {
  return i.actor_kind === "company" ? `company:${i.company_id}` : i.actor_kind === "organization" ? `organization:${i.organization_id}` : i.actor_kind;
}

/** Write a comment, as yourself or as one of your identities. */
export function CommentForm({ locale, postId, identities, myName }: { locale: string; postId: string; identities: Identity[]; myName: string }) {
  const t = useTranslations("social");
  const [state, action, pending] = useActionState<CommentState, FormData>(addComment, null);
  const ref = useRef<HTMLFormElement>(null);
  const [identity, setIdentity] = useState("");
  const current = identities.find((i) => identityValue(i) === identity);
  useEffect(() => { if (state?.ok) ref.current?.reset(); }, [state]);
  const tn = (k: string) => t(k.replace("social.", "") as "team_name");
  return (
    <form ref={ref} action={action} className="flex gap-3">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="post_id" value={postId} />
      <Avatar actor={current?.card ?? { kind: "member", id: myName, name: myName }} name={current ? actorName(current.card, tn) : myName} size={36} />
      <div className="flex-1 space-y-2">
        <label className="block">
          <span className="sr-only">{t("comment_label")}</span>
          <textarea name="body" required maxLength={1500} rows={2} placeholder={t("comment_placeholder")}
            className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm" />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          {identities.length ? (
            <label className="text-xs text-muted">
              <span className="me-1">{t("comment_as")}</span>
              <select name="identity" value={identity} onChange={(e) => setIdentity(e.target.value)} className="min-h-9 rounded-lg border border-line bg-surface px-2 text-sm text-ink">
                <option value="">{t("comment_as_me")}</option>
                {identities.map((i) => <option key={identityValue(i)} value={identityValue(i)}>{actorName(i.card, tn)}</option>)}
              </select>
            </label>
          ) : null}
          <Button type="submit" size="sm" className="ms-auto" disabled={pending}>{t("comment_send")}</Button>
        </div>
        {state?.message ? <p role="alert" className="text-xs text-danger">{t(state.message.replace(/^social\./, "") as "errors.generic")}</p> : null}
      </div>
    </form>
  );
}

/** Change a post's text or link. Kind, identity and poll stay as they were. */
export function EditPostForm({ locale, id, body, link }: { locale: string; id: string; body: string; link: string | null }) {
  const t = useTranslations("social");
  const router = useRouter();
  const [state, action, pending] = useActionState<PostState, FormData>(updatePost, null);
  useEffect(() => { if (state?.ok) router.push(`/${locale}/posts/${id}`); }, [state, router, locale, id]);
  return (
    <form action={action} className="space-y-3 rounded-[var(--radius-card)] border border-primary/40 bg-surface p-4">
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="id" value={id} />
      <label className="block text-sm font-semibold">{t("edit_post")}
        <textarea name="body" required maxLength={3000} rows={6} defaultValue={body} className="mt-1 w-full rounded-xl border border-line bg-surface px-3 py-2 font-normal" />
      </label>
      <label className="block text-sm font-semibold">{t("composer.link")}
        <input type="url" name="link_url" dir="ltr" defaultValue={link ?? ""} maxLength={500} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" />
      </label>
      {state?.message ? <p role="alert" className="text-sm text-danger">{t(state.message.replace(/^social\./, "") as "errors.generic")}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" disabled={pending}>{t("save")}</Button>
        <a href={`/${locale}/posts/${id}`} className="inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold hover:bg-bg">{t("cancel")}</a>
      </div>
    </form>
  );
}
