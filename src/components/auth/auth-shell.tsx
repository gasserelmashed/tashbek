import { Card } from "../ui/card";
import { LogoMark } from "../brand/logo";

export function AuthShell({ title, description, children, aside }: { title: string; description?: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mx-auto grid max-w-5xl gap-8 px-4 sm:px-6 lg:grid-cols-[1fr_minmax(0,26rem)]">
      <div className="order-2 lg:order-1">{aside}</div>
      <Card className="order-1 p-6 sm:p-8 lg:order-2">
        <LogoMark className="mb-4 size-10" />
        <h1 className="text-2xl font-bold">{title}</h1>
        {description ? <p className="mt-1 text-muted">{description}</p> : null}
        <div className="mt-6">{children}</div>
      </Card>
    </div>
  );
}
