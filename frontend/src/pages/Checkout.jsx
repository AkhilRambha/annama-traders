import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { ArrowLeft, CheckCircle2, CreditCard, LocateFixed, LockKeyhole, MapPin, Smartphone } from "lucide-react";
import { arrayUnion, doc, getDoc, onSnapshot, runTransaction, setDoc } from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { db, functions } from "@/lib/firebase";
import {
  getDeliveryAddressKey,
  readSelectedDeliveryAddress,
  saveSelectedDeliveryAddress,
} from "@/lib/deliveryAddress";
import { getCurrentAddress } from "@/lib/location";
import { useCart } from "@/context/CartContext";
import { useAdmin } from "@/context/AdminContext";
import { formatPrice } from "@/data/products";

const loadRazorpay = () => new Promise(resolve => {
  if (window.Razorpay) return resolve(true);
  const script = document.createElement("script");
  script.src = "https://checkout.razorpay.com/v1/checkout.js";
  script.onload = () => resolve(true);
  script.onerror = () => resolve(false);
  document.body.appendChild(script);
});

export default function CheckoutPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { firebaseUser, isAuthReady } = useAdmin();
  const { cart, checkoutItems, checkoutMode, clearCart, clearCheckout, requireSignIn } = useCart();
  const submissionInProgress = useRef(false);
  const formTouched = useRef(false);
  const createdOrderId = useRef("");
  const [paymentMethod, setPaymentMethod] = useState("cod");
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState("");
  const [addressNotice, setAddressNotice] = useState("");
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [success, setSuccess] = useState(null);
  const [savedAddresses, setSavedAddresses] = useState([]);
  const [selectedSavedAddressKey, setSelectedSavedAddressKey] = useState("");
  const [isEditingAddress, setIsEditingAddress] = useState(false);
  const [showSavedAddresses, setShowSavedAddresses] = useState(false);
  const [isLocating, setIsLocating] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
  });

  const checkoutCart = checkoutItems.length ? checkoutItems : cart;
  const subtotal = checkoutCart.reduce((total, item) => total + Number(item.price) * Number(item.quantity || 1), 0);
  const shipping = 0;
  const total = subtotal + shipping;
  const selectedSavedAddress = savedAddresses.find(
    address => getDeliveryAddressKey(address) === selectedSavedAddressKey
  );
  const showAddressForm = isEditingAddress || !selectedSavedAddress;

  useEffect(() => {
    if (isAuthReady && !firebaseUser) {
      requireSignIn(`${location.pathname}${location.search}${location.hash}`);
    }
  }, [firebaseUser, isAuthReady, location.hash, location.pathname, location.search, requireSignIn]);

  useEffect(() => {
    if (!firebaseUser) {
      setSavedAddresses([]);
      return undefined;
    }

    return onSnapshot(doc(db, "users", firebaseUser.uid), snapshot => {
      const profile = snapshot.exists() ? snapshot.data() : {};
      const addresses = Array.isArray(profile.addresses) ? profile.addresses : [];
      setSavedAddresses(addresses);
      if (!formTouched.current) {
        const selectedDeliveryAddress = readSelectedDeliveryAddress();
        const selectedSavedAddress = selectedDeliveryAddress?.source === "saved"
          ? addresses.find(address => getDeliveryAddressKey(address) === selectedDeliveryAddress.key)
          : null;
        const preferredSavedAddress = selectedSavedAddress
          || (selectedDeliveryAddress?.source === "current" ? null : addresses[0])
          || null;
        const preferredAddress = preferredSavedAddress
          || (selectedDeliveryAddress?.source === "current" ? selectedDeliveryAddress.address : null)
          || {};
        setSelectedSavedAddressKey(preferredSavedAddress ? getDeliveryAddressKey(preferredSavedAddress) : "");
        setIsEditingAddress(!preferredSavedAddress);
        setForm(current => ({
          ...current,
          name: profile.name || current.name,
          email: firebaseUser.email || current.email,
          phone: profile.phone || current.phone,
          address: preferredAddress.address || current.address,
          city: preferredAddress.city || current.city,
          state: preferredAddress.state || current.state,
          pincode: preferredAddress.pincode || current.pincode,
        }));
      }
    }, loadError => {
      console.error("Could not load saved checkout details:", loadError);
      setError("We could not load your saved address. You can still enter it manually.");
    });
  }, [firebaseUser]);

  const useCurrentLocation = () => {
    setIsLocating(true);
    setError("");
    getCurrentAddress().then(currentAddress => {
      formTouched.current = true;
      setSelectedSavedAddressKey("");
      setIsEditingAddress(true);
      setForm(current => ({
        ...current,
        ...currentAddress,
        city: currentAddress.city || current.city,
        state: currentAddress.state || current.state,
        pincode: currentAddress.pincode || current.pincode,
      }));
      saveSelectedDeliveryAddress({ source: "current", address: currentAddress });
    }).catch(locationError => {
      console.error("Could not look up the current address:", locationError);
      setError(locationError.message || "We could not find your address. Please enter it manually.");
    }).finally(() => {
      setIsLocating(false);
    });
  };

  const selectSavedAddress = address => {
    formTouched.current = true;
    setSelectedSavedAddressKey(getDeliveryAddressKey(address));
    setIsEditingAddress(false);
    setShowSavedAddresses(false);
    setForm(current => ({
      ...current,
      name: address.name || current.name,
      phone: address.phone || current.phone,
      address: address.address || "",
      city: address.city || "",
      state: address.state || "",
      pincode: address.pincode || "",
    }));
    saveSelectedDeliveryAddress({ source: "saved", address });
  };

  const addNewAddress = () => {
    formTouched.current = true;
    setIsEditingAddress(true);
    setShowSavedAddresses(false);
    setForm(current => ({
      ...current,
      address: "",
      city: "",
      state: "",
      pincode: "",
    }));
  };

  const saveDeliveryAddress = async () => {
    if (!firebaseUser) {
      requireSignIn("/checkout");
      return;
    }

    const customer = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, String(value).trim()])
    );
    if (["name", "phone", "address", "city", "state", "pincode"].some(key => !customer[key])) {
      setError("Complete your name, phone number, and delivery address before saving.");
      return;
    }
    if (!/^[6-9]\d{9}$/.test(customer.phone.replace(/[\s()-]/g, "").replace(/^\+91/, ""))) {
      setError("Enter a valid 10-digit Indian mobile number before saving.");
      return;
    }
    if (!/^\d{6}$/.test(customer.pincode)) {
      setError("Enter a valid 6-digit pincode before saving.");
      return;
    }

    setIsSavingAddress(true);
    setError("");
    setAddressNotice("");
    try {
      const profileRef = doc(db, "users", firebaseUser.uid);
      const profileSnapshot = await getDoc(profileRef);
      const existingAddresses = profileSnapshot.exists()
        && Array.isArray(profileSnapshot.data().addresses)
        ? profileSnapshot.data().addresses
        : [];
      const savedAddress = existingAddresses.find(item =>
        item.address?.trim().toLowerCase() === customer.address.toLowerCase()
        && item.pincode === customer.pincode
      ) || {
        id: `address-${Date.now()}`,
        name: customer.name,
        phone: customer.phone,
        address: customer.address,
        city: customer.city,
        state: customer.state,
        pincode: customer.pincode,
      };

      await setDoc(profileRef, {
        name: customer.name,
        email: firebaseUser.email || customer.email,
        phone: customer.phone,
        addresses: arrayUnion(savedAddress),
        updatedAt: new Date().toISOString(),
      }, { merge: true });

      setSavedAddresses(current => current.some(item =>
        item.address?.trim().toLowerCase() === customer.address.toLowerCase()
        && item.pincode === customer.pincode
      ) ? current : [...current, savedAddress]);
      setSelectedSavedAddressKey(getDeliveryAddressKey(savedAddress));
      setIsEditingAddress(false);
      saveSelectedDeliveryAddress({ source: "saved", address: savedAddress });
      setAddressNotice("Address saved to your account.");
    } catch (saveError) {
      console.error("Could not save the checkout address:", saveError);
      setError("We could not save this address. Please check your connection and try again.");
    } finally {
      setIsSavingAddress(false);
    }
  };

  const saveOrder = async (paymentStatus, paymentId = "", customer = form) => {
    const orderId = createdOrderId.current || `AT-${Date.now()}-${Math.random().toString(36).slice(2, 10).padEnd(8, "0")}`;
    createdOrderId.current = orderId;
    const sanitize = value => {
      if (value == null) return "";
      if (Array.isArray(value)) return value.map(sanitize);
      if (typeof value === "object") {
        return Object.fromEntries(
          Object.entries(value)
            .filter(([, nested]) => nested !== undefined)
            .map(([key, nested]) => [key, sanitize(nested)])
        );
      }
      return value;
    };
    const order = {
      id: orderId,
      items: checkoutCart.map(item => ({
        id: item.id,
        name: item.name,
        price: item.price,
        quantity: item.quantity,
        category: item.category,
      })),
      customer,
      subtotal,
      shipping,
      total,
      paymentMethod,
      paymentStatus,
      orderStatus: "placed",
      paymentId,
      createdAt: new Date().toISOString(),
    };
    if (firebaseUser) {
      const profileRef = doc(db, "users", firebaseUser.uid);
      const savedAddress = {
        id: `checkout-${orderId}`,
        name: customer.name,
        phone: customer.phone,
        address: customer.address,
        city: customer.city,
        state: customer.state,
        pincode: customer.pincode,
      };
      let selectedSavedAddress = savedAddress;
      await runTransaction(db, async transaction => {
        const profileSnapshot = await transaction.get(profileRef);
        const profile = profileSnapshot.exists() ? profileSnapshot.data() : {};
        const addresses = Array.isArray(profile.addresses) ? profile.addresses : [];
        const existingAddress = addresses.find(item =>
          item.address === savedAddress.address && item.pincode === savedAddress.pincode
        );
        selectedSavedAddress = existingAddress || savedAddress;
        const profileUpdate = {
          name: customer.name,
          email: customer.email,
          phone: customer.phone,
          updatedAt: new Date().toISOString(),
        };
        if (!existingAddress) profileUpdate.addresses = arrayUnion(savedAddress);
        transaction.set(profileRef, profileUpdate, { merge: true });
      });
      saveSelectedDeliveryAddress({ source: "saved", address: selectedSavedAddress });
    }
    const createOrder = httpsCallable(functions, "createOrder");
    const response = await createOrder({ order: sanitize(order) });
    return response.data.order;
  };

  const placeCashOnDelivery = async customer => {
    try {
      setIsProcessing(true);
      setError("");
      const order = await saveOrder("cod_pending", "", customer);
      if (checkoutMode === "cart") clearCart();
      clearCheckout();
      setSuccess(order);
    } catch (err) {
      const code = String(err?.code || "");
      console.error("Failed to save COD order:", err);
      if (code === "permission-denied" || code === "functions/permission-denied") {
        setError("Order saving is blocked by Firebase permissions. Please contact support.");
      } else if (code === "unavailable" || code === "functions/unavailable") {
        setError("The order service is temporarily unavailable. Check your connection and try again.");
      } else if (code === "functions/not-found") {
        setError("The order service is not available yet. Please contact support before trying again.");
      } else if (code === "functions/internal") {
        setError("The secure order service encountered an error. Your cart is still saved; please try again shortly.");
      } else {
        setError("We could not save the order. Please check your connection and try again.");
      }
      submissionInProgress.current = false;
    } finally {
      setIsProcessing(false);
    }
  };

  const placeOnlinePayment = async customer => {
    const key = import.meta.env.VITE_RAZORPAY_KEY_ID;
    if (!key) {
      setError("Online payment is not configured yet. Please use Cash on Delivery or add the Razorpay key.");
      setIsProcessing(false);
      submissionInProgress.current = false;
      return;
    }

    setIsProcessing(true);
    setError("");
    const loaded = await loadRazorpay();
    if (!loaded) {
      setError("The secure payment window could not be loaded.");
      setIsProcessing(false);
      submissionInProgress.current = false;
      return;
    }

    const options = {
      key,
      amount: total * 100,
      currency: "INR",
      name: "Alankrita",
      description: "Order payment",
      prefill: {
        name: customer.name,
        email: customer.email,
        contact: customer.phone,
      },
      theme: { color: "#72242C" },
      handler: async response => {
        try {
          const order = await saveOrder("paid", response.razorpay_payment_id, customer);
          if (checkoutMode === "cart") clearCart();
          clearCheckout();
          setSuccess(order);
        } catch (err) {
          setError("Payment completed, but the order could not be saved. Please contact support.");
          submissionInProgress.current = false;
        } finally {
          setIsProcessing(false);
        }
      },
      modal: {
        ondismiss: () => {
          setIsProcessing(false);
          submissionInProgress.current = false;
        },
      },
    };
    const razorpay = new window.Razorpay(options);
    razorpay.on("payment.failed", response => {
      setError(response?.error?.description || "Payment failed. Please try again.");
      setIsProcessing(false);
      submissionInProgress.current = false;
    });
    razorpay.open();
  };

  const handleSubmit = event => {
    event.preventDefault();
    if (submissionInProgress.current) return;
    if (!firebaseUser) {
      requireSignIn("/checkout");
      return;
    }

    const cleanedForm = Object.fromEntries(
      Object.entries(form).map(([key, value]) => [key, String(value).trim()])
    );
    cleanedForm.email = firebaseUser.email || cleanedForm.email;
    const requiredFields = ["name", "email", "phone", "address", "city", "state", "pincode"];
    if (requiredFields.some(key => !cleanedForm[key])) {
      setError("Please complete all shipping address fields.");
      return;
    }
    if (!/^[6-9]\d{9}$/.test(cleanedForm.phone.replace(/[\s()-]/g, "").replace(/^\+91/, ""))) {
      setError("Please enter a valid 10-digit Indian mobile number.");
      return;
    }
    if (!/^\d{6}$/.test(cleanedForm.pincode)) {
      setError("Please enter a valid 6-digit pincode.");
      return;
    }
    setForm(cleanedForm);
    submissionInProgress.current = true;
    setIsProcessing(true);
    if (paymentMethod === "cod") placeCashOnDelivery(cleanedForm);
    else placeOnlinePayment(cleanedForm);
  };

  if (success) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-24 text-center">
        <CheckCircle2 size={64} className="mx-auto mb-5 text-green-600" />
        <h1 className="mb-3 font-serif text-4xl text-primary">Order confirmed</h1>
        <p className="mb-2 text-muted-foreground">Order number <strong className="text-primary">{success.id}</strong></p>
        <p className="mb-8 text-sm text-muted-foreground">
          {success.paymentMethod === "cod" ? "You can pay when the order is delivered." : "Your secure payment has been received."}
        </p>
        <button onClick={() => navigate("/collections")} className="rounded-sm bg-primary px-8 py-3 text-xs font-semibold uppercase tracking-widest text-primary-foreground">
          Continue Shopping
        </button>
      </div>
    );
  }

  if (!checkoutCart.length) {
    return (
      <div className="mx-auto max-w-2xl px-6 py-24 text-center">
        <h1 className="mb-4 font-serif text-4xl text-primary">Your cart is empty</h1>
        <button onClick={() => navigate("/collections")} className="rounded-sm bg-primary px-8 py-3 text-xs font-semibold uppercase tracking-widest text-primary-foreground">
          Browse Collections
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-screen-xl px-6 pb-24 pt-32 lg:px-10">
      <button type="button" onClick={() => navigate(-1)} className="mb-8 flex items-center gap-2 text-xs uppercase tracking-widest text-muted-foreground hover:text-primary">
        <ArrowLeft size={16} /> Back
      </button>

      <div className="mb-10">
        <p className="mb-2 text-xs uppercase tracking-[0.25em] text-gold-deep">Secure checkout</p>
        <h1 className="font-serif text-4xl text-primary md:text-5xl">Checkout</h1>
      </div>

      <form onSubmit={handleSubmit} className="grid items-start gap-10 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-8">
          <section className="rounded-sm border border-border p-5 md:p-7">
            <div className="mb-6 flex items-center gap-3 border-b border-border pb-4">
              <MapPin size={20} className="text-gold-deep" />
              <h2 className="font-serif text-xl text-primary">Shipping Address</h2>
            </div>
            {selectedSavedAddress && !isEditingAddress && (
              <div className="mb-5 rounded-sm border border-primary/30 bg-primary/5 p-4">
                <div className="flex items-start gap-3">
                  <CheckCircle2 size={20} className="mt-0.5 shrink-0 text-green-700" aria-hidden="true" />
                  <div className="min-w-0 flex-1 text-sm leading-6">
                    <p className="text-xs font-semibold uppercase tracking-wider text-green-800">Delivering to</p>
                    <p className="font-semibold text-primary">{selectedSavedAddress.name || form.name}</p>
                    <p className="break-words text-foreground">
                      {selectedSavedAddress.address}, {selectedSavedAddress.city}, {selectedSavedAddress.state} {selectedSavedAddress.pincode}
                    </p>
                    <p className="text-muted-foreground">{selectedSavedAddress.phone || form.phone}</p>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap gap-3 border-t border-primary/10 pt-3">
                  <button
                    type="button"
                    onClick={() => setShowSavedAddresses(current => !current)}
                    className="text-xs font-semibold text-primary underline underline-offset-2"
                  >
                    {showSavedAddresses ? "Hide saved addresses" : "Change address"}
                  </button>
                  <button
                    type="button"
                    onClick={addNewAddress}
                    className="text-xs font-semibold text-primary underline underline-offset-2"
                  >
                    Add a new address
                  </button>
                </div>
              </div>
            )}

            {(showSavedAddresses || (!selectedSavedAddress && savedAddresses.length > 0)) && (
              <div className="mb-5 space-y-3">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Choose a saved address</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {savedAddresses.map((address, index) => {
                    const addressKey = getDeliveryAddressKey(address);
                    const isSelected = addressKey === selectedSavedAddressKey;
                    return (
                      <button
                        key={address.id || index}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => selectSavedAddress(address)}
                        className={`rounded-sm border p-3 text-left text-sm transition ${
                          isSelected ? "border-primary bg-primary/5" : "border-border hover:border-primary/50"
                        }`}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-primary">{address.name || form.name}</span>
                          {isSelected && <CheckCircle2 size={18} className="shrink-0 text-green-700" aria-label="Selected address" />}
                        </span>
                        <span className="mt-1 block break-words text-xs leading-5 text-muted-foreground">
                          {[address.address, address.city, address.state, address.pincode].filter(Boolean).join(", ")}
                        </span>
                      </button>
                    );
                  })}
                </div>
                {!selectedSavedAddress && (
                  <button type="button" onClick={addNewAddress} className="text-xs font-semibold text-primary underline underline-offset-2">
                    Add a new address
                  </button>
                )}
              </div>
            )}

            {showAddressForm && (
              <>
                <div className="mb-4 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={useCurrentLocation}
                    disabled={isLocating}
                    className="inline-flex items-center gap-2 rounded-sm border border-primary px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-primary disabled:opacity-60"
                  >
                    <LocateFixed size={16} /> {isLocating ? "Finding your location..." : "Use my current location"}
                  </button>
                  {selectedSavedAddress && (
                    <button
                      type="button"
                      onClick={() => selectSavedAddress(selectedSavedAddress)}
                      className="text-xs font-semibold text-primary underline underline-offset-2"
                    >
                      Use selected saved address
                    </button>
                  )}
                  <span className="text-[10px] text-muted-foreground">
                    Address lookup © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer" className="underline">OpenStreetMap</a>
                  </span>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  {[
                    ["name", "Full name", "text", "Your name"],
                    ["email", "Email address", "email", "you@example.com"],
                    ["phone", "Phone number", "tel", "+91 98765 43210"],
                    ["pincode", "Pincode", "text", "500001"],
                    ["city", "City", "text", "Hyderabad"],
                    ["state", "State", "text", "Telangana"],
                  ].map(([key, label, type, placeholder]) => (
                    <label key={key} className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      {label}
                      <input
                        required
                        type={type}
                        readOnly={key === "email" && Boolean(firebaseUser)}
                        inputMode={key === "phone" || key === "pincode" ? "numeric" : undefined}
                        maxLength={key === "pincode" ? 6 : undefined}
                        value={form[key]}
                        onChange={event => {
                          formTouched.current = true;
                          setForm(current => ({ ...current, [key]: event.target.value }));
                        }}
                        placeholder={placeholder}
                        className="mt-2 w-full rounded-sm border border-border px-3 py-3 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold"
                      />
                    </label>
                  ))}
                  <label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground md:col-span-2">
                    Delivery address
                    <textarea
                      required
                      rows={3}
                      value={form.address}
                      onChange={event => {
                        formTouched.current = true;
                        setForm(current => ({ ...current, address: event.target.value }));
                      }}
                      placeholder="House, street, area and landmark"
                      className="mt-2 w-full resize-none rounded-sm border border-border px-3 py-3 text-sm normal-case tracking-normal text-foreground outline-none focus:border-gold"
                    />
                  </label>
                </div>
                <div className="mt-5 flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="text-xs leading-5 text-muted-foreground">This address is saved to your account when you place the order.</p>
                  <button
                    type="button"
                    onClick={saveDeliveryAddress}
                    disabled={isSavingAddress}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-sm bg-primary px-5 py-3 text-xs font-semibold uppercase tracking-widest text-white transition hover:bg-gold disabled:cursor-wait disabled:opacity-60"
                  >
                    <MapPin size={15} /> {isSavingAddress ? "Saving address..." : "Save address now"}
                  </button>
                </div>
              </>
            )}
            {addressNotice && <p role="status" className="mt-3 text-sm text-green-700">{addressNotice}</p>}
          </section>

          <section className="rounded-sm border border-border p-5 md:p-7">
            <div className="mb-6 flex items-center gap-3 border-b border-border pb-4">
              <LockKeyhole size={20} className="text-gold-deep" />
              <h2 className="font-serif text-xl text-primary">Payment Method</h2>
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              {[
                ["cod", "Cash on Delivery", MapPin],
                ["upi", "UPI / QR", Smartphone],
                ["card", "Card / Net Banking", CreditCard],
              ].map(([value, label, Icon]) => (
                <label key={value} className={`flex cursor-pointer items-center gap-3 rounded-sm border p-4 transition ${paymentMethod === value ? "border-gold bg-gold/5" : "border-border"}`}>
                  <input type="radio" name="payment" value={value} checked={paymentMethod === value} onChange={() => setPaymentMethod(value)} className="accent-primary" />
                  <Icon size={20} className="text-gold-deep" />
                  <span className="text-sm font-semibold text-primary">{label}</span>
                </label>
              ))}
            </div>
          </section>
        </div>

        <aside className="rounded-sm border border-border bg-accent/5 p-5 md:p-6 lg:sticky lg:top-32">
          <h2 className="mb-5 border-b border-border pb-4 font-serif text-xl text-primary">Order Summary</h2>
          <div className="max-h-72 space-y-4 overflow-y-auto">
            {checkoutCart.map(item => (
              <div key={item.id} className="flex gap-3">
                <img src={item.image} alt={item.name} className="h-16 w-14 rounded-sm object-cover" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-primary">{item.name}</p>
                  <p className="text-xs text-muted-foreground">Qty {item.quantity}</p>
                </div>
                <p className="text-sm font-semibold text-primary">{formatPrice(item.price * item.quantity)}</p>
              </div>
            ))}
          </div>
          <div className="mt-5 space-y-3 border-t border-border pt-5 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Subtotal</span><span>{formatPrice(subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Shipping</span><span className="text-green-700">Free</span></div>
            <div className="flex justify-between border-t border-border pt-4 text-lg font-semibold text-primary"><span>Total</span><span>{formatPrice(total)}</span></div>
          </div>
          {error && <p className="mt-4 rounded-sm border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          <button type="submit" disabled={isProcessing} className="mt-6 w-full rounded-sm bg-primary py-4 text-sm font-semibold uppercase tracking-widest text-primary-foreground transition hover:bg-gold disabled:cursor-wait disabled:opacity-60">
            {isProcessing ? "Processing..." : paymentMethod === "cod" ? "Place Order" : "Pay Securely"}
          </button>
        </aside>
      </form>
    </div>
  );
}
