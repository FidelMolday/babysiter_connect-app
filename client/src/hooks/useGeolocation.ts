export interface GeolocationResult {
  latitude: number;
  longitude: number;
  accuracy: number;
}

export function getCurrentPosition(
  timeout = 10000
): Promise<GeolocationResult> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("Geolocation not supported"));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      position => {
        resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
          accuracy: position.coords.accuracy,
        });
      },
      error => {
        switch (error.code) {
          case error.PERMISSION_DENIED:
            reject(new Error("Permission denied"));
            break;
          case error.POSITION_UNAVAILABLE:
            reject(new Error("Position unavailable"));
            break;
          case error.TIMEOUT:
            reject(new Error("Position request timed out"));
            break;
          default:
            reject(new Error("Unknown geolocation error"));
        }
      },
      {
        enableHighAccuracy: true,
        timeout,
        maximumAge: 0,
      }
    );
  });
}
