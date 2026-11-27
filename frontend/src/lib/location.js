export function getCurrentAddress() {
  if (!navigator.geolocation) {
    return Promise.reject(new Error("Location is not supported by this browser."));
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(async position => {
      try {
        const params = new URLSearchParams({
          format: "jsonv2",
          lat: String(position.coords.latitude),
          lon: String(position.coords.longitude),
          addressdetails: "1",
        });
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`);
        if (!response.ok) throw new Error("Address lookup is unavailable right now.");

        const result = await response.json();
        const location = result.address || {};
        const street = [location.house_number, location.road, location.neighbourhood, location.suburb]
          .filter(Boolean)
          .join(", ");
        if (!street && !result.display_name) throw new Error("We could not identify an address at your location.");

        resolve({
          address: street || result.display_name,
          city: location.city || location.town || location.village || location.municipality || "",
          state: location.state || "",
          pincode: location.postcode || "",
        });
      } catch (error) {
        reject(error);
      }
    }, locationError => {
      if (locationError.code === 1) {
        reject(new Error("Location permission was denied. Allow location access or enter your address manually."));
      } else if (locationError.code === 3) {
        reject(new Error("Location lookup timed out. Please try again or enter your address manually."));
      } else {
        reject(new Error("Your location is unavailable. Please enter your address manually."));
      }
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 60000 });
  });
}
