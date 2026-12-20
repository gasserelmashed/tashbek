"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { BarChart3, CalendarDays, ImagePlus, Link2, Lock, Globe, X } from "lucide-react";
import { cn } from "@/lib/cn";
import { KindIcon } from "./kind-icon";
import { GuidedFields } from "./guided-fields";
import { templateFor, type Details } from "@/lib/post-templates";
import { browserClient } from "@/lib/supabase/browser";
import { createPost, type PostState } from "@/lib/actions/social";
import { POST_KINDS_BY_ACTOR, actorName, type Identity, type PostKind } from "@/lib/social";
import { Avatar } from "./avatar";
import { Button } from "../ui/button";

type Option = { value: string; label: string };

function identityValue(i: Identity) {
  return i.actor_kind === "company" ? `company:${i.company_id}` : i.actor_kind === "organization" ? `organization:${i.organization_id}` : i.actor_kind;
}

/** Downscale a phone photo so it fits the 2 MB limit and loads fast in the feed. */
async function shrink(file: File): Promise<Blob> {
  if (file.size < 900_000 || typeof createImageBitmap === "undefined") return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return await new Promise<Blob>((res) => canvas.toBlob((b) => res(b ?? file), "image/webp", 0.85));
}

export function Composer({ locale, uid, identities, roles, opportunities, sectors, defaultSector, compact = false }: {
  locale: string; uid: string; identities: Identity[]; roles: Record<string, Option[]>; opportunities: Option[];
  sectors: Option[]; defaultSector?: string; compact?: boolean;
}) {
  const t = useTranslations("social");
  const te = useTranslations("social.errors");
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [state, action, pending] = useActionState<PostState, FormData>(createPost, null);
  const [open, setOpen] = useState(!compact);
  const [identity, setIdentity] = useState(identities[0] ? identityValue(identities[0]) : "");
  const current = identities.find((i) => identityValue(i) === identity) ?? identities[0];
  // Only what this account may post, and only into its own communities (the database enforces both).
  const kinds = useMemo<readonly PostKind[]>(() => (current ? current.kinds ?? POST_KINDS_BY_ACTOR[current.actor_kind] : []), [current]);
  const allowedSectors = current?.sectors;
  const sectorOptions = useMemo(() => (allowedSectors ? sectors.filter((s) => allowedSectors.includes(s.value)) : sectors), [allowedSectors, sectors]);
  const [body, setBody] = useState("");
  const [poll, setPoll] = useState<string[] | null>(null);
  const [showLink, setShowLink] = useState(false);
  const [pickedRaw, setPicked] = useState<string[]>(defaultSector ? [defaultSector] : []);
  const picked = pickedRaw.filter((s) => sectorOptions.some((o) => o.value === s));
  const [image, setImage] = useState<{ path: string; url: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [visibility, setVisibility] = useState<"public" | "members">("public");

  const [kindRaw, setKind] = useState<PostKind>("update");
  const kind: PostKind = kinds.includes(kindRaw) ? kindRaw : kinds[0] ?? "update";
  // Guided answers belong to one identity and one kind; switching either starts them fresh.
  const detailsKey = `${identity}:${kind}`;
  const [detailsState, setDetailsState] = useState<{ key: string; value: Details }>({ key: detailsKey, value: {} });
  const details = detailsState.key === detailsKey ? detailsState.value : {};
  const setDetails = (value: Details) => setDetailsState({ key: detailsKey, value });

  // Clear the form once a post goes through (state is new each time the action returns).
  const [handled, setHandled] = useState<PostState>(null);
  if (state !== handled) {
    setHandled(state);
    if (state?.ok) {
      setBody(""); setPoll(null); setImage(null); setShowLink(false); setKind(kinds[0] ?? "update"); setDetailsState({ key: "", value: {} });
      setPicked(defaultSector ? [defaultSector] : []);
      if (compact && !state.held) setOpen(false);
    }
  }
  useEffect(() => {
    if (state?.ok) {
      formRef.current?.reset();
      router.refresh();
    }
  }, [state, router]);

  if (!current) return null;
  const name = actorName(current.card, (k) => t(k.replace("social.", "") as "team_name"));
  const companyRoles = current.actor_kind === "company" && current.company_id ? roles[current.company_id] ?? [] : [];

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) { setUploadError(te("image_type")); return; }
    setUploading(true);
    try {
      const blob = await shrink(file);
      if (blob.size > 2_000_000) { setUploadError(te("image_size")); return; }
      const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
      const path = `${uid}/${crypto.randomUUID()}.${ext}`;
      const supabase = browserClient();
      const { error } = await supabase.storage.from("post-images").upload(path, blob, { contentType: blob.type || file.type, upsert: false });
      if (error) { setUploadError(te("image_upload")); return; }
      setImage({ path, url: supabase.storage.from("post-images").getPublicUrl(path).data.publicUrl });
    } finally {
      setUploading(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className="flex w-full items-center gap-3 rounded-[var(--radius-card)] border border-line bg-surface p-3 text-start hover:border-primary/40">
        <Avatar actor={current.card} name={name} size={40} />
        <span className="flex-1 rounded-full border border-line bg-bg px-4 py-2 text-sm text-muted">{t("composer.prompt")}</span>
      </button>
    );
  }

  const left = 3000 - body.length;
  const template = templateFor(current.actor_kind, kind);
  const ownKey = `templates.${current.actor_kind}.${kind}.placeholder`;
  const placeholder = template && t.has(ownKey as never) ? t(ownKey as never) : t(`composer.placeholder.${kind}`);
  const kindLabel = (k: PostKind) => (t.has(`kind_as.${current.actor_kind}.${k}` as never) ? t(`kind_as.${current.actor_kind}.${k}` as never) : t(`kind.${k}`));
  return (
    <form ref={formRef} action={action} className="space-y-3 rounded-[var(--radius-card)] border border-line bg-surface p-3.5" aria-label={t("composer.label")}>
      <input type="hidden" name="locale" value={locale} />
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="image_path" value={image?.path ?? ""} />
      <input type="hidden" name="visibility" value={visibility} />
      <input type="hidden" name="details" value={JSON.stringify(details)} />
      {picked.map((s) => <input key={s} type="hidden" name="sectors" value={s} />)}

      <div className="flex items-center gap-3">
        <Avatar actor={current.card} name={name} size={40} />
        {identities.length > 1 ? (
          <label className="flex min-w-0 flex-1 flex-col text-xs text-muted">
            {t("composer.posting_as")}
            <select name="identity" value={identity} onChange={(e) => setIdentity(e.target.value)}
              className="min-h-10 rounded-lg border border-line bg-surface px-2 text-sm font-semibold text-ink">
              {identities.map((i) => (
                <option key={identityValue(i)} value={identityValue(i)}>
                  {actorName(i.card, (k) => t(k.replace("social.", "") as "team_name"))} · {t(`actor_kind.${i.actor_kind}`)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <div className="min-w-0 flex-1">
            <input type="hidden" name="identity" value={identity} />
            <p className="truncate font-bold">{name}</p>
            <p className="text-xs text-muted">{t(`actor_kind.${current.actor_kind}`)}</p>
          </div>
        )}
        <button type="button" onClick={() => setVisibility(visibility === "public" ? "members" : "public")}
          className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line px-3 text-xs font-semibold text-muted hover:bg-bg"
          aria-label={t("composer.visibility_toggle", { current: t(`visibility.${visibility}`) })}>
          {visibility === "public" ? <Globe className="size-3.5" aria-hidden="true" /> : <Lock className="size-3.5" aria-hidden="true" />}
          {t(`visibility.${visibility}`)}
        </button>
      </div>

      <fieldset>
        <legend className="sr-only">{t("composer.kind")}</legend>
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {kinds.map((k) => (
            <label key={k} className={cn("inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1 rounded-full border px-3 text-sm",
              kind === k ? "border-primary bg-primary-soft font-semibold text-primary-strong" : "border-line text-ink hover:bg-bg")}>
              <input type="radio" className="sr-only" checked={kind === k} onChange={() => setKind(k)} />
              <KindIcon kind={k} />{kindLabel(k)}
            </label>
          ))}
        </div>
      </fieldset>

      {template ? <GuidedFields actor={current.actor_kind} kind={kind} template={template} value={details} onChange={setDetails}
        missing={state?.message === "social.errors.details_required" ? state.field : undefined} /> : null}

      <label className="block">
        <span className="sr-only">{t("composer.body")}</span>
        <textarea name="body" required maxLength={3000} rows={compact ? 3 : 4} value={body} onChange={(e) => setBody(e.target.value)}
          placeholder={placeholder} className="w-full resize-y rounded-xl border border-line bg-surface px-3 py-2.5 text-base leading-relaxed" />
      </label>
      {left < 300 ? <p className={cn("text-end text-xs", left < 0 ? "text-danger" : "text-muted")}>{t("composer.chars_left", { count: left })}</p> : null}

      {kind === "hiring" ? (
        companyRoles.length ? (
          <label className="block text-sm font-semibold">{t("composer.role")}
            <select name="role_id" className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal">
              <option value="">{t("composer.role_none")}</option>
              {companyRoles.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
            </select>
          </label>
        ) : <p className="text-sm text-muted">{t.rich("composer.role_hint", { link: (x) => <a className="font-semibold text-primary underline" href={`/${locale}/settings/company/roles/new`}>{x}</a> })}</p>
      ) : null}

      {kind === "opportunity" ? (
        <label className="block text-sm font-semibold">{t("composer.opportunity")}
          <select name="opportunity_id" required className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal">
            <option value="">{t("composer.opportunity_pick")}</option>
            {opportunities.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
      ) : null}

      {kind === "event" ? (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-semibold"><span className="inline-flex items-center gap-1"><CalendarDays className="size-4" aria-hidden="true" />{t("composer.event_at")}</span>
            <input type="datetime-local" name="event_at" required className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal" />
          </label>
          <label className="block text-sm font-semibold">{t("composer.event_place")}
            <input name="event_place" maxLength={200} placeholder={t("composer.event_place_hint")} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-2 font-normal" />
          </label>
        </div>
      ) : null}

      {poll ? (
        <fieldset className="space-y-2 rounded-xl border border-line p-3">
          <legend className="px-1 text-sm font-semibold">{t("composer.poll")}</legend>
          {poll.map((p, i) => (
            <div key={i} className="flex items-center gap-2">
              <input name={`poll_${i}`} value={p} maxLength={80} required={i < 2} onChange={(e) => setPoll(poll.map((x, j) => (j === i ? e.target.value : x)))}
                placeholder={t("composer.poll_option", { n: i + 1 })} aria-label={t("composer.poll_option", { n: i + 1 })}
                className="min-h-10 flex-1 rounded-lg border border-line bg-surface px-3 text-sm" />
              {i >= 2 ? <button type="button" onClick={() => setPoll(poll.filter((_, j) => j !== i))} className="grid size-9 place-items-center rounded-full hover:bg-bg" aria-label={t("composer.poll_remove")}><X className="size-4" aria-hidden="true" /></button> : null}
            </div>
          ))}
          <div className="flex gap-2">
            {poll.length < 4 ? <Button size="sm" variant="secondary" onClick={() => setPoll([...poll, ""])}>{t("composer.poll_add")}</Button> : null}
            <Button size="sm" variant="ghost" onClick={() => setPoll(null)}>{t("composer.poll_cancel")}</Button>
          </div>
        </fieldset>
      ) : null}

      {showLink ? (
        <label className="block text-sm font-semibold">{t("composer.link")}
          <input type="url" name="link_url" dir="ltr" placeholder="https://" maxLength={500} className="mt-1 min-h-11 w-full rounded-lg border border-line bg-surface px-3 font-normal" />
        </label>
      ) : null}

      {image ? (
        <div className="relative">
          {/* eslint-disable-next-line @next/next/no-img-element -- local preview of the upload */}
          <img src={image.url} alt="" className="max-h-72 w-full rounded-xl border border-line object-contain" />
          <button type="button" onClick={() => setImage(null)} className="absolute end-2 top-2 grid size-9 place-items-center rounded-full bg-ink/70 text-white" aria-label={t("composer.image_remove")}><X className="size-4" aria-hidden="true" /></button>
        </div>
      ) : null}
      {uploadError ? <p role="alert" className="text-sm text-danger">{uploadError}</p> : null}

      <fieldset>
        <legend className="mb-1 text-xs font-semibold text-muted">{allowedSectors ? t("composer.sectors_own") : t("composer.sectors")}</legend>
        {allowedSectors && !sectorOptions.length ? <p className="text-xs text-muted">{t("composer.sectors_none")}</p> : null}
        <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {sectorOptions.map((s) => {
            const on = picked.includes(s.value);
            return (
              <button key={s.value} type="button" aria-pressed={on} disabled={!on && picked.length >= 3}
                onClick={() => setPicked(on ? picked.filter((x) => x !== s.value) : [...picked, s.value])}
                className={cn("min-h-8 shrink-0 rounded-full border px-2.5 text-xs disabled:opacity-40", on ? "border-primary bg-primary-soft font-semibold text-primary-strong" : "border-line text-muted hover:bg-bg")}>
                {s.label}
              </button>
            );
          })}
        </div>
      </fieldset>

      <div className="flex flex-wrap items-center gap-1 border-t border-line pt-3">
        <label className={cn("inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-full px-3 text-sm text-muted hover:bg-bg hover:text-ink", uploading && "opacity-60")}>
          <ImagePlus className="size-5" aria-hidden="true" />{uploading ? t("composer.uploading") : t("composer.image")}
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={uploading} onChange={(e) => upload(e.target.files?.[0])} />
        </label>
        {!poll ? <button type="button" onClick={() => setPoll(["", ""])} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm text-muted hover:bg-bg hover:text-ink"><BarChart3 className="size-5" aria-hidden="true" />{t("composer.poll")}</button> : null}
        {!showLink ? <button type="button" onClick={() => setShowLink(true)} className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-3 text-sm text-muted hover:bg-bg hover:text-ink"><Link2 className="size-5" aria-hidden="true" />{t("composer.link")}</button> : null}
        <div className="ms-auto flex items-center gap-2">
          {compact ? <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>{t("cancel")}</Button> : null}
          <Button type="submit" disabled={pending || uploading || !body.trim() || left < 0}>{pending ? t("composer.posting") : t("composer.post")}</Button>
        </div>
      </div>
      {state?.message ? <p role="alert" className="text-sm text-danger">{t(state.message.replace(/^social\./, "") as "errors.generic")}</p> : null}
      {state?.ok && state.held ? <p role="status" className="rounded-lg bg-bg px-3 py-2 text-sm text-ink">{t("composer.held")}</p> : null}
      {state?.ok && !state.held ? <p role="status" className="sr-only">{t("composer.posted")}</p> : null}
      {current.review_first && !state?.ok ? <p className="text-xs text-muted">{t("composer.review_first")}</p> : null}
    </form>
  );
}
