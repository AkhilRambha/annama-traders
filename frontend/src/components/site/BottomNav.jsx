import { Link, useLocation } from "react-router-dom";
import { CalendarDays, Home, Grid, ShoppingBag, Star, UserRound } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useAdmin } from "@/context/AdminContext";

export function BottomNav() {
  const location = useLocation();
  const { getCartCount, setIsCartOpen } = useCart();
  const { firebaseUser } = useAdmin();

  if (location.pathname.startsWith("/product/") || location.pathname === "/checkout") return null;

  const navItems = [
    { icon: Home, label: "Home", path: "/" },
    { icon: Grid, label: "Browse", path: "/collections" },
    ...(firebaseUser
      ? [{ icon: CalendarDays, label: "Orders", path: "/account/bookings" }]
      : [{ icon: Star, label: "Specials", path: "/specials" }]),
  ];

  return (
    <div className="hidden fixed bottom-0 inset-x-0 bg-background border-t border-border z-40 pb-safe shadow-[0_-4px_20px_rgba(0,0,0,0.05)] md:flex lg:hidden">
      <div className="flex items-center justify-around h-16 px-2">
        {navItems.map(({ icon: Icon, label, path }) => {
          const itemPath = path.split(/[?#]/)[0];
          const isActive = location.pathname === itemPath || (itemPath !== "/" && location.pathname.startsWith(itemPath));

          return (
            <Link
              key={label}
              to={path}
              className={`flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors ${
                isActive ? "text-primary" : "text-muted-foreground hover:text-primary"
              }`}
            >
              <Icon size={20} className={isActive ? "fill-primary/10" : ""} />
              <span className="text-[10px] font-medium tracking-wide">{label}</span>
            </Link>
          );
        })}

        {firebaseUser && (
          <button
            onClick={() => setIsCartOpen(true)}
            className="flex flex-col items-center justify-center w-full h-full space-y-1 text-muted-foreground hover:text-primary transition-colors relative"
          >
            <div className="relative">
              <ShoppingBag size={20} />
              {getCartCount() > 0 && (
                <span className="absolute -top-1.5 -right-2 w-4 h-4 bg-gold text-white text-[9px] font-bold rounded-full flex items-center justify-center">
                  {getCartCount()}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium tracking-wide">Cart</span>
          </button>
        )}
        <Link
          to="/account"
          className={`flex flex-col items-center justify-center w-full h-full space-y-1 transition-colors ${
            (location.pathname === "/account" || location.pathname.startsWith("/account/")) ? "text-primary" : "text-muted-foreground hover:text-primary"
          }`}
        >
          <UserRound size={20} />
          <span className="text-[10px] font-medium tracking-wide">Profile</span>
        </Link>
      </div>
    </div>
  );
}
