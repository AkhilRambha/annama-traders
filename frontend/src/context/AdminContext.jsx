import React, { createContext, useContext, useState, useEffect } from "react";
import { auth, db, storage } from "@/lib/firebase";
import {
  EmailAuthProvider,
  getIdTokenResult,
  onAuthStateChanged,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updatePassword
} from "firebase/auth";
import { collection, onSnapshot, doc, setDoc, updateDoc, deleteDoc } from "firebase/firestore";
import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { CATEGORIES } from "@/data/products";
import { isCatalogStoragePath } from "@/lib/virtualTryOn";

// Default Hero Images (using imported static assets temporarily)
import bridal from "@/assets/sarees/pt5.jfif";
import designer from "@/assets/sarees/kalm3.jfif";
import silk from "@/assets/sarees/silk.jfif";

const defaultHeroImages = [bridal, designer, silk];

const defaultReviews = [
  {
    id: 1,
    name: "Sruthi Reddy",
    location: "Banjara Hills, Hyderabad",
    type: "video",
    thumbnail: "https://images.unsplash.com/photo-1583391733958-d259779e5595?w=500&h=700&fit=crop",
    content: "The home trial experience was completely stress-free. The Kanchi pattu I bought for my wedding is absolutely breathtaking. Highly recommend Alankrita to every bride!",
    rating: 5,
  },
  {
    id: 2,
    name: "Ananya Rao",
    location: "Jubilee Hills, Hyderabad",
    type: "photo",
    thumbnail: "https://images.unsplash.com/photo-1610030469983-98e550d615ef?w=500&h=500&fit=crop",
    content: "Beautiful collection of Kalamkari sarees. The texture is pure and the colors are completely natural. I get compliments every time I wear it.",
    rating: 5,
  },
  {
    id: 3,
    name: "Kavya Menon",
    location: "Gachibowli, Hyderabad",
    type: "text",
    content: "I was skeptical about buying expensive silk online, but the WhatsApp ordering was so smooth. They sent me videos of the saree before shipping. Excellent service.",
    rating: 5,
  },
  {
    id: 4,
    name: "Priya Desai",
    location: "Madhapur, Hyderabad",
    type: "video",
    thumbnail: "https://images.unsplash.com/photo-1595777457583-95e059d581b8?w=500&h=700&fit=crop",
    content: "The Banarasi tissue saree is stunning in person. Thank you for making my anniversary special!",
    rating: 5,
  },
  {
    id: 5,
    name: "Meera Krishnan",
    location: "Secunderabad",
    type: "photo",
    thumbnail: "https://images.unsplash.com/photo-1619855562852-c651fc85cbdf?w=500&h=500&fit=crop",
    content: "I requested a home trial for my mother. The curator was so patient and brought amazing options.",
    rating: 4,
  },
  {
    id: 6,
    name: "Lakshmi Sharma",
    location: "Kondapur, Hyderabad",
    type: "text",
    content: "Bought 5 sarees for my daughter's wedding trousseau. Unmatched quality and very reasonable pricing compared to big showrooms.",
    rating: 5,
  }
];

const defaultContactInfo = {
  phone: "+91 86886 32684",
  email: "annammatraders98@gmail.com",
  address: "Nagole, Hyderabad, Telangana",
  hours: "Mon Ã¢â‚¬â€œ Sat Ã‚Â· 9:00 AM to 9:00 PM"
};

const defaultLegalPages = {
  privacy: "This Privacy Policy describes how your personal information is collected, used, and shared when you visit or make a purchase from Alankrita.\n\nWe collect Device Information using technologies such as cookies and log files. We use this to screen for potential risk and fraud, and to improve and optimize our Site.",
  terms: "By visiting our site and/ or purchasing something from us, you engage in our Service and agree to be bound by the following terms and conditions. These Terms of Service apply to all users of the site.\n\nWe reserve the right to refuse service to anyone for any reason at any time."
};

