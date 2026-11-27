import { useEffect, useState } from "react";
import {
  EmailAuthProvider,
  createUserWithEmailAndPassword,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
} from "firebase/auth";
import { arrayUnion, collection, doc, onSnapshot, query, setDoc, where } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  Check,
  ChevronRight,
  CircleHelp,
  CreditCard,
  Eye,
  EyeOff,
  FileText,
  Heart,
  LocateFixed,
  LogOut,
  MapPin,
  PackageCheck,
  Plus,
  ShieldCheck,
  Tag,
  Trash2,
  UserRound,
} from "lucide-react";
import { auth, db, functions } from "@/lib/firebase";
import {
  getDeliveryAddressKey,
  readSelectedDeliveryAddress,
  saveSelectedDeliveryAddress,
  subscribeToDeliveryAddressChanges,
} from "@/lib/deliveryAddress";
import { getCurrentAddress } from "@/lib/location";
import { useAdmin } from "@/context/AdminContext";
import { pendingSignInReturnKey, useCart } from "@/context/CartContext";
import { formatPrice } from "@/data/products";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const emptyAddress = { address: "", city: "", state: "", pincode: "" };

function validPhone(phone) {
  return /^[6-9]\d{9}$/.test(phone.replace(/[\s()-]/g, "").replace(/^\+91/, ""));
}

function getAuthErrorMessage(error) {
  switch (error?.code) {
    case "auth/operation-not-allowed":
      return "Email/password sign-in is disabled. Enable Email/Password under Firebase Console → Authentication → Sign-in method.";
    case "auth/invalid-credential":
    case "auth/user-not-found":
    case "auth/wrong-password":
      return "The email or password is incorrect. Try again or reset your password.";
    case "auth/email-already-in-use":
      return "An account already uses this email. Sign in or reset its password.";
    case "auth/weak-password":
      return "Choose a password with at least 6 characters.";
    case "auth/invalid-email":
      return "Enter a valid email address.";
    default:
      return error?.message || "We could not authenticate your account. Please try again.";
  }
}

