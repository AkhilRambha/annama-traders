import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { FieldValue, getFirestore } from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { setGlobalOptions } from "firebase-functions/v2";

initializeApp();
setGlobalOptions({ region: "us-central1" });

const db = getFirestore();
const auth = getAuth();
const orderStatuses = new Set(["placed", "confirmed", "processing", "shipped", "delivered", "cancelled"]);
const paymentMethods = new Set(["cod", "upi", "card"]);

export const deleteCustomerAccount = onCall(async request => {
  const userId = request.auth?.uid;
  if (!userId) {
    throw new HttpsError("unauthenticated", "Sign in before deleting your account.");
  }

  const authTime = Number(request.auth.token.auth_time);
  if (!Number.isFinite(authTime) || Date.now() / 1000 - authTime > 5 * 60) {
    throw new HttpsError("failed-precondition", "Please sign in again before deleting your account.");
  }

  const customer = {
    name: "Deleted customer",
    email: "",
    phone: "",
    address: "",
    city: "",
    state: "",
    pincode: "",
  };
  while (true) {
    const orders = await db.collection("orders")
      .where("userId", "==", userId)
      .limit(400)
      .get();
    if (orders.empty) break;

    const batch = db.batch();
    orders.docs.forEach(order => {
      batch.update(order.ref, {
        customer,
        userId: FieldValue.delete(),
        customerDeleted: true,
        updatedAt: new Date().toISOString(),
      });
    });
    await batch.commit();
  }

  await db.collection("users").doc(userId).delete();
  await auth.deleteUser(userId);
  return { deleted: true };
});

function requiredText(value, field, maxLength = 500) {
  if (typeof value !== "string" || !value.trim() || value.length > maxLength) {
    throw new HttpsError("invalid-argument", `Invalid ${field}.`);
  }
  return value.trim();
}

function validNumber(value, field) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) {
    throw new HttpsError("invalid-argument", `Invalid ${field}.`);
  }
  return number;
}

export const createOrder = onCall(async request => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Sign in before placing an order.");
  }

  const input = request.data?.order;
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new HttpsError("invalid-argument", "Order details are required.");
  }

  const id = requiredText(input.id, "order ID", 80);
  if (!/^AT-\d{13}-[a-z0-9]{8}$/i.test(id)) {
    throw new HttpsError("invalid-argument", "Invalid order ID.");
  }

  if (!Array.isArray(input.items) || input.items.length === 0 || input.items.length > 50) {
    throw new HttpsError("invalid-argument", "An order must contain between 1 and 50 items.");
  }
  const items = input.items.map(item => {
    const quantity = Number(item?.quantity);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      throw new HttpsError("invalid-argument", "Invalid item quantity.");
    }
    return {
      id: requiredText(String(item.id ?? ""), "product ID", 120),
      name: requiredText(item.name, "product name", 200),
      category: typeof item.category === "string" ? item.category.slice(0, 100) : "",
      price: validNumber(item.price, "item price"),
      quantity,
    };
  });

  const customerInput = input.customer;
  if (!customerInput || typeof customerInput !== "object") {
    throw new HttpsError("invalid-argument", "Shipping details are required.");
  }
  const customer = {
    name: requiredText(customerInput.name, "customer name", 120),
    email: requiredText(customerInput.email, "customer email", 254).toLowerCase(),
    phone: requiredText(customerInput.phone, "customer phone", 20),
    address: requiredText(customerInput.address, "delivery address", 500),
    city: requiredText(customerInput.city, "city", 120),
    state: requiredText(customerInput.state, "state", 120),
    pincode: requiredText(customerInput.pincode, "pincode", 6),
  };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
    throw new HttpsError("invalid-argument", "Enter a valid email address.");
  }
  if (request.auth.token.email && customer.email !== request.auth.token.email.toLowerCase()) {
    throw new HttpsError("invalid-argument", "The order email must match your signed-in account.");
  }
  if (!/^[6-9]\d{9}$/.test(customer.phone.replace(/[\s()-]/g, "").replace(/^\+91/, ""))) {
    throw new HttpsError("invalid-argument", "Enter a valid 10-digit Indian mobile number.");
  }
  if (!/^\d{6}$/.test(customer.pincode)) {
    throw new HttpsError("invalid-argument", "Enter a valid 6-digit pincode.");
  }

  const paymentMethod = requiredText(input.paymentMethod, "payment method", 20);
  if (!paymentMethods.has(paymentMethod)) {
    throw new HttpsError("invalid-argument", "Unsupported payment method.");
  }
  const paymentStatus = requiredText(input.paymentStatus, "payment status", 40);
  if (paymentMethod === "cod" && paymentStatus !== "cod_pending") {
    throw new HttpsError("invalid-argument", "Invalid cash-on-delivery payment status.");
  }
  if (paymentMethod !== "cod" && paymentStatus !== "paid") {
    throw new HttpsError("invalid-argument", "Invalid online payment status.");
  }

  const subtotal = Number(items.reduce((sum, item) => sum + item.price * item.quantity, 0).toFixed(2));
  const submittedSubtotal = validNumber(input.subtotal, "subtotal");
  const shipping = validNumber(input.shipping, "shipping");
  const total = validNumber(input.total, "total");
  if (Math.abs(submittedSubtotal - subtotal) > 0.01 || Math.abs(total - subtotal - shipping) > 0.01) {
    throw new HttpsError("invalid-argument", "Order totals do not match the item details.");
  }

  const order = {
    id,
    items,
    customer,
    subtotal,
    shipping,
    total,
    paymentMethod,
    paymentStatus,
    paymentId: typeof input.paymentId === "string" ? input.paymentId.slice(0, 200) : "",
    orderStatus: "placed",
    createdAt: new Date().toISOString(),
    userId: request.auth.uid,
  };
  const orderRef = db.collection("orders").doc(id);
  let savedOrder;

  await db.runTransaction(async transaction => {
    const existing = await transaction.get(orderRef);
    if (existing.exists) {
      const previous = existing.data();
      const sameOwner = request.auth
        ? previous.userId === request.auth.uid
        : !previous.userId && previous.customer?.email === customer.email;
      if (!sameOwner || previous.total !== total) {
        throw new HttpsError("already-exists", "This order ID has already been used.");
      }
      savedOrder = previous;
      return;
    }
    transaction.create(orderRef, order);
    savedOrder = order;
  });

  return { order: savedOrder };
});

export const updateOrderStatus = onCall(async request => {
  if (request.auth?.token.admin !== true) {
    throw new HttpsError("permission-denied", "Administrator access is required.");
  }

  const orderId = requiredText(request.data?.orderId, "order ID", 80);
  const orderStatus = requiredText(request.data?.orderStatus, "order status", 40);
  if (!orderStatuses.has(orderStatus)) {
    throw new HttpsError("invalid-argument", "Unsupported order status.");
  }

  const orderRef = db.collection("orders").doc(orderId);
  const orderSnapshot = await orderRef.get();
  if (!orderSnapshot.exists) {
    throw new HttpsError("not-found", "Order not found.");
  }
  await orderRef.update({ orderStatus, updatedAt: new Date().toISOString() });
  return { orderId, orderStatus };
});