const defaultHeroStats = {
  sareesCurated: "500+",
  avgExperience: "5",
  showroomTrips: "0"
};

const defaultSpecialsCategories = [
  { id: "Kanchi Pattu", name: "Kanchi Pattu", subtitle: "The temple weave", desc: "Pure mulberry silk and zari from the looms of Kanchipuram. Heirloom drapes meant to outlive trends." },
  { id: "Banarasi Silk", name: "Banarasi & Bridal", subtitle: "The royal drape", desc: "Intricate brocades and rich silks woven in the holy city of Varanasi, perfect for grand celebrations." },
  { id: "Designer Sarees", name: "Designer Party Wear", subtitle: "Modern elegance", desc: "Contemporary silhouettes and embellished details for the modern woman's festive wardrobe." },
  { id: "Kalamkari", name: "Kalamkari", subtitle: "Art on fabric", desc: "Hand-painted and block-printed stories on pure silk, showcasing the ancient art form of Andhra." },
];

const AdminContext = createContext();

export function AdminProvider({ children }) {
  // --- STATE INITIALIZATION (Defaults while loading) ---
  const [products, setProducts] = useState([]);
  const [productsLoaded, setProductsLoaded] = useState(false);
  const [productsLoadError, setProductsLoadError] = useState(null);
  const [categories, setCategories] = useState([...new Set(CATEGORIES)]);
  const [heroImages, setHeroImages] = useState(defaultHeroImages);
  const [reviews, setReviews] = useState(defaultReviews);
  const [contactInfo, setContactInfo] = useState(defaultContactInfo);
  const [legalPages, setLegalPages] = useState(defaultLegalPages);
  const [offers, setOffers] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [supportFaqs, setSupportFaqs] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [heroStats, setHeroStats] = useState(defaultHeroStats);
  const [specialsCategories, setSpecialsCategories] = useState(defaultSpecialsCategories);

  const [firebaseUser, setFirebaseUser] = useState(null);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [isAuthReady, setIsAuthReady] = useState(false);
  const isAuthenticated = Boolean(firebaseUser);
  const adminEmail = firebaseUser?.email || "";

  useEffect(() => {
    return onAuthStateChanged(auth, async user => {
      setIsAuthReady(false);
      setFirebaseUser(user);
      if (!user) {
        setIsAdminUser(false);
        setIsAuthReady(true);
        return;
      }

      try {
        const token = await getIdTokenResult(user);
        setIsAdminUser(token.claims.admin === true);
      } catch (error) {
        console.error("Could not verify the administrator claim:", error);
        setIsAdminUser(false);
      } finally {
        setIsAuthReady(true);
      }
    });
  }, []);

  // --- FIREBASE SYNC (REAL-TIME LISTENER) ---
  useEffect(() => {
    // Listen to Products
    const unsubProducts = onSnapshot(collection(db, "products"), (snap) => {
      const loadedProducts = snap.docs.map(productDoc => ({ id: productDoc.id, ...productDoc.data() }));
      setProducts(loadedProducts);
      setProductsLoadError(null);
      if (loadedProducts.length > 0 || !snap.metadata.fromCache) {
        setProductsLoaded(true);
      }
    }, (error) => {
      console.error("Failed to load products from Firestore:", error);
      setProductsLoadError(error instanceof Error ? error.message : "Product data could not be loaded.");
      setProductsLoaded(true);
    });

    // Listen to Reviews
    const unsubReviews = onSnapshot(collection(db, "reviews"), (snap) => {
      if (!snap.empty) {
        const fbReviews = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setReviews(fbReviews);
      }
    }, error => console.error("Failed to load reviews from Firestore:", error));

    // Listen to Offers
    const unsubOffers = onSnapshot(collection(db, "offers"), snap => {
      setOffers(snap.docs.map(offerDoc => ({ id: offerDoc.id, ...offerDoc.data() })));
    }, error => console.error("Failed to load offers from Firestore:", error));

    const unsubCoupons = onSnapshot(collection(db, "coupons"), snap => {
      setCoupons(snap.docs.map(couponDoc => ({ id: couponDoc.id, ...couponDoc.data() })));
    }, error => console.error("Failed to load coupons from Firestore:", error));

    const unsubSupportFaqs = onSnapshot(collection(db, "supportFaqs"), snap => {
      setSupportFaqs(snap.docs.map(faqDoc => ({ id: faqDoc.id, ...faqDoc.data() })));
    }, error => console.error("Failed to load support FAQs from Firestore:", error));

    const unsubNotifications = onSnapshot(collection(db, "notifications"), snap => {
      setNotifications(snap.docs.map(notificationDoc => ({ id: notificationDoc.id, ...notificationDoc.data() })));
    }, error => console.error("Failed to load customer notifications from Firestore:", error));

    // Listen to Specials
    const unsubSpecials = onSnapshot(collection(db, "specials"), (snap) => {
      if (!snap.empty) {
        const fbSpecials = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        setSpecialsCategories(fbSpecials);
      }
    }, error => console.error("Failed to load specials from Firestore:", error));

    return () => {
      unsubProducts();
      unsubReviews();
      unsubOffers();
      unsubCoupons();
      unsubSupportFaqs();
      unsubNotifications();
      unsubSpecials();
    };
  }, []);

  useEffect(() => {
    return onSnapshot(doc(db, "settings", "global"), (docSnap) => {
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data.categories) setCategories(data.categories);
        if (data.heroImages) setHeroImages(data.heroImages);
        if (data.contactInfo) setContactInfo(data.contactInfo);
        if (data.legalPages) setLegalPages(data.legalPages);
        if (data.heroStats) setHeroStats(data.heroStats);
      }
    }, error => {
      console.error("Failed to read public Firestore document settings/global. Check that the published rules allow read access to this document:", error);
    });
  }, []);

  // --- FIREBASE ACTIONS ---

  // Products
  const addProduct = async (product) => {
    await setDoc(doc(db, "products", product.id), product);
    setProducts(currentProducts => [
      product,
      ...currentProducts.filter(currentProduct => currentProduct.id !== product.id)
    ]);
  };
  const updateProduct = async (id, updatedProduct) => {
    const previousProduct = products.find(product => product.id === id);
    await updateDoc(doc(db, "products", id), updatedProduct);
    setProducts(currentProducts => currentProducts.map(product => product.id === id ? updatedProduct : product));
    const retainedPaths = new Set([
      updatedProduct.imageStoragePath,
      ...(Array.isArray(updatedProduct.imageStoragePaths) ? updatedProduct.imageStoragePaths : []),
    ]);
    const removedPaths = [
      previousProduct?.imageStoragePath,
      ...(Array.isArray(previousProduct?.imageStoragePaths) ? previousProduct.imageStoragePaths : []),
    ].filter(path => isCatalogStoragePath(path) && !retainedPaths.has(path));
    await deleteCatalogImages(removedPaths);
  };

  const deleteCatalogImages = async paths => {
    await Promise.all([...new Set(paths)].map(async path => {
      try {
        await deleteObject(ref(storage, path));
      } catch (error) {
        if (error?.code !== "storage/object-not-found") {
          console.error(`Catalog image cleanup failed for ${path}:`, error);
        }
      }
    }));
  };

  const deleteProduct = async (id) => {
    const product = products.find(currentProduct => currentProduct.id === id);
    await deleteDoc(doc(db, "products", id));
    setProducts(currentProducts => currentProducts.filter(product => product.id !== id));
    const storagePaths = [
      product?.imageStoragePath,
      ...(Array.isArray(product?.imageStoragePaths) ? product.imageStoragePaths : []),
    ].filter(isCatalogStoragePath);
    await deleteCatalogImages(storagePaths);
  };

  // Settings sync helper
  const updateSettings = async (key, value) => {
    await setDoc(doc(db, "settings", "global"), { [key]: value }, { merge: true });
  };

  // Categories
  const addCategory = async (category) => {
    const newCat = [...categories, category];
    await updateSettings("categories", newCat);
    setCategories(newCat);
  };
  const updateCategory = async (oldCategory, newCategory) => {
    const newCat = categories.map(c => c === oldCategory ? newCategory : c);
    await updateSettings("categories", newCat);
    setCategories(newCat);
  };
  const deleteCategory = async (category) => {
    const newCat = categories.filter(c => c !== category);
    await updateSettings("categories", newCat);
    setCategories(newCat);
  };

  // Hero section
  const updateHeroSection = async (newImages, stats) => {
    await setDoc(doc(db, "settings", "global"), {
      heroImages: newImages,
      heroStats: stats
    }, { merge: true });
    setHeroImages(newImages);
    setHeroStats(stats);
  };

  // Reviews
  const addReview = async (review) => {
    const reviewId = review.id ? String(review.id) : String(Date.now());
    const newReview = { ...review, id: reviewId };
    await setDoc(doc(db, "reviews", reviewId), newReview);
    setReviews(currentReviews => [newReview, ...currentReviews.filter(item => String(item.id) !== reviewId)]);
  };
  const updateReview = async (id, updatedReview) => {
    await updateDoc(doc(db, "reviews", String(id)), updatedReview);
    setReviews(currentReviews => currentReviews.map(review => String(review.id) === String(id) ? updatedReview : review));
  };
  const deleteReview = async (id) => {
    await deleteDoc(doc(db, "reviews", String(id)));
    setReviews(currentReviews => currentReviews.filter(review => String(review.id) !== String(id)));
  };

  // Contact Info
  const updateContactInfo = async (newInfo) => {
    await updateSettings("contactInfo", newInfo);
    setContactInfo(newInfo);
  };

  // Legal Pages
  const updateLegalPages = async (newPages) => {
    await updateSettings("legalPages", newPages);
    setLegalPages(newPages);
  };

  // Offers
  const addOffer = async (offer) => {
    await setDoc(doc(db, "offers", offer.id), offer);
    setOffers(currentOffers => [offer, ...currentOffers.filter(item => item.id !== offer.id)]);
  };
  const updateOffer = async (id, updatedOffer) => {
    await updateDoc(doc(db, "offers", id), updatedOffer);
    setOffers(currentOffers => currentOffers.map(offer => offer.id === id ? updatedOffer : offer));
  };
  const deleteOffer = async (id) => {
    await deleteDoc(doc(db, "offers", id));
    setOffers(currentOffers => currentOffers.filter(offer => offer.id !== id));
  };

  const addCoupon = async coupon => {
    await setDoc(doc(db, "coupons", coupon.id), coupon);
    setCoupons(current => [coupon, ...current.filter(item => item.id !== coupon.id)]);
  };
  const updateCoupon = async (id, updatedCoupon) => {
    await updateDoc(doc(db, "coupons", id), updatedCoupon);
    setCoupons(current => current.map(coupon => coupon.id === id ? updatedCoupon : coupon));
  };
  const deleteCoupon = async id => {
    await deleteDoc(doc(db, "coupons", id));
    setCoupons(current => current.filter(coupon => coupon.id !== id));
  };

  const addSupportFaq = async faq => {
    await setDoc(doc(db, "supportFaqs", faq.id), faq);
    setSupportFaqs(current => [faq, ...current.filter(item => item.id !== faq.id)]);
  };
  const updateSupportFaq = async (id, updatedFaq) => {
    await updateDoc(doc(db, "supportFaqs", id), updatedFaq);
    setSupportFaqs(current => current.map(faq => faq.id === id ? updatedFaq : faq));
  };
  const deleteSupportFaq = async id => {
    await deleteDoc(doc(db, "supportFaqs", id));
    setSupportFaqs(current => current.filter(faq => faq.id !== id));
  };

  const addNotification = async notification => {
    await setDoc(doc(db, "notifications", notification.id), notification);
    setNotifications(current => [notification, ...current.filter(item => item.id !== notification.id)]);
  };
  const updateNotification = async (id, updatedNotification) => {
    await updateDoc(doc(db, "notifications", id), updatedNotification);
    setNotifications(current => current.map(notification => notification.id === id ? updatedNotification : notification));
  };
  const deleteNotification = async id => {
    await deleteDoc(doc(db, "notifications", id));
    setNotifications(current => current.filter(notification => notification.id !== id));
  };

  // Specials Categories
  const addSpecialCategory = async (category) => {
    await setDoc(doc(db, "specials", category.id), category);
    setSpecialsCategories(currentCategories => [...currentCategories.filter(item => item.id !== category.id), category]);
  };
  const updateSpecialCategory = async (id, updated) => {
    await updateDoc(doc(db, "specials", id), updated);
    setSpecialsCategories(currentCategories => currentCategories.map(category => category.id === id ? updated : category));
  };
  const deleteSpecialCategory = async (id) => {
    await deleteDoc(doc(db, "specials", id));
    setSpecialsCategories(currentCategories => currentCategories.filter(category => category.id !== id));
  };

  // Auth
  const login = (email, password) => signInWithEmailAndPassword(auth, email, password);


  const uploadImage = async (file, folder = "site-media") => {
    if (!file) throw new Error("Choose an image to upload.");
    if (!firebaseUser || !isAdminUser) {
      throw new Error("Sign in with an administrator account to upload images.");
    }

    const extensionByType = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
    };
    const extension = extensionByType[file.type];
    if (!extension) {
      throw new Error("Choose a JPEG, PNG, or WebP image.");
    }
    if (file.size === 0 || file.size > 10 * 1024 * 1024) {
      throw new Error("Image files must be smaller than 10 MB.");
    }
    if (!["catalog", "site-media"].includes(folder)) {
      throw new Error("Invalid image destination.");
    }

    const path = `${folder}/${firebaseUser.uid}/${crypto.randomUUID()}.${extension}`;
    const imageRef = ref(storage, path);
    await uploadBytes(imageRef, file, {
      contentType: file.type,
      cacheControl: "public,max-age=31536000,immutable",
    });

    try {
      return { url: await getDownloadURL(imageRef), path };
    } catch (error) {
      try {
        await deleteObject(imageRef);
      } catch (cleanupError) {
        console.error(`Uploaded image cleanup failed for ${path}:`, cleanupError);
      }
      throw error;
    }
  };

  const changePassword = async (currentPassword, newPassword) => {
    const user = auth.currentUser;
    if (!user?.email) throw new Error("No signed-in Firebase account was found.");
    const credential = EmailAuthProvider.credential(user.email, currentPassword);
    await reauthenticateWithCredential(user, credential);
    await updatePassword(user, newPassword);
  };

  const logout = () => signOut(auth);

  return (
    <AdminContext.Provider value={{
      products, productsLoaded, productsLoadError, addProduct, updateProduct, deleteProduct,
      categories, addCategory, updateCategory, deleteCategory,
      heroImages, updateHeroSection,
      reviews, addReview, updateReview, deleteReview,
      contactInfo, updateContactInfo,
      legalPages, updateLegalPages,
      offers, addOffer, updateOffer, deleteOffer,
      coupons, addCoupon, updateCoupon, deleteCoupon,
      supportFaqs, addSupportFaq, updateSupportFaq, deleteSupportFaq,
      notifications, addNotification, updateNotification, deleteNotification,
      heroStats,
      specialsCategories, addSpecialCategory, updateSpecialCategory, deleteSpecialCategory,
      isAuthenticated, isAdminUser, isAuthReady, adminEmail, login, logout, changePassword, uploadImage,
      firebaseUser
    }}>
      {children}
    </AdminContext.Provider>
  );
}

export const useAdmin = () => useContext(AdminContext);


