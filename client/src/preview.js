// The standalone review file runs without Node, credentials or an external service.
export const offline =
  location.protocol === "file:" ||
  document.documentElement.dataset.preview === "yes";
