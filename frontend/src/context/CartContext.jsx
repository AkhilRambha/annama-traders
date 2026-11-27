import { createContext, useCallback, useContext, useState, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { doc, onSnapshot, setDoc } from "firebase/firestore";
import { useAdmin } from "@/context/AdminContext";
import { db } from "@/lib/firebase";
const CartContext = createContext();

export const pendingSignInReturnKey = "annamma_pending_sign_in_return";

export function CartProvider({ children }) {
  const { products, firebaseUser } = useAdmin();
  const location = useLocation();
  const navigate = useNavigate();
  const [cart, setCart] = useState(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = localStorage.getItem("saree_cart");
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      localStorage.removeItem("saree_cart");
    }
    return [];
  });
  
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [checkoutItems, setCheckoutItems] = useState([]);
  const [checkoutMode, setCheckoutMode] = useState("cart");
  const [wishlistIds, setWishlistIds] = useState(() => {
    if (typeof window === "undefined") return [];
    try {
      const saved = JSON.parse(localStorage.getItem("annamma_wishlist") || "[]");
      return Array.isArray(saved) ? saved.filter(id => typeof id === "string") : [];
    } catch (error) {
      console.error("Could not read the saved wishlist:", error);
      return [];
    }
  });
  const wishlistIdsRef = useRef(wishlistIds);

  useEffect(() => {
    wishlistIdsRef.current = wishlistIds;
  }, [wishlistIds]);

  const requireSignIn = useCallback((to, openCart = false) => {
    localStorage.setItem(pendingSignInReturnKey, JSON.stringify({ to, openCart }));
    setIsCartOpen(false);
    navigate("/account");
  }, [navigate]);

  useEffect(() => {
    // Persist cart to local storage
    if (typeof window !== "undefined") {
      localStorage.setItem("saree_cart", JSON.stringify(cart));
    }
  }, [cart]);

  useEffect(() => {
    if (typeof window !== "undefined") {
      localStorage.setItem("annamma_wishlist", JSON.stringify(wishlistIds));
    }
  }, [wishlistIds]);

  useEffect(() => {
    if (!firebaseUser) return undefined;

    let isFirstSnapshot = true;
    return onSnapshot(doc(db, "users", firebaseUser.uid), snapshot => {
      const savedIds = snapshot.exists() && Array.isArray(snapshot.data().wishlist)
        ? snapshot.data().wishlist.filter(id => typeof id === "string")
        : [];
      if (isFirstSnapshot) {
        isFirstSnapshot = false;
        const mergedIds = [...new Set([...savedIds, ...wishlistIdsRef.current])];
        wishlistIdsRef.current = mergedIds;
        setWishlistIds(mergedIds);
        if (mergedIds.length !== savedIds.length) {
          setDoc(doc(db, "users", firebaseUser.uid), { wishlist: mergedIds }, { merge: true })
            .catch(error => console.error("Could not sync the saved wishlist:", error));
        }
        return;
      }
      wishlistIdsRef.current = savedIds;
      setWishlistIds(savedIds);
    }, error => console.error("Could not load the saved wishlist:", error));
  }, [firebaseUser]);

  useEffect(() => {
    if (!Array.isArray(products) || !products.length) return;
    setCart(current =>
      current.map(item => {
        const liveProduct = products.find(product => product.id === item.id);
        return liveProduct
          ? { ...liveProduct, quantity: Number(item.quantity) > 0 ? Number(item.quantity) : 1 }
          : item;
      })
    );
  }, [products]);

  const addToCart = (product, { openCart = true, quantity = 1 } = {}) => {
    const safeQuantity = Math.max(1, Number(quantity) || 1);
    setCart((prev) => {
      const existing = prev.find((item) => item.id === product.id);
      if (existing) {
        return prev.map((item) =>
          item.id === product.id
            ? { ...item, ...product, quantity: item.quantity + safeQuantity }
            : item
        );
      }
      return [...prev, { ...product, quantity: safeQuantity }];
    });

    if (!firebaseUser) {
      requireSignIn(`${location.pathname}${location.search}${location.hash}`, openCart);
    } else if (openCart) {
      setIsCartOpen(true);
    }
  };

  const removeFromCart = (productId) => {
    setCart((prev) => prev.filter((item) => item.id !== productId));
  };

  const updateQuantity = (productId, quantity) => {
    if (quantity < 1) {
      removeFromCart(productId);
      return;
    }
    setCart((prev) =>
      prev.map((item) =>
        item.id === productId ? { ...item, quantity } : item
      )
    );
  };

  const clearCart = () => setCart([]);

  const toggleWishlist = productId => {
    const nextIds = wishlistIds.includes(productId)
      ? wishlistIds.filter(id => id !== productId)
      : [...wishlistIds, productId];
    wishlistIdsRef.current = nextIds;
    setWishlistIds(nextIds);
    if (firebaseUser) {
      setDoc(doc(db, "users", firebaseUser.uid), { wishlist: nextIds }, { merge: true })
        .catch(error => console.error("Could not save the wishlist:", error));
    }
  };

  const beginCheckout = (items, mode = "cart") => {
    setCheckoutItems(Array.isArray(items) ? items.map(item => ({ ...item })) : []);
    setCheckoutMode(mode);
  };

  const clearCheckout = () => {
    setCheckoutItems([]);
    setCheckoutMode("cart");
  };

  const getCartTotal = () => {
    return cart.reduce((total, item) => total + item.price * item.quantity, 0);
  };

  const getCartCount = () => {
    return cart.reduce((count, item) => count + item.quantity, 0);
  };

  return (
    <CartContext.Provider
      value={{
        cart,
        isCartOpen,
        setIsCartOpen,
        addToCart,
        removeFromCart,
        updateQuantity,
        clearCart,
        wishlistIds,
        toggleWishlist,
        checkoutItems,
        checkoutMode,
        beginCheckout,
        clearCheckout,
        requireSignIn,
        getCartTotal,
        getCartCount,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
