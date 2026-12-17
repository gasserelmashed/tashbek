import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/cn";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 rounded-full font-semibold transition-[background-color,border-color,color,transform] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:active:scale-100 min-h-11 px-5 text-sm",
  {
    variants: {
      variant: {
        primary: "bg-primary text-white hover:bg-primary-strong",
        secondary: "border border-line bg-surface text-ink hover:border-ink",
        ghost: "text-ink hover:bg-primary-soft",
        danger: "bg-danger text-white hover:opacity-90",
        link: "min-h-0 px-0 text-primary underline underline-offset-4 hover:decoration-2 active:scale-100",
        // On the black night background: a white fill with ink text, and an outlined light button.
        spark: "bg-spark text-ink hover:bg-spark-strong",
        inverse: "border border-white/30 text-white hover:bg-white/10",
      },
      size: { sm: "min-h-10 px-4 text-sm", md: "", lg: "min-h-12 px-7 text-base" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
