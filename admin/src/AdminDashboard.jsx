import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { LayoutDashboard, Package, Image as ImageIcon, List, MessageSquare, Settings, LogOut, Plus, Edit2, Trash2, Save, ShieldCheck, Lock, FileText, Tag, Star, Shirt, LoaderCircle, Eye, EyeOff, Users, ClipboardList, Bell, CircleHelp } from "lucide-react";
import { toast } from "sonner";
import { httpsCallable } from "firebase/functions";
import { collection, onSnapshot } from "firebase/firestore";
import { db, functions } from "@/lib/firebase";
import { useAdmin } from "@/context/AdminContext";
import { ALL_DRESS_PRODUCTS, dressCategoryNames } from "@/data/dressProducts";
import { formatPrice, PRODUCTS as DEFAULT_PRODUCTS } from "@/data/products";
import { COLOR_OPTIONS, FABRIC_OPTIONS, OCCASION_OPTIONS } from "@/data/searchOptions";

const customerSiteUrl = import.meta.env.VITE_CUSTOMER_SITE_URL || "/";

const runAdminAction = async (successMessage, operation) => {
  try {
    await operation();
    toast.success(successMessage);
    return true;
  } catch (error) {
    console.error("Admin action failed:", error);
    toast.error("Could not save changes to Firebase", {
      description: error instanceof Error ? error.message : "Check your Firebase connection and rules."
    });
    return false;
  }
};

function useImageUpload(uploadImage, setFormData, field, folder = "site-media") {
  const [isUploading, setIsUploading] = useState(false);

  const handleUpload = async (event) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    setIsUploading(true);
    try {
      const uploaded = await uploadImage(file, folder);
      setFormData(current => ({
        ...current,
        [field]: uploaded.url,
        [`${field}StoragePath`]: uploaded.path,
      }));
      toast.success("Image uploaded to Firebase Storage");
    } catch (error) {
      toast.error("Image upload failed", {
        description: error instanceof Error ? error.message : "Check the image and Firebase Storage permissions.",
      });
    } finally {
      setIsUploading(false);
      input.value = "";
    }
  };

  return { isUploading, handleUpload };
}

function useGalleryUpload(uploadImage, setFormData, folder = "catalog") {
  const [isUploading, setIsUploading] = useState(false);

  const handleUpload = async (event) => {
    const input = event.currentTarget;
    const files = Array.from(input.files || []);
    if (!files.length) return;

    setIsUploading(true);
    try {
      const uploads = [];
      for (const file of files) {
        uploads.push(await uploadImage(file, folder));
      }
      if (uploads.length) {
        setFormData(current => ({
          ...current,
          images: [...(current.images || []), ...uploads.map(upload => upload.url)],
          imageStoragePaths: [...(current.imageStoragePaths || []), ...uploads.map(upload => upload.path)],
        }));
        toast.success(`${uploads.length} gallery image${uploads.length === 1 ? "" : "s"} uploaded to Firebase Storage`);
      }
    } catch (error) {
      toast.error("Gallery upload failed", {
        description: error instanceof Error ? error.message : "Check the image and Firebase Storage permissions.",
      });
    } finally {
      setIsUploading(false);
      input.value = "";
    }
  };

  return { isUploading, handleUpload };
}

