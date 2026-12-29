export function canFullscreen() {
  if (typeof document === "undefined") return false;
  const el = document.documentElement;
  return Boolean(
    document.fullscreenEnabled ||
    document.webkitFullscreenEnabled ||
    el?.requestFullscreen ||
    el?.webkitRequestFullscreen
  );
}

export function isFullscreen() {
  if (typeof document === "undefined") return false;
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

export async function toggleFullscreen() {
  if (typeof document === "undefined") return false;
  try {
    if (isFullscreen()) {
      if (document.exitFullscreen) await document.exitFullscreen();
      else if (document.webkitExitFullscreen) await document.webkitExitFullscreen();
      return false;
    }
    const el = document.documentElement;
    if (el.requestFullscreen) await el.requestFullscreen({ navigationUI: "hide" });
    else if (el.webkitRequestFullscreen) await el.webkitRequestFullscreen();
    return true;
  } catch {
    return isFullscreen();
  }
}