function ProfileMenuGroup({ title, items }) {
  return (
    <section>
      <h2 className="mb-2 px-1 text-sm font-medium text-foreground">{title}</h2>
      <div className="overflow-hidden rounded-2xl bg-white shadow-sm">
        {items.map(({ icon: Icon, label, to, onClick, danger, detail }) => {
          const className = `flex min-h-[62px] w-full items-center gap-4 px-4 py-3 text-left transition-colors hover:bg-secondary/40 ${
            danger ? "text-red-700" : "text-foreground"
          }`;
          const content = (
            <>
              <Icon size={21} className={`shrink-0 ${danger ? "text-red-600" : "text-primary"}`} aria-hidden="true" />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold">{label}</span>
                {detail && <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">{detail}</span>}
              </span>
              <ChevronRight size={20} className="shrink-0 text-foreground" aria-hidden="true" />
            </>
          );
          return to ? (
            <Link key={label} to={to} className={`${className} border-b border-border last:border-b-0`}>
              {content}
            </Link>
          ) : (
            <button key={label} type="button" onClick={onClick} className={`${className} border-b border-border last:border-b-0`}>
              {content}
            </button>
          );
        })}
      </div>
    </section>
  );
}

export default function Account() {
  const { firebaseUser, logout, coupons, offers, notifications } = useAdmin();
  const { setIsCartOpen } = useCart();
  const navigate = useNavigate();
  const location = useLocation();
  const accountSection = location.pathname.replace(/^\/account\/?/, "") || "profile";
  const accountPageTitles = {
    bookings: "My Bookings",
    addresses: "Saved Addresses",
    details: "Edit Details",
    "payment-methods": "Payment Options",
    "delete-account": "Delete Account",
    notifications: "Notifications",
    coupons: "My Coupons & Offers",
  };
  const accountPageTitle = accountPageTitles[accountSection];
  const [profile, setProfile] = useState({ name: "", email: "", phone: "", addresses: [] });
  const [selectedDeliveryAddress, setSelectedDeliveryAddress] = useState(() => readSelectedDeliveryAddress());
  const [draft, setDraft] = useState({ name: "", email: "", phone: "" });
  const [address, setAddress] = useState(emptyAddress);
  const [orders, setOrders] = useState([]);
  const [authMode, setAuthMode] = useState("sign-in");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(Boolean(firebaseUser));
  const [isLocating, setIsLocating] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deletionPassword, setDeletionPassword] = useState("");

  useEffect(() => subscribeToDeliveryAddressChanges(() => {
    setSelectedDeliveryAddress(readSelectedDeliveryAddress());
  }), []);

  const resumeAfterSignIn = () => {
    let pendingReturn;
    try {
      pendingReturn = JSON.parse(localStorage.getItem(pendingSignInReturnKey) || "null");
    } catch (parseError) {
      console.error("Could not read the pending sign-in destination:", parseError);
    }
    localStorage.removeItem(pendingSignInReturnKey);

    const destination = typeof pendingReturn?.to === "string"
      && pendingReturn.to.startsWith("/")
      && !pendingReturn.to.startsWith("//")
      ? pendingReturn.to
      : location.pathname.startsWith("/account") ? location.pathname : "/account";
    if (pendingReturn?.openCart) setIsCartOpen(true);
    navigate(destination, { replace: true });
  };

  useEffect(() => {
    if (!firebaseUser) {
      setLoadingProfile(false);
      setOrders([]);
      return undefined;
    }

    setLoadingProfile(true);
    setOrders([]);
    const unsubscribe = onSnapshot(doc(db, "users", firebaseUser.uid), (snapshot) => {
      const savedProfile = snapshot.exists() ? snapshot.data() : {};
      const nextProfile = {
        name: savedProfile.name || "",
        email: firebaseUser.email || savedProfile.email || "",
        phone: savedProfile.phone || "",
        addresses: Array.isArray(savedProfile.addresses) ? savedProfile.addresses : [],
      };
      setProfile(nextProfile);
      setDraft({ name: nextProfile.name, email: nextProfile.email, phone: nextProfile.phone });
      setLoadingProfile(false);
    }, (snapshotError) => {
      console.error("Could not load the customer profile:", snapshotError);
      setError("We could not load your account details. Please try again.");
      setLoadingProfile(false);
    });

    const ordersUnsubscribe = onSnapshot(
      query(collection(db, "orders"), where("userId", "==", firebaseUser.uid)),
      snapshot => {
        const customerOrders = snapshot.docs
          .map(orderDoc => ({ id: orderDoc.id, ...orderDoc.data() }))
          .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
        setOrders(customerOrders);
      },
      ordersError => {
        console.error("Could not load customer orders:", ordersError);
        setError("Your orders could not be loaded. Please try again.");
      }
    );

    return () => {
      unsubscribe();
      ordersUnsubscribe();
    };
  }, [firebaseUser]);

  useEffect(() => {
    if (location.pathname === "/account" && location.hash === "#profile-orders") {
      navigate("/account/bookings", { replace: true });
    }
  }, [location.pathname, location.hash, navigate]);

  const saveProfile = async (event) => {
    event.preventDefault();
    if (!draft.name.trim() || !validPhone(draft.phone)) {
      setError("Enter your name and a valid 10-digit Indian mobile number.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const updatedProfile = {
        name: draft.name.trim(),
        email: firebaseUser?.email || draft.email.trim().toLowerCase(),
        phone: draft.phone.trim(),
        updatedAt: new Date().toISOString(),
      };
      await setDoc(doc(db, "users", firebaseUser.uid), updatedProfile, { merge: true });
      setNotice("Your account details have been saved.");
    } catch (saveError) {
      console.error("Could not save the customer profile:", saveError);
      setError("We could not save your account details. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const handleAuthSubmit = async (event) => {
    event.preventDefault();
    const email = draft.email.trim().toLowerCase();
    const isRegistering = authMode === "register";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter a valid email address.");
      return;
    }
    if (password.length < 6) {
      setError("Enter a password with at least 6 characters.");
      return;
    }
    if (isRegistering && (!draft.name.trim() || !validPhone(draft.phone))) {
      setError("Enter your name and a valid 10-digit Indian mobile number.");
      return;
    }
    if (isRegistering && password !== confirmPassword) {
      setError("The passwords do not match.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      const credential = isRegistering
        ? await createUserWithEmailAndPassword(auth, email, password)
        : await signInWithEmailAndPassword(auth, email, password);
      await setDoc(doc(db, "users", credential.user.uid), {
        email: credential.user.email || email,
        ...(isRegistering ? {
          name: draft.name.trim(),
          phone: draft.phone.trim(),
        } : {}),
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      setNotice(isRegistering ? "Your account has been created." : "You are signed in.");
      resumeAfterSignIn();
    } catch (authError) {
      console.error("Customer authentication failed:", authError);
      setError(getAuthErrorMessage(authError));
    } finally {
      setBusy(false);
    }
  };

  const resetPassword = async () => {
    const email = draft.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError("Enter your email address first, then choose Forgot password.");
      return;
    }

    setBusy(true);
    setError("");
    setNotice("");
    try {
      await sendPasswordResetEmail(auth, email);
      setNotice("If an account exists for this email, Firebase has sent a password reset link.");
    } catch (authError) {
      console.error("Could not send the password reset email:", authError);
      setError(getAuthErrorMessage(authError));
    } finally {
      setBusy(false);
    }
  };

  const saveAddress = async (event) => {
    event.preventDefault();
    if (!address.address.trim() || !address.city.trim() || !address.state.trim() || !/^\d{6}$/.test(address.pincode)) {
      setError("Enter a complete address and a valid 6-digit pincode.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const savedAddress = {
        ...address,
        name: profile.name,
        phone: profile.phone,
        id: `${Date.now()}`,
      };
      await setDoc(doc(db, "users", firebaseUser.uid), {
        addresses: arrayUnion(savedAddress),
        updatedAt: new Date().toISOString(),
      }, { merge: true });
      setAddress(emptyAddress);
      setNotice("Your delivery address has been saved.");
    } catch (saveError) {
      console.error("Could not save the delivery address:", saveError);
      setError("We could not save this address. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  const useCurrentLocation = async () => {
    setIsLocating(true);
    setError("");
    try {
      const currentAddress = await getCurrentAddress();
      setAddress(current => ({
        ...current,
        ...currentAddress,
        city: currentAddress.city || current.city,
        state: currentAddress.state || current.state,
        pincode: currentAddress.pincode || current.pincode,
      }));
    } catch (locationError) {
      console.error("Could not look up the current address:", locationError);
      setError(locationError.message || "We could not find your address. Please enter it manually.");
    } finally {
      setIsLocating(false);
    }
  };

  const deleteCustomerAccount = async () => {
    if (!firebaseUser?.email || !deletionPassword || !auth.currentUser) {
      setError("Enter your password to confirm account deletion.");
      return;
    }

    setBusy(true);
    setError("");
    try {
      const credential = EmailAuthProvider.credential(firebaseUser.email, deletionPassword);
      await reauthenticateWithCredential(auth.currentUser, credential);
      await httpsCallable(functions, "deleteCustomerAccount")({});
      saveSelectedDeliveryAddress(null);
      await logout();
      navigate("/", { replace: true });
    } catch (deleteError) {
      console.error("Could not delete the customer account:", deleteError);
      const code = String(deleteError?.code || "");
      if (code.endsWith("wrong-password") || code.endsWith("invalid-credential")) {
        setError("The password is incorrect. Please try again.");
      } else if (code.endsWith("requires-recent-login")) {
        setError("Please sign in again, then retry account deletion.");
      } else if (code.endsWith("functions/not-found")) {
        setError("Account deletion is not available yet. Please contact support.");
      } else {
        setError("We could not delete your account. Please try again or contact support.");
      }
    } finally {
      setBusy(false);
    }
  };

  const copyCouponCode = async code => {
    try {
      await navigator.clipboard.writeText(code);
      setNotice(`Coupon code ${code} copied.`);
    } catch (copyError) {
      console.error("Could not copy the coupon code:", copyError);
      setError("We could not copy the coupon code. Please select and copy it manually.");
    }
  };

  const firstAddress = profile.addresses[0];
  const profileMenuGroups = [
    {
      title: "Orders & Bookings",
      items: [
        { icon: CalendarDays, label: "My Bookings", to: "/account/bookings" },
        { icon: Heart, label: "Wishlist", to: "/wishlist" },
        { icon: Tag, label: "My Coupons & Offers", to: "/account/coupons" },
      ],
    },
    {
      title: "Account",
      items: [
        { icon: MapPin, label: "Addresses", to: "/account/addresses" },
        { icon: CreditCard, label: "Payment Options", to: "/account/payment-methods" },
        { icon: Trash2, label: "Delete Account", danger: true, to: "/account/delete-account" },
      ],
    },
    {
      title: "Support",
      items: [
        { icon: CircleHelp, label: "Help & Support", to: "/contact" },
        { icon: Bell, label: "Notifications", detail: "Live order updates", to: "/account/notifications" },
        { icon: FileText, label: "Terms of Use", to: "/terms" },
        { icon: ShieldCheck, label: "Privacy Policy", to: "/privacy" },
      ],
    },
  ];

  return (
    <div className="mx-auto min-h-screen max-w-4xl bg-secondary/30 px-4 pb-24 pt-28 sm:px-8 sm:pt-32">
      <p className="mb-2 text-xs uppercase tracking-[0.25em] text-gold-deep">{firebaseUser ? "Your account" : "Your profile"}</p>
      <h1 className="mb-6 font-serif text-4xl text-primary sm:text-5xl">
        {firebaseUser ? (accountSection === "profile" ? "Profile" : accountPageTitle || "Account") : "Sign in"}
      </h1>

      {error && <p role="alert" className="mb-5 rounded-sm border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {notice && <p role="status" className="mb-5 rounded-sm border border-green-200 bg-green-50 p-4 text-sm text-green-800">{notice}</p>}

      {!firebaseUser ? (
        <form onSubmit={handleAuthSubmit} className="space-y-5 rounded-sm border border-border bg-white p-5 sm:p-8">
          <div className="mb-2 flex items-center gap-3">
            <UserRound className="text-gold-deep" />
            <h2 className="font-serif text-2xl text-primary">{authMode === "register" ? "Create account" : "Email sign in"}</h2>
          </div>
          <p className="text-sm leading-6 text-muted-foreground">
            {authMode === "register"
              ? "Create an account to save your details and addresses. Your cart or checkout will be waiting after registration."
              : "Sign in to continue shopping. Your cart or checkout will be waiting for you."}
          </p>
          {authMode === "register" && (
            <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Full name
              <input required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className="mt-2 w-full rounded-sm border border-border px-3 py-3 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold" autoComplete="name" />
            </label>
          )}
          <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Email address
            <input required type="email" value={draft.email} onChange={(event) => setDraft({ ...draft, email: event.target.value })} className="mt-2 w-full rounded-sm border border-border px-3 py-3 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold" autoComplete="email" />
          </label>
          <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Password
            <span className="relative mt-2 block">
              <input required type={showPassword ? "text" : "password"} minLength={6} value={password} onChange={(event) => setPassword(event.target.value)} className="w-full rounded-sm border border-border px-3 py-3 pr-11 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold" autoComplete={authMode === "register" ? "new-password" : "current-password"} />
              <button
                type="button"
                onClick={() => setShowPassword(value => !value)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center text-muted-foreground hover:text-primary"
              >
                {showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
              </button>
            </span>
          </label>
          {authMode === "register" && (
            <>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Confirm password
                <span className="relative mt-2 block">
                  <input required type={showConfirmPassword ? "text" : "password"} minLength={6} value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="w-full rounded-sm border border-border px-3 py-3 pr-11 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold" autoComplete="new-password" />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(value => !value)}
                    aria-label={showConfirmPassword ? "Hide confirm password" : "Show confirm password"}
                    aria-pressed={showConfirmPassword}
                    className="absolute inset-y-0 right-0 inline-flex w-11 items-center justify-center text-muted-foreground hover:text-primary"
                  >
                    {showConfirmPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}
                  </button>
                </span>
              </label>
              <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Phone number
                <input required type="tel" inputMode="numeric" maxLength={14} value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} placeholder="+91 98765 43210" className="mt-2 w-full rounded-sm border border-border px-3 py-3 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold" autoComplete="tel" />
              </label>
            </>
          )}
          <button disabled={busy} className="w-full rounded-sm bg-primary px-6 py-3 text-sm font-semibold uppercase tracking-widest text-white disabled:opacity-60">
            {busy ? "Please wait..." : authMode === "register" ? "Create account" : "Sign in"}
          </button>
          {authMode === "sign-in" && (
            <button type="button" disabled={busy} onClick={resetPassword} className="w-full text-center text-xs text-primary underline underline-offset-2 disabled:opacity-60">
              Forgot password?
            </button>
          )}
          <p className="text-center text-sm text-muted-foreground">
            {authMode === "register" ? "Already have an account?" : "New to Annamma Traders?"}{" "}
            <button
              type="button"
              disabled={busy}
              onClick={() => {
                setAuthMode(current => current === "register" ? "sign-in" : "register");
                setError("");
                setNotice("");
              }}
              className="font-semibold text-primary underline underline-offset-2 disabled:opacity-60"
            >
              {authMode === "register" ? "Sign in" : "Create account"}
            </button>
          </p>
        </form>
      ) : loadingProfile ? (
        <p className="py-10 text-sm text-muted-foreground">Loading your account…</p>
      ) : (
        <div className="space-y-6">
          {accountSection === "profile" && (
            <>
          <section className="flex items-center gap-4 rounded-3xl bg-primary p-5 text-white shadow-sm sm:gap-6 sm:p-7">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-white text-primary sm:h-24 sm:w-24">
              <UserRound size={40} strokeWidth={1.4} aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <p className="truncate font-serif text-xl sm:text-2xl">{profile.name || "Your profile"}</p>
              <p className="flex items-center gap-2 text-sm text-white/90">
                <span aria-hidden="true">☎</span>{profile.phone || "Add your phone number"}
              </p>
              <p className="flex items-center gap-2 text-sm text-white/90">
                <MapPin size={15} aria-hidden="true" />
                {firstAddress?.pincode ? `Pincode - ${firstAddress.pincode}` : "Add a delivery address"}
              </p>
            </div>
            <Link
              to="/account/details"
              className="inline-flex min-h-10 shrink-0 items-center gap-2 rounded-lg border border-white/70 px-3 text-xs font-semibold text-white transition-colors hover:bg-white/10 sm:px-4"
            >
              <FileText size={15} /> Edit
            </Link>
          </section>

          <div className="space-y-5">
            {profileMenuGroups.map(group => <ProfileMenuGroup key={group.title} {...group} />)}
          </div>
            </>
          )}

          {accountSection !== "profile" && accountPageTitle && (
            <div>
              <Link to="/account" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
                <ArrowLeft size={17} /> Back to profile
              </Link>
            </div>
          )}

          {accountSection === "payment-methods" && (
            <section className="rounded-2xl border border-border bg-white p-5 text-sm leading-6 text-muted-foreground sm:p-8">
              <CreditCard className="mb-4 text-gold-deep" size={24} />
              <h2 className="font-serif text-xl text-primary">Secure hosted checkout</h2>
              <p className="mt-2">Choose UPI, card, or net banking at checkout. Razorpay securely handles payment details; this store does not save card numbers or payment credentials.</p>
              <Link to="/checkout" className="mt-4 inline-block font-semibold text-primary underline">Continue to checkout</Link>
            </section>
          )}

          {accountSection === "delete-account" && (
            <section className="rounded-2xl border border-red-200 bg-white p-5 text-sm leading-6 text-muted-foreground sm:p-8">
              <Trash2 className="mb-4 text-red-600" size={24} />
              <h2 className="font-serif text-xl text-red-700">Delete your account</h2>
              <p className="mt-2">We have appreciated being part of your journey. You can always return when you are ready. Deleting your account removes your sign-in and profile, and anonymizes personal details in past orders.</p>
              <button type="button" onClick={() => setShowDeleteConfirm(true)} className="mt-5 rounded-sm border border-red-300 px-5 py-3 text-xs font-semibold uppercase tracking-widest text-red-700 transition hover:bg-red-50">
                Delete my account
              </button>
              <Dialog open={showDeleteConfirm} onOpenChange={open => {
                if (busy && !open) return;
                setShowDeleteConfirm(open);
                if (!open) setDeletionPassword("");
              }}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Are you sure you want to leave?</DialogTitle>
                    <DialogDescription>
                      Your profile will be deleted and personal details in past orders anonymized. Thank you for shopping with us—we hope to welcome you back someday.
                    </DialogDescription>
                  </DialogHeader>
                  <label className="text-sm font-medium text-foreground">
                    Confirm with your password
                    <input
                      type="password"
                      autoComplete="current-password"
                      value={deletionPassword}
                      onChange={event => setDeletionPassword(event.target.value)}
                      className="mt-2 w-full rounded-sm border border-border px-3 py-3 outline-none focus:border-gold"
                    />
                  </label>
                  <DialogFooter>
                    <button type="button" onClick={() => setShowDeleteConfirm(false)} disabled={busy} className="rounded-sm border border-border px-5 py-3 text-xs font-semibold uppercase tracking-widest text-primary disabled:opacity-60">Keep my account</button>
                    <button type="button" onClick={deleteCustomerAccount} disabled={busy || !deletionPassword} className="rounded-sm bg-red-700 px-5 py-3 text-xs font-semibold uppercase tracking-widest text-white disabled:opacity-60">{busy ? "Deleting..." : "Confirm deletion"}</button>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </section>
          )}

          {accountSection === "coupons" && (
            <section className="space-y-5">
              <div className="rounded-2xl border border-border bg-white p-5 sm:p-8">
                <div className="mb-5 flex items-center gap-3 border-b border-border pb-4">
                  <Tag className="text-gold-deep" />
                  <div>
                    <h2 className="font-serif text-xl text-primary">Available coupons</h2>
                    <p className="mt-1 text-xs text-muted-foreground">Copy a code and share it with our team before checkout.</p>
                  </div>
                </div>
                {coupons.filter(coupon => coupon.isActive !== false && (!coupon.validUntil || coupon.validUntil >= new Date().toISOString().slice(0, 10))).map(coupon => (
                  <article key={coupon.id} className="mb-3 rounded-sm border border-gold/40 bg-gold/5 p-4 last:mb-0">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="font-semibold text-primary">{coupon.title}</h3>
                        <p className="mt-1 text-xs text-muted-foreground">{coupon.description}</p>
                      </div>
                      <button type="button" onClick={() => copyCouponCode(coupon.code)} className="rounded-sm border border-primary px-3 py-2 text-xs font-bold tracking-wider text-primary">{coupon.code} · Copy</button>
                    </div>
                    <p className="mt-2 text-xs text-gold-deep">{coupon.discountType === "percentage" ? `${coupon.discountValue}% off` : `${formatPrice(coupon.discountValue)} off`}{coupon.validUntil ? ` · Valid until ${coupon.validUntil}` : ""}</p>
                  </article>
                ))}
                {!coupons.some(coupon => coupon.isActive !== false && (!coupon.validUntil || coupon.validUntil >= new Date().toISOString().slice(0, 10))) && (
                  <p className="text-sm text-muted-foreground">There are no active coupons right now.</p>
                )}
              </div>
              <div className="rounded-2xl border border-border bg-white p-5 sm:p-8">
                <h2 className="mb-4 font-serif text-xl text-primary">Current offers</h2>
                {offers.filter(offer => offer.isActive !== false).map(offer => (
                  <article key={offer.id} className="mb-4 flex gap-4 border-b border-border pb-4 last:mb-0 last:border-0 last:pb-0">
                    {offer.image && <img src={offer.image} alt="" className="h-20 w-20 shrink-0 rounded-sm object-cover" />}
                    <div><h3 className="font-semibold text-primary">{offer.title}</h3><p className="mt-1 text-sm text-muted-foreground">{offer.description}</p></div>
                  </article>
                ))}
                {!offers.some(offer => offer.isActive !== false) && <p className="text-sm text-muted-foreground">There are no active offers right now.</p>}
              </div>
            </section>
          )}

          {accountSection === "details" && <section className="rounded-2xl border border-border bg-white p-5 sm:p-8">
            <div className="mb-6 flex items-center justify-between gap-4 border-b border-border pb-4">
              <h2 className="font-serif text-2xl text-primary">Your details</h2>
            </div>
            <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Full name
                <input required value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} className="mt-2 w-full rounded-sm border border-border px-3 py-3 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold" />
              </label>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Email address
                <input type="email" readOnly value={profile.email} className="mt-2 w-full rounded-sm border border-border bg-secondary/40 px-3 py-3 text-sm normal-case tracking-normal text-foreground outline-none" />
              </label>
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Phone number
                <input required type="tel" inputMode="numeric" value={draft.phone} onChange={(event) => setDraft({ ...draft, phone: event.target.value })} className="mt-2 w-full rounded-sm border border-border px-3 py-3 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold" />
              </label>
              <div className="flex items-end">
                <button disabled={busy} className="rounded-sm bg-primary px-6 py-3 text-xs font-semibold uppercase tracking-widest text-white disabled:opacity-60">Save details</button>
              </div>
            </form>
          </section>}

          {accountSection === "addresses" && <section className="rounded-2xl border border-border bg-white p-5 sm:p-8">
            <div className="mb-6 flex items-center gap-3 border-b border-border pb-4">
              <MapPin className="text-gold-deep" />
              <h2 className="font-serif text-2xl text-primary">Saved addresses</h2>
            </div>
            {profile.addresses.map((savedAddress, index) => (
              <address
                key={savedAddress.id || index}
                className={`mb-3 rounded-sm border p-4 text-sm not-italic leading-6 text-foreground ${
                  selectedDeliveryAddress?.source === "saved"
                    && selectedDeliveryAddress.key === getDeliveryAddressKey(savedAddress)
                    ? "border-primary bg-primary/5"
                    : "border-border"
                }`}
              >
                <div className="mb-1 flex items-start justify-between gap-3">
                  <strong>{savedAddress.name || profile.name}</strong>
                  {selectedDeliveryAddress?.source === "saved"
                    && selectedDeliveryAddress.key === getDeliveryAddressKey(savedAddress) && (
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold leading-4 text-primary">
                        <Check size={13} aria-hidden="true" />
                        Current delivery address
                      </span>
                    )}
                </div>
                {savedAddress.address}, {savedAddress.city}, {savedAddress.state} {savedAddress.pincode}
                <br />{savedAddress.phone || profile.phone}
              </address>
            ))}
            <div className="mb-4">
              <button type="button" onClick={useCurrentLocation} disabled={isLocating} className="inline-flex items-center gap-2 rounded-sm border border-primary px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-primary disabled:opacity-60">
                <LocateFixed size={16} /> {isLocating ? "Finding your location..." : "Use my current location"}
              </button>
              <p className="mt-2 text-[10px] text-muted-foreground">
                Address lookup © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">OpenStreetMap</a>
              </p>
            </div>
            <form onSubmit={saveAddress} className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
              <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground sm:col-span-2">
                Street address
                <textarea required rows={2} value={address.address} onChange={(event) => setAddress({ ...address, address: event.target.value })} className="mt-2 w-full rounded-sm border border-border px-3 py-3 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold" />
              </label>
              {[
                ["city", "City"],
                ["state", "State"],
                ["pincode", "Pincode"],
              ].map(([field, label]) => (
                <label key={field} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  {label}
                  <input required value={address[field]} maxLength={field === "pincode" ? 6 : undefined} onChange={(event) => setAddress({ ...address, [field]: event.target.value })} className="mt-2 w-full rounded-sm border border-border px-3 py-3 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold" />
                </label>
              ))}
              <div className="flex items-end">
                <button disabled={busy} className="inline-flex items-center gap-2 rounded-sm border border-primary px-5 py-3 text-xs font-semibold uppercase tracking-widest text-primary disabled:opacity-60">
                  <Plus size={15} /> Save address
                </button>
              </div>
            </form>
          </section>}

          {accountSection === "bookings" && <section className="rounded-2xl border border-border bg-white p-5 sm:p-8">
            <div className="mb-6 flex items-center gap-3 border-b border-border pb-4">
              <PackageCheck className="text-gold-deep" />
              <div>
                <h2 className="font-serif text-2xl text-primary">My Bookings & Orders</h2>
                <p className="mt-1 text-xs text-muted-foreground">Order status updates appear here in real time.</p>
              </div>
            </div>
            {orders.length ? orders.map((order) => (
              <article key={order.id} className="mb-4 rounded-sm border border-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm text-primary">{order.id}</strong>
                  <span className="rounded-full bg-secondary px-3 py-1 text-xs capitalize text-foreground">{String(order.orderStatus || order.paymentStatus || "placed").replaceAll("_", " ")}</span>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">{order.items?.length || 0} item(s) · {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : "Date unavailable"}</p>
                <p className="mt-2 text-sm font-semibold text-primary">{formatPrice(order.total || 0)}</p>
              </article>
            )) : (
              <p className="text-sm text-muted-foreground">No orders are linked to this account yet. <Link className="text-primary underline" to="/collections">Browse the collection</Link>.</p>
            )}
          </section>}

          {accountSection === "notifications" && (
            <section className="rounded-2xl border border-border bg-white p-5 sm:p-8">
              <div className="mb-5 flex items-center gap-3 border-b border-border pb-4">
                <Bell className="text-gold-deep" />
                <div>
                  <h2 className="font-serif text-xl text-primary">Store & order updates</h2>
                  <p className="mt-1 text-xs text-muted-foreground">Store notices and order updates refresh automatically.</p>
                </div>
              </div>
              {notifications.filter(notification => notification.isActive !== false).map(notification => (
                <article key={notification.id} className="mb-3 rounded-sm border border-gold/40 bg-gold/5 p-4 last:mb-0">
                  <p className="text-sm font-semibold text-primary">{notification.title}</p>
                  <p className="mt-1 whitespace-pre-line text-sm text-foreground">{notification.message}</p>
                </article>
              ))}
              {orders.length ? orders.map(order => (
                <article key={order.id} className="mb-3 rounded-sm border border-border p-4 last:mb-0">
                  <p className="text-sm font-semibold text-primary">{order.id}</p>
                  <p className="mt-1 text-sm capitalize text-foreground">
                    {String(order.orderStatus || order.paymentStatus || "placed").replaceAll("_", " ")}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {order.createdAt ? new Date(order.createdAt).toLocaleDateString() : "Date unavailable"}
                  </p>
                </article>
              )) : !notifications.some(notification => notification.isActive !== false) ? (
                <p className="text-sm text-muted-foreground">You do not have any order updates yet. <Link className="text-primary underline" to="/collections">Browse the collection</Link>.</p>
              ) : null}
            </section>
          )}

          {accountSection === "profile" && <>
          <ProfileMenuGroup
            title="Contact"
            items={[{ icon: FileText, label: "Contact Us", to: "/contact" }]}
          />

          <button
            type="button"
            onClick={() => logout()}
            className="flex min-h-[62px] w-full items-center gap-4 rounded-2xl bg-white px-4 py-3 text-left text-sm font-semibold text-red-700 shadow-sm transition-colors hover:bg-red-50"
          >
            <LogOut size={21} className="text-red-600" aria-hidden="true" />
            <span className="flex-1">Logout</span>
            <ChevronRight size={20} aria-hidden="true" />
          </button>
          </>}

          {!accountPageTitle && accountSection !== "profile" && (
            <section className="rounded-2xl border border-border bg-white p-5 sm:p-8">
              <p className="text-sm text-muted-foreground">This account page could not be found.</p>
              <Link to="/account" className="mt-3 inline-block font-semibold text-primary underline">Back to profile</Link>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