export default function AdminDashboard() {
  const { isAuthenticated, isAdminUser, isAuthReady, login, logout } = useAdmin();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("products");

  const tabs = [
    { id: "products", name: "Products", icon: Package },
    { id: "dresses", name: "Dresses", icon: Shirt },
    { id: "categories", name: "Product Categories", icon: List },
    { id: "offers", name: "Combined Offers", icon: Tag },
    { id: "coupons", name: "Coupons", icon: Tag },
    { id: "support", name: "Help & Support", icon: CircleHelp },
    { id: "notifications", name: "Notifications", icon: Bell },
    { id: "specials", name: "Specials Categories", icon: Star },
    { id: "hero", name: "Hero Images", icon: ImageIcon },
    { id: "reviews", name: "Reviews", icon: MessageSquare },
    { id: "legal", name: "Legal Pages", icon: FileText },
    { id: "settings", name: "Site Settings", icon: Settings },
    { id: "users", name: "User Management", icon: Users },
    { id: "orders", name: "Order Manager", icon: ClipboardList },
  ];

  if (!isAuthReady) {
    return (
      <div className="min-h-screen flex items-center justify-center text-gray-600">
        <LoaderCircle size={20} className="animate-spin mr-2" />
        Checking admin session...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <AdminLogin />;
  }
  if (!isAdminUser) {
    return <AdminAccessDenied />;
  }

  return (
    <div className="min-h-screen bg-gray-50 flex">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col fixed h-full z-10">
        <div className="h-16 flex items-center gap-2 px-6 border-b border-gray-200">
          <ShieldCheck size={24} className="text-primary" />
          <span className="font-serif text-xl font-bold text-gray-900">Store Admin</span>
        </div>
        <nav className="flex-1 overflow-y-auto py-6 px-4 space-y-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${isActive ? "bg-primary text-white" : "text-gray-600 hover:bg-gray-100 hover:text-gray-900"
                  }`}
              >
                <Icon size={18} />
                {tab.name}
              </button>
            );
          })}
        </nav>
        <div className="p-4 border-t border-gray-200">
          <a
            href={customerSiteUrl}
            className="w-full flex items-center gap-3 px-3 py-2 text-sm font-medium text-gray-500 hover:bg-gray-100 hover:text-gray-900 rounded-md transition-colors"
          >
            <LogOut size={18} /> Exit to Store
          </a>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-8 ml-64 overflow-y-auto min-h-screen relative">
        <div className="absolute top-8 right-8">
          <button
            onClick={() => logout()}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-red-600 bg-red-50 hover:bg-red-100 rounded-md transition-colors border border-red-100"
          >
            <LogOut size={16} /> Logout
          </button>
        </div>
        <div className="max-w-5xl mx-auto bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden min-h-[80vh] mt-12">
          {activeTab === "products" && <ProductsManager />}
          {activeTab === "dresses" && <DressesManager />}
          {activeTab === "categories" && <CategoriesManager />}
          {activeTab === "offers" && <OffersManager />}
          {activeTab === "coupons" && <CouponsManager />}
          {activeTab === "support" && <SupportFaqManager />}
          {activeTab === "notifications" && <NotificationsManager />}
          {activeTab === "specials" && <SpecialsManager />}
          {activeTab === "hero" && <HeroManager />}
          {activeTab === "reviews" && <ReviewsManager />}
          {activeTab === "legal" && <LegalManager />}
          {activeTab === "settings" && <SettingsManager />}
          {activeTab === "users" && <UsersManager />}
          {activeTab === "orders" && <OrdersManager />}
        </div>
      </main>
    </div>
  );
}

// --- SUB-COMPONENTS ---

function AdminAccessDenied() {
  const { logout } = useAdmin();

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-50 p-6">
      <div className="w-full max-w-md rounded-lg border border-gray-200 bg-white p-8 text-center shadow-sm">
        <ShieldCheck size={36} className="mx-auto mb-4 text-primary" />
        <h1 className="mb-2 font-serif text-2xl font-bold text-gray-900">Administrator access required</h1>
        <p className="mb-6 text-sm leading-6 text-gray-500">This Firebase account does not have the administrator claim. Ask your project administrator to grant access.</p>
        <button onClick={() => logout()} className="rounded-md bg-primary px-5 py-3 text-sm font-medium text-white">Sign out</button>
      </div>
    </div>
  );
}

function AdminLogin() {
  const { login } = useAdmin();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await login(email, password);
      setError("");
    } catch (loginError) {
      setError(loginError.message || "Firebase Authentication failed");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex items-center justify-center p-6">
      <div className="max-w-md w-full bg-white rounded-lg shadow-sm border border-gray-200 p-8 text-center">
        <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mx-auto mb-6">
          <Lock size={32} className="text-primary" />
        </div>
        <h1 className="font-serif text-2xl font-bold text-gray-900 mb-2">Admin Access</h1>
        <p className="text-sm text-gray-500 mb-8">Sign in with your Firebase admin email and password.</p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Admin email"
              className="w-full border border-gray-300 p-3 rounded-md focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-center mb-4"
              autoFocus
            />
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full border border-gray-300 p-3 pr-12 rounded-md focus:outline-none focus:border-primary focus:ring-1 focus:ring-primary text-center"
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                className="absolute inset-y-0 right-3 flex items-center text-gray-500 hover:text-gray-900"
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
          {error && <p className="text-red-500 text-sm">{error}</p>}
          <button type="submit" className="w-full bg-primary text-white py-3 rounded-md font-medium hover:bg-primary/90 transition-colors">
            Login to Dashboard
          </button>
        </form>
        <div className="mt-8">
          <a href={customerSiteUrl} className="text-sm text-gray-500 hover:text-gray-900 flex items-center justify-center gap-2">
            <LogOut size={14} className="rotate-180" /> Return to Store
          </a>
        </div>
      </div>
    </div>
  );
}

function CategoriesManager() {
  const { categories, addCategory, updateCategory, deleteCategory, uploadImage } = useAdmin();
  const [newCategory, setNewCategory] = useState("");
  const [editingCat, setEditingCat] = useState(null);
  const [editValue, setEditValue] = useState("");

  const handleAdd = async (e) => {
    e.preventDefault();
    if (newCategory.trim() && !categories.includes(newCategory.trim())) {
      if (await runAdminAction("Category added", () => addCategory(newCategory.trim()))) {
        setNewCategory("");
      }
    }
  };

  const handleSave = async (oldCat) => {
    if (editValue.trim() && editValue.trim() !== oldCat && !categories.includes(editValue.trim())) {
      if (!await runAdminAction("Category updated", () => updateCategory(oldCat, editValue.trim()))) return;
    }
    setEditingCat(null);
  };

  const handleDelete = async (category) => {
    await runAdminAction("Category deleted", () => deleteCategory(category));
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-serif text-primary">Manage Categories</h2>
      </div>

      <form onSubmit={handleAdd} className="flex gap-4 mb-8 bg-gray-50 p-4 rounded-lg border border-gray-100">
        <input
          type="text"
          value={newCategory}
          onChange={(e) => setNewCategory(e.target.value)}
          placeholder="New category name..."
          className="flex-1 p-2 border rounded focus:ring-2 focus:ring-primary/20 outline-none"
          required
        />
        <button type="submit" className="bg-primary text-white px-6 py-2 rounded font-medium hover:bg-primary/90 transition-colors flex items-center gap-2">
          <Plus size={18} /> Add Category
        </button>
      </form>

      <div className="space-y-3">
        {categories.map((cat, i) => (
          <div key={i} className="flex items-center justify-between p-4 border rounded-lg hover:border-primary/30 transition-colors bg-white shadow-sm">
            {editingCat === cat ? (
              <input
                type="text"
                autoFocus
                value={editValue}
                onChange={(e) => setEditValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSave(cat)}
                className="flex-1 p-1.5 border rounded mr-4 focus:ring-2 focus:ring-primary/20 outline-none"
              />
            ) : (
              <span className="font-medium text-gray-800">{cat}</span>
            )}

            <div className="flex items-center gap-2">
              {editingCat === cat ? (
                <button onClick={() => handleSave(cat)} className="text-green-600 hover:bg-green-50 p-2 rounded transition-colors" title="Save">
                  <Save size={18} />
                </button>
              ) : (
                <button
                  onClick={() => { setEditingCat(cat); setEditValue(cat); }}
                  className="text-blue-600 hover:bg-blue-50 p-2 rounded transition-colors" title="Edit"
                >
                  <Edit2 size={18} />
                </button>
              )}
              <button onClick={() => handleDelete(cat)} className="text-red-600 hover:bg-red-50 p-2 rounded transition-colors" title="Delete">
                <Trash2 size={18} />
              </button>
            </div>
          </div>
        ))}
        {categories.length === 0 && (
          <div className="text-center py-10 text-gray-500 bg-gray-50 rounded-lg border border-dashed">
            No categories found. Add one above.
          </div>
        )}
      </div>
    </div>
  );
}

function ProductsManager() {
  const { products, addProduct, updateProduct, deleteProduct, categories, uploadImage } = useAdmin();
  const filteredProducts = products.filter(p => !dressCategoryNames.includes(p.category));
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({});
  const [isAdding, setIsAdding] = useState(false);
  const { isUploading: isUploadingImage, handleUpload: handleImageUpload } = useImageUpload(uploadImage, setFormData, "image", "catalog");
  const { isUploading: isUploadingGallery, handleUpload: handleGalleryUpload } = useGalleryUpload(uploadImage, setFormData);

  const handleEdit = (product) => {
    setEditingId(product.id);
    setFormData(product);
    setIsAdding(false);
  };

  const handleAdd = () => {
    setEditingId("new");
    setIsAdding(true);
    const firstCategory = categories[0];
    const catName = typeof firstCategory === 'string' ? firstCategory : (firstCategory?.name || firstCategory?.id || '');

    setFormData({
      id: "saree-" + Date.now(),
      name: "",
      price: 0,
      category: catName,
      image: "",
      description: "",
      fabric: "",
      color: "",
      occasion: "",
      images: [],
      blouseDetails: "",
      weave: "",
      washCare: "",
      deliveryEstimate: "48 hours",
      deliveryInfo: "",
      returnPolicy: "",
      isNew: false,
      isFeatured: false,
      stock: 10
    });
  };


  const handleSave = async () => {
    const saved = await runAdminAction(isAdding ? "Product added" : "Product updated", async () => {
      if (isAdding) {
        await addProduct(formData);
      } else {
        await updateProduct(formData.id, formData);
      }
    });
    if (saved) {
      setEditingId(null);
      setIsAdding(false);
    }
  };

  const handleDelete = async (id) => {
    await runAdminAction("Product deleted", () => deleteProduct(id));
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-serif text-gray-900">Manage Products</h2>
        <button onClick={handleAdd} className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-sm text-sm font-medium hover:bg-primary/90">
          <Plus size={16} /> Add Product
        </button>
      </div>

      {editingId && (
        <div className="mb-8 bg-gray-50 p-6 rounded-md border border-gray-200">
          <h3 className="text-lg font-medium mb-4">{isAdding ? "Add New Product" : "Edit Product"}</h3>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Name</label><input type="text" className="w-full border p-2 rounded" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Price (₹)</label><input type="number" className="w-full border p-2 rounded" value={formData.price} onChange={e => setFormData({ ...formData, price: Number(e.target.value) })} /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Category</label><select className="w-full border p-2 rounded" value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })}>{categories.map((c, i) => { const cName = typeof c === 'string' ? c : (c.name || c.id || `cat-${i}`); return <option key={cName} value={cName}>{cName}</option> })}</select></div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Main Product Image</label>
              <div className="flex items-center gap-3">
                {formData.image && <img src={formData.image} alt="" className="h-16 w-16 rounded object-cover border" />}
                <label className={`bg-primary text-white rounded px-4 py-2 flex items-center justify-center gap-2 relative transition flex-shrink-0 text-sm font-medium ${isUploadingImage ? "opacity-70 cursor-wait" : "cursor-pointer hover:bg-primary/90"}`}>
                  {isUploadingImage && <LoaderCircle size={16} className="animate-spin" />}
                  {isUploadingImage ? "Uploading..." : "Upload"}
                  <input type="file" accept="image/*" disabled={isUploadingImage} className="hidden" onChange={handleImageUpload} />
                </label>
              </div>
            </div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Availability</label><select className="w-full border p-2 rounded" value={(formData.stock || 0) > 0 ? "available" : "unavailable"} onChange={e => setFormData({ ...formData, stock: e.target.value === "available" ? 10 : 0 })}><option value="available">In stock</option><option value="unavailable">Out of stock</option></select></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Fabric</label><select className="w-full border p-2 rounded" value={Array.isArray(formData.fabric) ? formData.fabric[0] : (formData.fabric || "")} onChange={e => setFormData({ ...formData, fabric: e.target.value })}><option value="">Select fabric</option>{FABRIC_OPTIONS.map(value => <option key={value} value={value}>{value}</option>)}</select></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Color</label><select className="w-full border p-2 rounded" value={Array.isArray(formData.color) ? formData.color[0] : (formData.color || "")} onChange={e => setFormData({ ...formData, color: e.target.value })}><option value="">Select color</option>{COLOR_OPTIONS.map(value => <option key={value} value={value}>{value}</option>)}</select></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Occasion</label><select className="w-full border p-2 rounded" value={Array.isArray(formData.occasion) ? formData.occasion[0] : (formData.occasion || "")} onChange={e => setFormData({ ...formData, occasion: e.target.value })}><option value="">Select occasion</option>{OCCASION_OPTIONS.map(value => <option key={value} value={value}>{value}</option>)}</select></div>
            <div className="col-span-2">
              <label className="block text-xs font-bold text-gray-600 mb-2">Additional Product Images</label>
              <div className="flex flex-wrap gap-3">
                {(formData.images || []).map((url, index) => (
                  <div key={`${url}-${index}`} className="relative h-20 w-20">
                    <img src={url} alt={`Gallery ${index + 1}`} className="h-full w-full rounded object-cover border" />
                    <button type="button" onClick={() => setFormData(current => ({
                      ...current,
                      images: current.images.filter((_, imageIndex) => imageIndex !== index),
                      imageStoragePaths: (current.imageStoragePaths || []).filter((_, imageIndex) => imageIndex !== index),
                    }))} className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[11px] text-white" aria-label="Remove gallery image">×</button>
                  </div>
                ))}
                <label className={`flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded border border-dashed border-gray-400 text-xs text-gray-600 ${isUploadingGallery ? "opacity-70" : "hover:border-primary hover:text-primary"}`}>
                  {isUploadingGallery ? <LoaderCircle size={18} className="animate-spin" /> : <Plus size={18} />}
                  <span className="mt-1">{isUploadingGallery ? "Uploading" : "Add images"}</span>
                  <input type="file" accept="image/*" multiple disabled={isUploadingGallery} className="hidden" onChange={handleGalleryUpload} />
                </label>
              </div>
            </div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Blouse Details</label><input type="text" className="w-full border p-2 rounded" value={formData.blouseDetails || ""} onChange={e => setFormData({ ...formData, blouseDetails: e.target.value })} placeholder="Included blouse piece, running blouse..." /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Weave</label><input type="text" className="w-full border p-2 rounded" value={formData.weave || ""} onChange={e => setFormData({ ...formData, weave: e.target.value })} placeholder="Handloom, machine woven..." /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Wash Care</label><input type="text" className="w-full border p-2 rounded" value={formData.washCare || ""} onChange={e => setFormData({ ...formData, washCare: e.target.value })} placeholder="Dry clean only" /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Delivery Estimate</label><input type="text" className="w-full border p-2 rounded" value={formData.deliveryEstimate || ""} onChange={e => setFormData({ ...formData, deliveryEstimate: e.target.value })} placeholder="2–5 business days" /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Delivery Information</label><input type="text" className="w-full border p-2 rounded" value={formData.deliveryInfo || ""} onChange={e => setFormData({ ...formData, deliveryInfo: e.target.value })} placeholder="Free delivery within Hyderabad" /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Return / Exchange Policy</label><input type="text" className="w-full border p-2 rounded" value={formData.returnPolicy || ""} onChange={e => setFormData({ ...formData, returnPolicy: e.target.value })} placeholder="Exchange within 7 days" /></div>
            <div className="flex items-center gap-4 mt-6">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={formData.isNew} onChange={e => setFormData({ ...formData, isNew: e.target.checked })} /> New Arrival</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={formData.isFeatured} onChange={e => setFormData({ ...formData, isFeatured: e.target.checked })} /> Featured Masterpiece</label>
            </div>
            <div className="col-span-2"><label className="block text-xs font-bold text-gray-600 mb-1">Description</label><textarea rows={3} className="w-full border p-2 rounded" value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} /></div>
          </div>
          <div className="mt-4 flex justify-end gap-3">
            <button onClick={() => setEditingId(null)} className="px-4 py-2 border text-gray-600 rounded text-sm">Cancel</button>
            <button onClick={handleSave} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded text-sm"><Save size={16} /> Save</button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-100 text-gray-600 text-sm">
              <th className="p-3">Image</th>
              <th className="p-3">Name</th>
              <th className="p-3">Price</th>
              <th className="p-3">Category</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filteredProducts.map(p => (
              <tr key={p.id} className="hover:bg-gray-50">
                <td className="p-3"><img src={p.image} className="w-12 h-16 object-cover rounded" alt="" /></td>
                <td className="p-3 font-medium text-gray-900">{p.name} {p.isNew && <span className="ml-2 text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded">NEW</span>} {p.isFeatured && <span className="ml-2 text-[10px] bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded">FEATURED</span>}</td>
                <td className="p-3 text-gray-600">₹{p.price}</td>
                <td className="p-3 text-gray-600">{p.category}</td>
                <td className="p-3 text-right">
                  <button onClick={() => handleEdit(p)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded mr-2"><Edit2 size={16} /></button>
                  <button onClick={() => handleDelete(p.id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded"><Trash2 size={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DressesManager() {
  const { products, addProduct, updateProduct, deleteProduct, categories, uploadImage } = useAdmin();
  const filteredProducts = products.filter(p => dressCategoryNames.includes(p.category));
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({});
  const [isAdding, setIsAdding] = useState(false);
  const { isUploading: isUploadingImage, handleUpload: handleImageUpload } = useImageUpload(uploadImage, setFormData, "image", "catalog");
  const { isUploading: isUploadingGallery, handleUpload: handleGalleryUpload } = useGalleryUpload(uploadImage, setFormData);

  const handleEdit = (product) => {
    setEditingId(product.id);
    setFormData(product);
    setIsAdding(false);
  };

  const handleAdd = () => {
    setEditingId("new");
    setIsAdding(true);
    const firstCategory = dressCategoryNames[0];
    const catName = typeof firstCategory === 'string' ? firstCategory : (firstCategory?.name || firstCategory?.id || '');

    setFormData({
      id: "dress-" + Date.now(),
      name: "",
      price: 0,
      category: catName,
      image: "",
      description: "",
      fabric: "",
      color: "",
      occasion: "",
      images: [],
      blouseDetails: "",
      weave: "",
      washCare: "",
      deliveryEstimate: "48 hours",
      deliveryInfo: "",
      returnPolicy: "",
      isNew: false,
      isFeatured: false,
      stock: 10
    });
  };


  const handleSave = async () => {
    const saved = await runAdminAction(isAdding ? "Dress added" : "Dress updated", async () => {
      if (isAdding) {
        await addProduct(formData);
      } else {
        await updateProduct(formData.id, formData);
      }
    });
    if (saved) {
      setEditingId(null);
      setIsAdding(false);
    }
  };

  const handleDelete = async (id) => {
    await runAdminAction("Dress deleted", () => deleteProduct(id));
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-serif text-gray-900">Manage Dresses</h2>
        <button onClick={handleAdd} className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-sm text-sm font-medium hover:bg-primary/90">
          <Plus size={16} /> Add Dress
        </button>
      </div>

      {editingId && (
        <div className="mb-8 bg-gray-50 p-6 rounded-md border border-gray-200">
          <h3 className="text-lg font-medium mb-4">{isAdding ? "Add New Product" : "Edit Product"}</h3>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Name</label><input type="text" className="w-full border p-2 rounded" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Price (₹)</label><input type="number" className="w-full border p-2 rounded" value={formData.price} onChange={e => setFormData({ ...formData, price: Number(e.target.value) })} /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Category</label><select className="w-full border p-2 rounded" value={formData.category} onChange={e => setFormData({ ...formData, category: e.target.value })}>{dressCategoryNames.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
            <div>
              <label className="block text-xs font-bold text-gray-600 mb-1">Main Dress Image</label>
              <div className="flex items-center gap-3">
                {formData.image && <img src={formData.image} alt="" className="h-16 w-16 rounded object-cover border" />}
                <label className={`bg-primary text-white rounded px-4 py-2 flex items-center justify-center gap-2 relative transition flex-shrink-0 text-sm font-medium ${isUploadingImage ? "opacity-70 cursor-wait" : "cursor-pointer hover:bg-primary/90"}`}>
                  {isUploadingImage && <LoaderCircle size={16} className="animate-spin" />}
                  {isUploadingImage ? "Uploading..." : "Upload"}
                  <input type="file" accept="image/*" disabled={isUploadingImage} className="hidden" onChange={handleImageUpload} />
                </label>
              </div>
            </div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Availability</label><select className="w-full border p-2 rounded" value={(formData.stock || 0) > 0 ? "available" : "unavailable"} onChange={e => setFormData({ ...formData, stock: e.target.value === "available" ? 10 : 0 })}><option value="available">In stock</option><option value="unavailable">Out of stock</option></select></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Fabric</label><select className="w-full border p-2 rounded" value={Array.isArray(formData.fabric) ? formData.fabric[0] : (formData.fabric || "")} onChange={e => setFormData({ ...formData, fabric: e.target.value })}><option value="">Select fabric</option>{FABRIC_OPTIONS.map(value => <option key={value} value={value}>{value}</option>)}</select></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Color</label><select className="w-full border p-2 rounded" value={Array.isArray(formData.color) ? formData.color[0] : (formData.color || "")} onChange={e => setFormData({ ...formData, color: e.target.value })}><option value="">Select color</option>{COLOR_OPTIONS.map(value => <option key={value} value={value}>{value}</option>)}</select></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Occasion</label><select className="w-full border p-2 rounded" value={Array.isArray(formData.occasion) ? formData.occasion[0] : (formData.occasion || "")} onChange={e => setFormData({ ...formData, occasion: e.target.value })}><option value="">Select occasion</option>{OCCASION_OPTIONS.map(value => <option key={value} value={value}>{value}</option>)}</select></div>
            <div className="col-span-2">
              <label className="block text-xs font-bold text-gray-600 mb-2">Additional Dress Images</label>
              <div className="flex flex-wrap gap-3">
                {(formData.images || []).map((url, index) => (
                  <div key={`${url}-${index}`} className="relative h-20 w-20">
                    <img src={url} alt={`Gallery ${index + 1}`} className="h-full w-full rounded object-cover border" />
                    <button type="button" onClick={() => setFormData(current => ({ ...current, images: current.images.filter((_, imageIndex) => imageIndex !== index) }))} className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-[11px] text-white" aria-label="Remove gallery image">×</button>
                  </div>
                ))}
                <label className={`flex h-20 w-20 cursor-pointer flex-col items-center justify-center rounded border border-dashed border-gray-400 text-xs text-gray-600 ${isUploadingGallery ? "opacity-70" : "hover:border-primary hover:text-primary"}`}>
                  {isUploadingGallery ? <LoaderCircle size={18} className="animate-spin" /> : <Plus size={18} />}
                  <span className="mt-1">{isUploadingGallery ? "Uploading" : "Add images"}</span>
                  <input type="file" accept="image/*" multiple disabled={isUploadingGallery} className="hidden" onChange={handleGalleryUpload} />
                </label>
              </div>
            </div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Blouse Details</label><input type="text" className="w-full border p-2 rounded" value={formData.blouseDetails || ""} onChange={e => setFormData({ ...formData, blouseDetails: e.target.value })} placeholder="Included blouse piece, running blouse..." /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Weave</label><input type="text" className="w-full border p-2 rounded" value={formData.weave || ""} onChange={e => setFormData({ ...formData, weave: e.target.value })} placeholder="Handloom, machine woven..." /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Wash Care</label><input type="text" className="w-full border p-2 rounded" value={formData.washCare || ""} onChange={e => setFormData({ ...formData, washCare: e.target.value })} placeholder="Dry clean only" /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Delivery Estimate</label><input type="text" className="w-full border p-2 rounded" value={formData.deliveryEstimate || ""} onChange={e => setFormData({ ...formData, deliveryEstimate: e.target.value })} placeholder="2–5 business days" /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Delivery Information</label><input type="text" className="w-full border p-2 rounded" value={formData.deliveryInfo || ""} onChange={e => setFormData({ ...formData, deliveryInfo: e.target.value })} placeholder="Free delivery within Hyderabad" /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Return / Exchange Policy</label><input type="text" className="w-full border p-2 rounded" value={formData.returnPolicy || ""} onChange={e => setFormData({ ...formData, returnPolicy: e.target.value })} placeholder="Exchange within 7 days" /></div>
            <div className="flex items-center gap-4 mt-6">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={formData.isNew} onChange={e => setFormData({ ...formData, isNew: e.target.checked })} /> New Arrival</label>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={formData.isFeatured} onChange={e => setFormData({ ...formData, isFeatured: e.target.checked })} /> Featured Masterpiece</label>
            </div>
            <div className="col-span-2"><label className="block text-xs font-bold text-gray-600 mb-1">Description</label><textarea rows={3} className="w-full border p-2 rounded" value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} /></div>
          </div>
          <div className="mt-4 flex justify-end gap-3">
            <button onClick={() => setEditingId(null)} className="px-4 py-2 border text-gray-600 rounded text-sm">Cancel</button>
            <button onClick={handleSave} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded text-sm"><Save size={16} /> Save</button>
          </div>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-gray-100 text-gray-600 text-sm">
              <th className="p-3">Image</th>
              <th className="p-3">Name</th>
              <th className="p-3">Price</th>
              <th className="p-3">Category</th>
              <th className="p-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {filteredProducts.map(p => (
              <tr key={p.id} className="hover:bg-gray-50">
                <td className="p-3"><img src={p.image} className="w-12 h-16 object-cover rounded" alt="" /></td>
                <td className="p-3 font-medium text-gray-900">{p.name} {p.isNew && <span className="ml-2 text-[10px] bg-blue-100 text-blue-800 px-2 py-0.5 rounded">NEW</span>} {p.isFeatured && <span className="ml-2 text-[10px] bg-yellow-100 text-yellow-800 px-2 py-0.5 rounded">FEATURED</span>}</td>
                <td className="p-3 text-gray-600">₹{p.price}</td>
                <td className="p-3 text-gray-600">{p.category}</td>
                <td className="p-3 text-right">
                  <button onClick={() => handleEdit(p)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded mr-2"><Edit2 size={16} /></button>
                  <button onClick={() => handleDelete(p.id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded"><Trash2 size={16} /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}


function HeroManager() {
  const { heroImages, updateHeroSection, heroStats, uploadImage } = useAdmin();
  const [images, setImages] = useState(heroImages);
  const [stats, setStats] = useState(heroStats || { sareesCurated: "500+", avgExperience: "5", showroomTrips: "0" });

  useEffect(() => {
    setImages(heroImages);
  }, [heroImages]);

  useEffect(() => {
    setStats(heroStats);
  }, [heroStats]);

  const handleSave = async () => {
    await runAdminAction("Hero section updated", () => updateHeroSection(images, stats));
  };

  return (
    <div className="p-6">
      <h2 className="text-2xl font-serif text-gray-900 mb-6">Manage Hero Images</h2>
      <p className="text-sm text-gray-500 mb-6">Provide 3 image URLs to display in the continuous rotating carousel on the homepage.</p>

      <div className="space-y-6">
        {images.map((img, i) => (
          <div key={i} className="flex gap-4 items-start">
            <div className="w-24 h-32 bg-gray-200 rounded overflow-hidden shrink-0">
              <img src={img} alt="" className="w-full h-full object-cover" />
            </div>
            <div className="flex-1">
              <label className="block text-xs font-bold text-gray-600 mb-1">Image {i + 1} URL</label>
              <input
                type="text"
                className="w-full border p-2 rounded"
                value={img}
                onChange={(e) => {
                  const newImgs = [...images];
                  newImgs[i] = e.target.value;
                  setImages(newImgs);
                }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="mt-10 border-t pt-8">
        <h3 className="text-xl font-serif text-gray-900 mb-6">Manage Hero Stats</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Sarees Curated (e.g. 500+)</label>
            <input type="text" className="w-full border p-2 rounded" value={stats.sareesCurated} onChange={e => setStats({ ...stats, sareesCurated: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Avg. Experience (e.g. 5)</label>
            <input type="text" className="w-full border p-2 rounded" value={stats.avgExperience} onChange={e => setStats({ ...stats, avgExperience: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Showroom Trips (e.g. 0)</label>
            <input type="text" className="w-full border p-2 rounded" value={stats.showroomTrips} onChange={e => setStats({ ...stats, showroomTrips: e.target.value })} />
          </div>
        </div>
      </div>

      <div className="mt-8 border-t pt-6">
        <button onClick={handleSave} className="flex items-center gap-2 px-6 py-2 bg-primary text-white rounded font-medium hover:bg-primary/90">
          <Save size={18} /> Update Hero Section
        </button>
      </div>
    </div>
  );
}

function ReviewsManager() {
  const { reviews, addReview, updateReview, deleteReview, uploadImage } = useAdmin();
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({});
  const [isAdding, setIsAdding] = useState(false);
  const { isUploading: isUploadingImage, handleUpload: handleImageUpload } = useImageUpload(uploadImage, setFormData, "thumbnail");

  const handleEdit = (r) => { setEditingId(r.id); setFormData(r); setIsAdding(false); };
  const handleAdd = () => { setEditingId("new"); setIsAdding(true); setFormData({ id: Date.now(), name: "", location: "", content: "", rating: 5, type: "text", thumbnail: "" }); };

  const handleSave = async () => {
    const saved = await runAdminAction(isAdding ? "Review added" : "Review updated", () =>
      isAdding ? addReview(formData) : updateReview(formData.id, formData)
    );
    if (saved) {
      setEditingId(null);
      setIsAdding(false);
    }
  };

  const handleDelete = async (id) => {
    await runAdminAction("Review deleted", () => deleteReview(id));
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-serif text-gray-900">Manage Reviews</h2>
        <button onClick={handleAdd} className="flex items-center gap-2 bg-primary text-white px-4 py-2 rounded-sm text-sm font-medium hover:bg-primary/90">
          <Plus size={16} /> Add Review
        </button>
      </div>

      {editingId && (
        <div className="mb-8 bg-gray-50 p-6 rounded-md border border-gray-200">
          <h3 className="text-lg font-medium mb-4">{isAdding ? "Add New Review" : "Edit Review"}</h3>
          <div className="grid grid-cols-2 gap-4">
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Customer Name</label><input type="text" className="w-full border p-2 rounded" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Location</label><input type="text" className="w-full border p-2 rounded" value={formData.location} onChange={e => setFormData({ ...formData, location: e.target.value })} /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Rating (1-5)</label><input type="number" min="1" max="5" className="w-full border p-2 rounded" value={formData.rating} onChange={e => setFormData({ ...formData, rating: Number(e.target.value) })} /></div>
            <div><label className="block text-xs font-bold text-gray-600 mb-1">Type (text/photo/video)</label><select className="w-full border p-2 rounded" value={formData.type} onChange={e => setFormData({ ...formData, type: e.target.value })}><option value="text">Text</option><option value="photo">Photo</option><option value="video">Video</option></select></div>
            {formData.type !== "text" && <div className="col-span-2">
              <label className="block text-xs font-bold text-gray-600 mb-1">Image/Video Thumbnail URL or Upload</label>
              <div className="flex gap-2">
                <input type="text" className="flex-1 border p-2 rounded min-w-0" value={formData.thumbnail} onChange={e => setFormData({ ...formData, thumbnail: e.target.value })} placeholder="https://..." />
                <label className={`bg-primary text-white rounded px-4 py-2 flex items-center justify-center gap-2 relative transition flex-shrink-0 text-sm font-medium ${isUploadingImage ? "opacity-70 cursor-wait" : "cursor-pointer hover:bg-primary/90"}`}>
                  {isUploadingImage && <LoaderCircle size={16} className="animate-spin" />}
                  {isUploadingImage ? "Uploading..." : "Upload"}
                  <input type="file" accept="image/*" disabled={isUploadingImage} className="hidden" onChange={handleImageUpload} />
                </label>
              </div>
            </div>}
            <div className="col-span-2"><label className="block text-xs font-bold text-gray-600 mb-1">Review Content</label><textarea rows={3} className="w-full border p-2 rounded" value={formData.content} onChange={e => setFormData({ ...formData, content: e.target.value })} /></div>
          </div>
          <div className="mt-4 flex justify-end gap-3">
            <button onClick={() => setEditingId(null)} className="px-4 py-2 border text-gray-600 rounded text-sm">Cancel</button>
            <button onClick={handleSave} className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded text-sm"><Save size={16} /> Save</button>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {reviews.map(r => (
          <div key={r.id} className="p-4 border rounded-md flex justify-between items-start hover:bg-gray-50">
            <div>
              <div className="font-bold text-gray-900">{r.name} <span className="text-sm font-normal text-gray-500 ml-2">{r.location}</span></div>
              <div className="text-yellow-500 text-sm my-1">{"â˜…".repeat(r.rating)}{"â˜†".repeat(5 - r.rating)}</div>
              <p className="text-gray-600 text-sm mt-2 italic">"{r.content}"</p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button onClick={() => handleEdit(r)} className="p-1.5 text-blue-600 hover:bg-blue-50 rounded"><Edit2 size={16} /></button>
              <button onClick={() => handleDelete(r.id)} className="p-1.5 text-red-600 hover:bg-red-50 rounded"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function SettingsManager() {
  const { addProduct, changePassword, adminEmail, updateContactInfo, contactInfo, uploadImage } = useAdmin();

  const [info, setInfo] = useState(contactInfo || { phone: "", email: "", address: "", hours: "" });
  const [passData, setPassData] = useState({ current: '', newPass: '', confirm: '' });
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const [isSeeding, setIsSeeding] = useState(false);

  useEffect(() => {
    setInfo(contactInfo);
  }, [contactInfo]);

  const handleSave = async () => {
    try {
      await updateContactInfo(info);
      toast.success("Site settings saved to Firebase");
    } catch (error) {
      toast.error("Failed to save site settings", {
        description: error instanceof Error ? error.message : "Check your Firestore rules and connection."
      });
    }
  };

  const handleChangePassword = async () => {
    if (passData.newPass.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }
    if (passData.newPass !== passData.confirm) {
      toast.error("New passwords do not match");
      return;
    }

    setIsChangingPassword(true);
    try {
      await changePassword(passData.current, passData.newPass);
      toast.success("Firebase account password changed");
      setPassData({ current: "", newPass: "", confirm: "" });
    } catch (error) {
      toast.error("Failed to change Firebase password", {
        description: error instanceof Error ? error.message : "Check the current password and try again."
      });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleSeedDatabase = async () => {
    setIsSeeding(true);
    const productsToSeed = [...DEFAULT_PRODUCTS, ...ALL_DRESS_PRODUCTS];
    try {
      await Promise.all(productsToSeed.map(product => addProduct(product)));
      toast.success(`Uploaded ${productsToSeed.length} products to Firestore`);
    } catch (error) {
      toast.error("Failed to seed products", {
        description: error instanceof Error ? error.message : "Check your Firestore rules and connection."
      });
    } finally {
      setIsSeeding(false);
    }
  };

  return (
    <div className="p-6">
      <h2 className="text-2xl font-serif text-gray-900 mb-6">Site Settings</h2>
      <p className="text-sm text-gray-500 mb-6">Changes are saved to Firebase and shared with the storefront.</p>

      <div className="space-y-4 max-w-xl">
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-1">WhatsApp / Phone Number</label>
          <input type="text" className="w-full border p-2 rounded" value={info.phone} onChange={e => setInfo({ ...info, phone: e.target.value })} />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-1">Store Email Address</label>
          <input type="text" className="w-full border p-2 rounded" value={info.email} onChange={e => setInfo({ ...info, email: e.target.value })} />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-1">Store Address</label>
          <input type="text" className="w-full border p-2 rounded" value={info.address} onChange={e => setInfo({ ...info, address: e.target.value })} />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-1">Business Hours</label>
          <input type="text" className="w-full border p-2 rounded" value={info.hours} onChange={e => setInfo({ ...info, hours: e.target.value })} />
        </div>
      </div>

      <div className="mt-8 border-t pt-6">
        <button onClick={handleSave} className="flex items-center gap-2 px-6 py-2 bg-primary text-white rounded font-medium hover:bg-primary/90">
          Update Contact Info
        </button>
      </div>

      <div className="bg-white p-6 rounded-lg shadow-sm border border-gray-200 mt-12">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Security & Password</h3>
        <p className="text-sm text-gray-600 mb-4">Firebase Authentication account: {adminEmail || "Not signed in"}</p>
        <div className="space-y-4 max-w-xl">
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Current Password</label>
            <input type="password" autoComplete="current-password" placeholder="Enter current password" className="w-full border p-2 rounded" value={passData.current} onChange={e => setPassData({ ...passData, current: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">New Password</label>
            <input type="password" autoComplete="new-password" placeholder="Enter new password" className="w-full border p-2 rounded" value={passData.newPass} onChange={e => setPassData({ ...passData, newPass: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Confirm New Password</label>
            <input type="password" autoComplete="new-password" placeholder="Confirm new password" className="w-full border p-2 rounded" value={passData.confirm} onChange={e => setPassData({ ...passData, confirm: e.target.value })} />
          </div>
          <button
            onClick={handleChangePassword}
            disabled={isChangingPassword || !passData.current || !passData.newPass || !passData.confirm}
            className="mt-2 px-4 py-2 bg-gray-900 text-white rounded font-medium hover:bg-black transition disabled:opacity-50"
          >
            {isChangingPassword ? "Changing Password..." : "Change Firebase Password"}
          </button>
        </div>
      </div>

      <div className="bg-gray-100 p-6 rounded-lg shadow-sm border border-gray-200 mt-12">
        <h3 className="text-lg font-bold text-gray-900 mb-4">Database Operations</h3>
        <p className="text-sm text-gray-600 mb-4">Upload the built-in saree and dress catalog to Firestore. Existing documents with matching IDs will be replaced.</p>
        <button
          onClick={handleSeedDatabase}
          disabled={isSeeding}
          className="px-4 py-2 bg-blue-600 text-white rounded font-medium disabled:opacity-50 hover:bg-blue-700 transition"
        >
          {isSeeding ? "Seeding Database..." : "Seed Database to Firebase"}
        </button>
      </div>
    </div>
  );
}

function LegalManager() {
  const { legalPages, updateLegalPages } = useAdmin();
  const [pages, setPages] = useState(legalPages);

  useEffect(() => {
    setPages(legalPages);
  }, [legalPages]);

  const handleSave = async () => {
    await runAdminAction("Legal pages updated", () => updateLegalPages(pages));
  };

  return (
    <div className="p-6">
      <h2 className="text-2xl font-serif text-gray-900 mb-6">Manage Legal Pages</h2>

      <div className="space-y-8">
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-2 uppercase tracking-wider">Privacy Policy</label>
          <textarea
            rows={10}
            className="w-full border p-4 rounded text-sm font-serif leading-relaxed"
            value={pages.privacy}
            onChange={e => setPages({ ...pages, privacy: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-600 mb-2 uppercase tracking-wider">Terms of Service</label>
          <textarea
            rows={10}
            className="w-full border p-4 rounded text-sm font-serif leading-relaxed"
            value={pages.terms}
            onChange={e => setPages({ ...pages, terms: e.target.value })}
          />
        </div>
      </div>

      <div className="mt-8 border-t pt-6">
        <button onClick={handleSave} className="flex items-center gap-2 px-6 py-2 bg-primary text-white rounded font-medium hover:bg-primary/90">
          <Save size={18} /> Update Legal Pages
        </button>
      </div>
    </div>
  );
}

function OffersManager() {
  const { offers, addOffer, updateOffer, deleteOffer, uploadImage } = useAdmin();
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ title: "", description: "", image: "", isActive: true });
  const { isUploading: isUploadingImage, handleUpload: handleImageUpload } = useImageUpload(uploadImage, setFormData, "image");

  const resetForm = () => {
    setFormData({ title: "", description: "", image: "", isActive: true });
    setEditingId(null);
  };


  const handleSave = async () => {
    if (!formData.title || !formData.image) return;

    const saved = await runAdminAction(editingId ? "Offer updated" : "Offer added", () => {
      if (editingId) {
        return updateOffer(editingId, { ...formData, id: editingId });
      }
      return addOffer({ ...formData, id: `offer-${Date.now()}` });
    });
    if (saved) resetForm();
  };

  const handleDelete = async (id) => {
    await runAdminAction("Offer deleted", () => deleteOffer(id));
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h2 className="text-2xl font-serif text-gray-900">Manage Combined Offers</h2>
        <button onClick={resetForm} className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded text-sm hover:bg-primary/90">
          <Plus size={16} /> New Offer
        </button>
      </div>

      {/* Form */}
      <div className="bg-gray-50 p-6 rounded-lg mb-8 border border-gray-200">
        <h3 className="font-bold mb-4">{editingId ? "Edit Offer" : "Add New Offer"}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <input type="text" placeholder="Offer Title" className="border p-2 rounded" value={formData.title} onChange={e => setFormData({ ...formData, title: e.target.value })} />
          <div className="flex gap-2">
            <input type="text" placeholder="Image URL (e.g. https://...)" className="flex-1 border p-2 rounded min-w-0" value={formData.image} onChange={e => setFormData({ ...formData, image: e.target.value })} />
            <label className={`bg-primary text-white rounded px-4 py-2 flex items-center justify-center gap-2 relative transition flex-shrink-0 text-sm font-medium ${isUploadingImage ? "opacity-70 cursor-wait" : "cursor-pointer hover:bg-primary/90"}`}>
              {isUploadingImage && <LoaderCircle size={16} className="animate-spin" />}
              {isUploadingImage ? "Uploading..." : "Upload"}
              <input type="file" accept="image/*" disabled={isUploadingImage} className="hidden" onChange={handleImageUpload} />
            </label>
          </div>
          <textarea placeholder="Offer Description" className="border p-2 rounded md:col-span-2" rows={3} value={formData.description} onChange={e => setFormData({ ...formData, description: e.target.value })} />
          <div className="flex items-center gap-2">
            <input type="checkbox" id="isActive" checked={formData.isActive} onChange={e => setFormData({ ...formData, isActive: e.target.checked })} />
            <label htmlFor="isActive" className="text-sm font-medium">Offer is Active</label>
          </div>
        </div>
        <button onClick={handleSave} className="mt-4 flex items-center gap-2 px-6 py-2 bg-primary text-white rounded font-medium hover:bg-primary/90">
          <Save size={16} /> Save Offer
        </button>
      </div>

      {/* List */}
      <div className="space-y-4">
        {offers.map(offer => (
          <div key={offer.id} className={`flex items-center gap-4 p-4 border rounded-lg bg-white ${!offer.isActive ? 'opacity-50' : ''}`}>
            <img src={offer.image} alt={offer.title} className="w-24 h-24 object-cover rounded" />
            <div className="flex-1">
              <h3 className="font-bold text-lg">{offer.title} {!offer.isActive && "(Inactive)"}</h3>
              <p className="text-gray-600 text-sm mt-1">{offer.description}</p>
            </div>
            <div className="flex gap-2">
              <button onClick={() => { setFormData(offer); setEditingId(offer.id); }} className="p-2 text-blue-600 bg-blue-50 rounded hover:bg-blue-100"><Edit2 size={16} /></button>
              <button onClick={() => handleDelete(offer.id)} className="p-2 text-red-600 bg-red-50 rounded hover:bg-red-100"><Trash2 size={16} /></button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function CouponsManager() {
  const { coupons, addCoupon, updateCoupon, deleteCoupon } = useAdmin();
  const emptyCoupon = { title: "", code: "", description: "", discountType: "percentage", discountValue: "", validUntil: "", isActive: true };
  const [formData, setFormData] = useState(emptyCoupon);
  const [editingId, setEditingId] = useState(null);
  const resetForm = () => {
    setFormData(emptyCoupon);
    setEditingId(null);
  };
  const handleSave = async () => {
    const code = formData.code.trim().toUpperCase();
    const amount = Number(formData.discountValue);
    if (!formData.title.trim() || !/^[A-Z0-9_-]{3,30}$/.test(code) || !Number.isFinite(amount) || amount <= 0) {
      toast.error("Enter a title, a valid coupon code, and a positive discount.");
      return;
    }
    if (formData.discountType === "percentage" && amount > 100) {
      toast.error("Percentage discounts cannot exceed 100%.");
      return;
    }
    if (coupons.some(coupon => coupon.code?.toUpperCase() === code && coupon.id !== editingId)) {
      toast.error("A coupon with this code already exists.");
      return;
    }
    const id = editingId || `coupon-${Date.now()}`;
    const coupon = { ...formData, id, code, title: formData.title.trim(), description: formData.description.trim(), discountValue: amount };
    const saved = await runAdminAction(editingId ? "Coupon updated" : "Coupon added", () =>
      editingId ? updateCoupon(id, coupon) : addCoupon(coupon)
    );
    if (saved) resetForm();
  };

  return (
    <div className="p-6">
      <div className="mb-6 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-2xl font-serif text-gray-900">Manage Coupons</h2>
          <p className="mt-1 text-sm text-gray-500">Active coupons are shown in customer accounts.</p>
        </div>
        <button type="button" onClick={resetForm} className="flex items-center gap-2 rounded bg-primary px-4 py-2 text-sm text-white hover:bg-primary/90">
          <Plus size={16} /> New Coupon
        </button>
      </div>
      <div className="mb-8 rounded-lg border border-gray-200 bg-gray-50 p-5">
        <h3 className="mb-4 font-bold">{editingId ? "Edit Coupon" : "Add Coupon"}</h3>
        <div className="grid gap-3 md:grid-cols-2">
          <input aria-label="Coupon title" placeholder="Title" className="rounded border p-2" value={formData.title} onChange={event => setFormData(current => ({ ...current, title: event.target.value }))} />
          <input aria-label="Coupon code" placeholder="Code (e.g. FESTIVE20)" className="rounded border p-2 uppercase" value={formData.code} onChange={event => setFormData(current => ({ ...current, code: event.target.value }))} />
          <textarea aria-label="Coupon description" placeholder="Description and terms" className="rounded border p-2 md:col-span-2" rows={2} value={formData.description} onChange={event => setFormData(current => ({ ...current, description: event.target.value }))} />
          <select aria-label="Discount type" className="rounded border p-2" value={formData.discountType} onChange={event => setFormData(current => ({ ...current, discountType: event.target.value }))}>
            <option value="percentage">Percentage discount</option>
            <option value="fixed">Fixed amount discount (INR)</option>
          </select>
          <input aria-label="Discount value" type="number" min="0.01" step="0.01" placeholder={formData.discountType === "percentage" ? "Discount percent" : "Discount amount (INR)"} className="rounded border p-2" value={formData.discountValue} onChange={event => setFormData(current => ({ ...current, discountValue: event.target.value }))} />
          <label className="flex items-center gap-2 text-sm">
            Valid until
            <input aria-label="Coupon expiry date" type="date" className="rounded border p-2" value={formData.validUntil || ""} onChange={event => setFormData(current => ({ ...current, validUntil: event.target.value }))} />
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={formData.isActive} onChange={event => setFormData(current => ({ ...current, isActive: event.target.checked }))} />
            Coupon is active
          </label>
        </div>
        <div className="mt-4 flex gap-2">
          <button type="button" onClick={handleSave} className="flex items-center gap-2 rounded bg-primary px-5 py-2 text-sm font-medium text-white hover:bg-primary/90"><Save size={16} /> Save Coupon</button>
          {editingId && <button type="button" onClick={resetForm} className="rounded border px-4 py-2 text-sm">Cancel</button>}
        </div>
      </div>
      <div className="space-y-3">
        {coupons.map(coupon => (
          <article key={coupon.id} className={`flex flex-wrap items-center justify-between gap-3 rounded border bg-white p-4 ${coupon.isActive ? "" : "opacity-55"}`}>
            <div>
              <h3 className="font-semibold">{coupon.title} {!coupon.isActive && "(Inactive)"}</h3>
              <p className="mt-1 text-sm text-gray-600"><strong>{coupon.code}</strong> · {coupon.discountType === "percentage" ? `${coupon.discountValue}% off` : `${formatPrice(coupon.discountValue)} off`}</p>
              <p className="mt-1 text-sm text-gray-500">{coupon.description}{coupon.validUntil ? ` · Until ${coupon.validUntil}` : ""}</p>
            </div>
            <div className="flex gap-2">
              <button type="button" aria-label={`Edit ${coupon.code}`} onClick={() => { setFormData({ ...coupon, discountValue: String(coupon.discountValue) }); setEditingId(coupon.id); }} className="rounded bg-blue-50 p-2 text-blue-600 hover:bg-blue-100"><Edit2 size={16} /></button>
              <button type="button" aria-label={`Delete ${coupon.code}`} onClick={() => runAdminAction("Coupon deleted", () => deleteCoupon(coupon.id))} className="rounded bg-red-50 p-2 text-red-600 hover:bg-red-100"><Trash2 size={16} /></button>
            </div>
          </article>
        ))}
        {!coupons.length && <p className="text-sm text-gray-500">No coupons have been added.</p>}
      </div>
    </div>
  );
}

function SupportFaqManager() {
  const { supportFaqs, addSupportFaq, updateSupportFaq, deleteSupportFaq } = useAdmin();
  const emptyFaq = { question: "", answer: "", isActive: true };
  const [formData, setFormData] = useState(emptyFaq);
  const [editingId, setEditingId] = useState(null);
  const resetForm = () => {
    setFormData(emptyFaq);
    setEditingId(null);
  };
  const handleSave = async () => {
    if (!formData.question.trim() || !formData.answer.trim()) {
      toast.error("Enter both a question and an answer.");
      return;
    }
    const id = editingId || `faq-${Date.now()}`;
    const faq = { ...formData, id, question: formData.question.trim(), answer: formData.answer.trim() };
    const saved = await runAdminAction(editingId ? "FAQ updated" : "FAQ added", () =>
      editingId ? updateSupportFaq(id, faq) : addSupportFaq(faq)
    );
    if (saved) resetForm();
  };

  return (
    <div className="p-6">
      <h2 className="mb-2 text-2xl font-serif text-gray-900">Help & Support FAQs</h2>
      <p className="mb-6 text-sm text-gray-500">Active answers appear on the customer Help & Support page.</p>
      <div className="mb-8 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-5">
        <input aria-label="FAQ question" placeholder="Question" className="w-full rounded border p-2" value={formData.question} onChange={event => setFormData(current => ({ ...current, question: event.target.value }))} />
        <textarea aria-label="FAQ answer" placeholder="Answer" className="w-full rounded border p-2" rows={4} value={formData.answer} onChange={event => setFormData(current => ({ ...current, answer: event.target.value }))} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={formData.isActive} onChange={event => setFormData(current => ({ ...current, isActive: event.target.checked }))} /> FAQ is active</label>
        <div className="flex gap-2">
          <button type="button" onClick={handleSave} className="flex items-center gap-2 rounded bg-primary px-5 py-2 text-sm font-medium text-white hover:bg-primary/90"><Save size={16} /> Save FAQ</button>
          {editingId && <button type="button" onClick={resetForm} className="rounded border px-4 py-2 text-sm">Cancel</button>}
        </div>
      </div>
      <div className="space-y-3">
        {supportFaqs.map(faq => (
          <article key={faq.id} className={`flex items-start justify-between gap-3 rounded border bg-white p-4 ${faq.isActive ? "" : "opacity-55"}`}>
            <div><h3 className="font-semibold">{faq.question} {!faq.isActive && "(Inactive)"}</h3><p className="mt-1 whitespace-pre-line text-sm text-gray-600">{faq.answer}</p></div>
            <div className="flex shrink-0 gap-2">
              <button type="button" aria-label="Edit FAQ" onClick={() => { setFormData(faq); setEditingId(faq.id); }} className="rounded bg-blue-50 p-2 text-blue-600 hover:bg-blue-100"><Edit2 size={16} /></button>
              <button type="button" aria-label="Delete FAQ" onClick={() => runAdminAction("FAQ deleted", () => deleteSupportFaq(faq.id))} className="rounded bg-red-50 p-2 text-red-600 hover:bg-red-100"><Trash2 size={16} /></button>
            </div>
          </article>
        ))}
        {!supportFaqs.length && <p className="text-sm text-gray-500">No FAQs have been added.</p>}
      </div>
    </div>
  );
}

function NotificationsManager() {
  const { notifications, addNotification, updateNotification, deleteNotification } = useAdmin();
  const emptyNotification = { title: "", message: "", isActive: true };
  const [formData, setFormData] = useState(emptyNotification);
  const [editingId, setEditingId] = useState(null);
  const resetForm = () => {
    setFormData(emptyNotification);
    setEditingId(null);
  };
  const handleSave = async () => {
    if (!formData.title.trim() || !formData.message.trim()) {
      toast.error("Enter both a title and a message.");
      return;
    }
    const id = editingId || `notification-${Date.now()}`;
    const notification = { ...formData, id, title: formData.title.trim(), message: formData.message.trim(), updatedAt: new Date().toISOString() };
    const saved = await runAdminAction(editingId ? "Notification updated" : "Notification published", () =>
      editingId ? updateNotification(id, notification) : addNotification(notification)
    );
    if (saved) resetForm();
  };

  return (
    <div className="p-6">
      <h2 className="mb-2 text-2xl font-serif text-gray-900">Customer Notifications</h2>
      <p className="mb-6 text-sm text-gray-500">Active messages appear in customer account notifications alongside live order updates.</p>
      <div className="mb-8 space-y-3 rounded-lg border border-gray-200 bg-gray-50 p-5">
        <input aria-label="Notification title" placeholder="Title" className="w-full rounded border p-2" value={formData.title} onChange={event => setFormData(current => ({ ...current, title: event.target.value }))} />
        <textarea aria-label="Notification message" placeholder="Message" className="w-full rounded border p-2" rows={3} value={formData.message} onChange={event => setFormData(current => ({ ...current, message: event.target.value }))} />
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={formData.isActive} onChange={event => setFormData(current => ({ ...current, isActive: event.target.checked }))} /> Notification is active</label>
        <div className="flex gap-2">
          <button type="button" onClick={handleSave} className="flex items-center gap-2 rounded bg-primary px-5 py-2 text-sm font-medium text-white hover:bg-primary/90"><Save size={16} /> Publish</button>
          {editingId && <button type="button" onClick={resetForm} className="rounded border px-4 py-2 text-sm">Cancel</button>}
        </div>
      </div>
      <div className="space-y-3">
        {notifications.map(notification => (
          <article key={notification.id} className={`flex items-start justify-between gap-3 rounded border bg-white p-4 ${notification.isActive ? "" : "opacity-55"}`}>
            <div><h3 className="font-semibold">{notification.title} {!notification.isActive && "(Inactive)"}</h3><p className="mt-1 whitespace-pre-line text-sm text-gray-600">{notification.message}</p></div>
            <div className="flex shrink-0 gap-2">
              <button type="button" aria-label="Edit notification" onClick={() => { setFormData(notification); setEditingId(notification.id); }} className="rounded bg-blue-50 p-2 text-blue-600 hover:bg-blue-100"><Edit2 size={16} /></button>
              <button type="button" aria-label="Delete notification" onClick={() => runAdminAction("Notification deleted", () => deleteNotification(notification.id))} className="rounded bg-red-50 p-2 text-red-600 hover:bg-red-100"><Trash2 size={16} /></button>
            </div>
          </article>
        ))}
        {!notifications.length && <p className="text-sm text-gray-500">No notifications have been created.</p>}
      </div>
    </div>
  );
}

function SpecialsManager() {
  const { specialsCategories, addSpecialCategory, updateSpecialCategory, deleteSpecialCategory, uploadImage } = useAdmin();
  const [editingId, setEditingId] = useState(null);
  const [formData, setFormData] = useState({ id: "", name: "", subtitle: "", desc: "" });

  const resetForm = () => {
    setFormData({ id: "", name: "", subtitle: "", desc: "" });
    setEditingId(null);
  };


  const handleSave = async () => {
    if (!formData.name || !formData.subtitle) return;

    // Generate an ID if it's new
    const idToSave = formData.id || formData.name.toLowerCase().replace(/\s+/g, '-');

    const saved = await runAdminAction(editingId ? "Special category updated" : "Special category added", () => {
      if (editingId) {
        return updateSpecialCategory(editingId, { ...formData, id: idToSave });
      }
      return addSpecialCategory({ ...formData, id: idToSave });
    });
    if (saved) resetForm();
  };

  const handleDelete = async (id) => {
    await runAdminAction("Special category deleted", () => deleteSpecialCategory(id));
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h2 className="text-2xl font-serif text-gray-900">Manage Specials Categories</h2>
          <p className="text-sm text-gray-500 mt-1">IMPORTANT: The "ID/Name" must match your product tags for them to appear!</p>
        </div>
        <button onClick={resetForm} className="flex items-center gap-2 px-4 py-2 bg-primary text-white rounded text-sm hover:bg-primary/90">
          <Plus size={16} /> New Category
        </button>
      </div>

      {/* Form */}
      <div className="bg-gray-50 p-6 rounded-lg mb-8 border border-gray-200">
        <h3 className="font-bold mb-4">{editingId ? "Edit Category" : "Add New Category"}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">ID (used for matching products)</label>
            <input type="text" placeholder="e.g. Kanchi Pattu" className="w-full border p-2 rounded" value={formData.id} onChange={e => setFormData({ ...formData, id: e.target.value })} />
          </div>
          <div>
            <label className="block text-xs font-bold text-gray-600 mb-1">Display Name</label>
            <input type="text" placeholder="e.g. Kanchi Pattu" className="w-full border p-2 rounded" value={formData.name} onChange={e => setFormData({ ...formData, name: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-600 mb-1">Subtitle (Gold Script)</label>
            <input type="text" placeholder="e.g. The temple weave" className="w-full border p-2 rounded" value={formData.subtitle} onChange={e => setFormData({ ...formData, subtitle: e.target.value })} />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-gray-600 mb-1">Description</label>
            <textarea placeholder="Category description..." className="w-full border p-2 rounded" rows={3} value={formData.desc} onChange={e => setFormData({ ...formData, desc: e.target.value })} />
          </div>
        </div>
        <button onClick={handleSave} className="mt-4 flex items-center gap-2 px-6 py-2 bg-primary text-white rounded font-medium hover:bg-primary/90">
          <Save size={16} /> Save Category
        </button>
      </div>

      {/* List */}
      <div className="space-y-4">
        {specialsCategories.map((cat, idx) => {
          const catId = typeof cat.id === 'string' ? cat.id : (cat.id?.id || `unknown-${idx}`);
          return (
            <div key={catId} className="flex items-center gap-4 p-4 border rounded-lg bg-white">
              <div className="flex-1">
                <h3 className="font-bold text-lg">{cat.name} <span className="text-xs text-gray-500 font-normal bg-gray-100 px-2 py-1 rounded ml-2">ID: {catId}</span></h3>
                <p className="text-gold font-script text-lg my-1">{cat.subtitle}</p>
                <p className="text-gray-600 text-sm mt-1">{cat.desc}</p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => { setFormData(cat); setEditingId(catId); }} className="p-2 text-blue-600 bg-blue-50 rounded hover:bg-blue-100"><Edit2 size={16} /></button>
                <button onClick={() => handleDelete(catId)} className="p-2 text-red-600 bg-red-50 rounded hover:bg-red-100"><Trash2 size={16} /></button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function UsersManager() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => onSnapshot(collection(db, "users"), snapshot => {
    setUsers(snapshot.docs.map(userDoc => ({ id: userDoc.id, ...userDoc.data() })));
    setLoading(false);
    setError("");
  }, loadError => {
    console.error("Could not load customer accounts:", loadError);
    setError(loadError.code === "permission-denied"
      ? "Customer records are restricted to administrator accounts. Add the Firebase admin custom claim to your admin account, then sign in again."
      : "Customer records could not be loaded. Check your Firebase connection and rules.");
    setLoading(false);
  }), []);

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-serif text-primary">User Management</h2>
        <p className="mt-1 text-sm text-gray-500">Customer account details and saved delivery addresses.</p>
      </div>
      {error && <p role="alert" className="mb-5 rounded border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {loading ? <p className="py-8 text-sm text-gray-500">Loading customers...</p> : !error && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b bg-gray-50 text-xs uppercase text-gray-500">
              <tr><th className="p-3">Customer</th><th className="p-3">Email</th><th className="p-3">Phone</th><th className="p-3">Addresses</th></tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {users.map(user => (
                <tr key={user.id}>
                  <td className="p-3 font-medium text-gray-900">{user.name || "Name not provided"}</td>
                  <td className="p-3 text-gray-600">{user.email || "—"}</td>
                  <td className="p-3 text-gray-600">{user.phone || "—"}</td>
                  <td className="p-3 text-gray-600">{Array.isArray(user.addresses) ? user.addresses.length : 0}</td>
                </tr>
              ))}
              {!users.length && <tr><td colSpan={4} className="p-8 text-center text-gray-500">No customer accounts yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function OrdersManager() {
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const statuses = ["placed", "confirmed", "processing", "shipped", "delivered", "cancelled"];

  useEffect(() => onSnapshot(collection(db, "orders"), snapshot => {
    const savedOrders = snapshot.docs
      .map(orderDoc => ({ id: orderDoc.id, ...orderDoc.data() }))
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    setOrders(savedOrders);
    setLoading(false);
    setError("");
  }, loadError => {
    console.error("Could not load orders:", loadError);
    setError(loadError.code === "permission-denied"
      ? "Order records are restricted to administrator accounts. Add the Firebase admin custom claim to your admin account, then sign in again."
      : "Orders could not be loaded. Check your Firebase connection and rules.");
    setLoading(false);
  }), []);

  const updateStatus = async (orderId, orderStatus) => {
    const setOrderStatus = httpsCallable(functions, "updateOrderStatus");
    await runAdminAction("Order status updated", () => setOrderStatus({ orderId, orderStatus }));
  };

  return (
    <div className="p-6">
      <div className="mb-6">
        <h2 className="text-2xl font-serif text-primary">Order Manager</h2>
        <p className="mt-1 text-sm text-gray-500">Review customer orders and update their fulfilment status.</p>
      </div>
      {error && <p role="alert" className="mb-5 rounded border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {loading ? <p className="py-8 text-sm text-gray-500">Loading orders...</p> : !error && (
        <div className="space-y-4">
          {orders.map(order => (
            <article key={order.id} className="rounded-lg border border-gray-200 p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 className="font-semibold text-gray-900">{order.id}</h3>
                  <p className="mt-1 text-xs text-gray-500">
                    {order.customer?.name || "Guest"} · {order.customer?.phone || "No phone"} · {order.customer?.email || "No email"}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {[order.customer?.address, order.customer?.city, order.customer?.state, order.customer?.pincode].filter(Boolean).join(", ")}
                  </p>
                  <p className="mt-2 text-sm font-medium text-primary">{formatPrice(Number(order.total) || 0)}</p>
                </div>
                <label className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Order status
                  <select
                    value={statuses.includes(order.orderStatus) ? order.orderStatus : "placed"}
                    onChange={event => updateStatus(order.id, event.target.value)}
                    className="mt-1 block rounded border border-gray-300 bg-white px-3 py-2 text-sm font-normal normal-case text-gray-900"
                  >
                    {statuses.map(status => <option key={status} value={status}>{status}</option>)}
                  </select>
                </label>
              </div>
              <p className="mt-3 border-t border-gray-100 pt-3 text-xs text-gray-600">
                {order.items?.map(item => `${item.name} × ${item.quantity}`).join(" · ") || "No item details"}
                {" · "}{String(order.paymentMethod || "payment").toUpperCase()} / {String(order.paymentStatus || "pending").replaceAll("_", " ")}
              </p>
            </article>
          ))}
          {!orders.length && <p className="rounded border border-dashed p-8 text-center text-sm text-gray-500">No orders have been placed yet.</p>}
        </div>
      )}
    </div>
  );
}



