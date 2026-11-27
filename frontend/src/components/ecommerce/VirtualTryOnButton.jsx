import { useState } from "react";
import { Sparkles } from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { useAdmin } from "@/context/AdminContext";
import { useCart } from "@/context/CartContext";
import { VirtualTryOnExperience } from "@/components/ecommerce/VirtualTryOnExperience";

export function VirtualTryOnButton({ product, compact = false }) {
  const { firebaseUser } = useAdmin();
  const { addToCart } = useCart();
  const [open, setOpen] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  function handleOpenChange(nextOpen) {
    if (!nextOpen && isBusy) return;
    setOpen(nextOpen);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Virtual Try-On for ${product.name}`}
        className={compact
          ? "group absolute bottom-3 left-3 right-3 z-40 flex min-h-10 items-center justify-center gap-2 rounded-sm border border-gold bg-background/95 px-2 py-2 text-primary shadow-md backdrop-blur transition hover:bg-gold/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"
          : "group mb-5 flex w-full items-center justify-between gap-3 rounded-sm border border-gold bg-background px-4 py-3 text-left text-primary transition hover:bg-gold/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-gold"}
      >
        <span className={`flex items-center ${compact ? "gap-2" : "gap-3"}`}>
          <span className={`flex shrink-0 items-center justify-center rounded-full bg-primary text-gold transition-transform group-hover:scale-105 ${compact ? "h-6 w-6" : "h-9 w-9"}`}>
            <Sparkles size={compact ? 13 : 17} />
          </span>
          <span className={compact ? "text-[10px] font-semibold uppercase tracking-[0.12em]" : ""}>
            <span className={`block font-semibold uppercase ${compact ? "text-[10px] tracking-[0.12em]" : "text-xs tracking-[0.15em]"}`}>Virtual Try-On</span>
            {!compact && <span className="mt-0.5 block text-xs text-muted-foreground">See how this product looks on you.</span>}
          </span>
        </span>
        <span className={`${compact ? "hidden" : "hidden rounded-full border border-gold/70 px-2 py-1 text-[9px] font-semibold uppercase tracking-wider text-gold-deep sm:block"}`}>
          AI powered
        </span>
      </button>

      <Dialog open={open} onOpenChange={handleOpenChange}>
        <DialogContent className="flex h-[calc(100dvh-0.5rem)] max-h-[920px] w-[calc(100vw-0.5rem)] max-w-7xl flex-col gap-0 overflow-hidden rounded-md border-gold/40 bg-background p-0 shadow-luxe sm:h-[calc(100dvh-2rem)] sm:w-[calc(100vw-2rem)]">
          <VirtualTryOnExperience
            product={product}
            firebaseUser={firebaseUser}
            onBusyChange={setIsBusy}
            onAddToCart={item => {
              setOpen(false);
              addToCart(item, { openCart: true });
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}