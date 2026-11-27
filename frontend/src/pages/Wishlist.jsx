import { Link } from "react-router-dom";
import { Heart } from "lucide-react";
import { ProductCard } from "@/components/ecommerce/ProductCard";
import { useAdmin } from "@/context/AdminContext";
import { useCart } from "@/context/CartContext";

export default function Wishlist() {
  const { products, productsLoaded, productsLoadError } = useAdmin();
  const { wishlistIds } = useCart();
  const items = products.filter(product => wishlistIds.includes(product.id));

  return (
    <main className="mx-auto min-h-screen max-w-screen-2xl px-5 pb-24 pt-32 sm:px-8 lg:px-12">
      <div className="mb-10 text-center">
        <Heart className="mx-auto mb-3 fill-red-600 text-red-600" size={28} aria-hidden="true" />
        <p className="mb-2 text-xs uppercase tracking-[0.25em] text-gold-deep">Your saved favorites</p>
        <h1 className="font-serif text-4xl text-primary sm:text-5xl">Wishlist</h1>
      </div>
      {productsLoadError ? (
        <p role="alert" className="text-center text-sm text-red-700">Your wishlist could not be loaded. Please try again later.</p>
      ) : !productsLoaded ? (
        <p role="status" className="text-center text-sm text-muted-foreground">Loading your wishlist…</p>
      ) : items.length ? (
        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {items.map((product, index) => <ProductCard key={product.id} product={product} index={index} />)}
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-white px-6 py-12 text-center">
          <p className="font-serif text-2xl text-primary">Your wishlist is waiting for a favorite.</p>
          <p className="mt-2 text-sm text-muted-foreground">Tap the heart on any product to save it here.</p>
          <Link to="/collections" className="mt-6 inline-flex rounded-sm bg-primary px-6 py-3 text-xs font-semibold uppercase tracking-widest text-white">Explore collections</Link>
        </div>
      )}
    </main>
  );
}
