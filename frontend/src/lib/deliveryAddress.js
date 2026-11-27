const selectedAddressKey = "annamma_selected_delivery_address";
const addressChangeEvent = "annamma:delivery-address-change";

export function getDeliveryAddressKey(address) {
  if (address?.id) return `id:${address.id}`;
  return `address:${[
    address?.address,
    address?.city,
    address?.state,
    address?.pincode,
  ].map(value => String(value || "").trim().toLowerCase()).join("|")}`;
}

export function readSelectedDeliveryAddress() {
  try {
    const selection = JSON.parse(localStorage.getItem(selectedAddressKey) || "null");
    if (selection?.source === "saved") {
      const key = selection.key || (selection.address && getDeliveryAddressKey(selection.address));
      return key ? { source: "saved", key } : null;
    }
    return selection?.source === "current" && selection.address ? selection : null;
  } catch (error) {
    console.error("Could not read the selected delivery address:", error);
    return null;
  }
}

export function saveSelectedDeliveryAddress(selection) {
  const savedSelection = selection?.source === "saved"
    ? {
      source: "saved",
      key: selection.key || getDeliveryAddressKey(selection.address),
    }
    : selection?.source === "current" && selection.address
      ? selection
      : null;
  if (savedSelection) {
    localStorage.setItem(selectedAddressKey, JSON.stringify(savedSelection));
  } else {
    localStorage.removeItem(selectedAddressKey);
  }
  window.dispatchEvent(new Event(addressChangeEvent));
}

export function subscribeToDeliveryAddressChanges(listener) {
  window.addEventListener(addressChangeEvent, listener);
  return () => window.removeEventListener(addressChangeEvent, listener);
}
