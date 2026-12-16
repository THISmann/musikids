interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type BarcodeDetectorCtor = new (options: { formats: string[] }) => BarcodeDetectorLike;

export function detectorCtor(): BarcodeDetectorCtor | undefined {
  return (window as Window & { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
}

/** Le scan n'est proposé que si le navigateur sait lire les QR codes nativement. */
export function qrScanSupported(): boolean {
  return Boolean(detectorCtor()) && "mediaDevices" in navigator && "getUserMedia" in navigator.mediaDevices;
}
