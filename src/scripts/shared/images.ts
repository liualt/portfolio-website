// Loading and decoding images for scripts, once per address. The 3D objects' textures are
// fetched while three.js preloads (desk-objects.ts), and the object that mounts later gets the
// same decoded image instead of waiting on the network a second time.

const loaded = new Map<string, Promise<HTMLImageElement>>();

/** Load and decode the image at `src`. Asking again for the same address returns the same promise. */
export function loadImage(src: string) {
  let image = loaded.get(src);
  if (!image) {
    image = new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.decoding = 'async';
      // Loaded isn't decoded: without this the image can decode on the main thread the first time
      // it's uploaded. Safari sometimes rejects decode() on a good image, so a failure still
      // resolves rather than leaving the object blank.
      img.onload = () =>
        img
          .decode()
          .catch(() => {})
          .then(() => resolve(img));
      img.onerror = reject;
      img.src = src;
    });
    // A failed load isn't kept, so a later try can fetch it again.
    image.catch(() => loaded.delete(src));
    loaded.set(src, image);
  }
  return image;
}
