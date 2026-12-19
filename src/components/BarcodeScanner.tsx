import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Camera, Keyboard } from 'lucide-react';

interface BarcodeScannerProps {
  open: boolean;
  onClose: () => void;
  onDetected: (barcode: string) => void;
}

// Formats a shop actually uses. Fewer formats = faster decoding, and it
// avoids odd misreads from formats nobody needs.
const SUPPORTED_FORMATS = [
  Html5QrcodeSupportedFormats.EAN_13,
  Html5QrcodeSupportedFormats.EAN_8,
  Html5QrcodeSupportedFormats.UPC_A,
  Html5QrcodeSupportedFormats.UPC_E,
  Html5QrcodeSupportedFormats.CODE_128,
  Html5QrcodeSupportedFormats.CODE_39,
  Html5QrcodeSupportedFormats.ITF,
  Html5QrcodeSupportedFormats.QR_CODE,
];

/** Short confirmation beep so you don't have to watch the screen. */
const playBeep = () => {
  try {
    const ctx = new AudioContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.06;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    setTimeout(() => { ctx.close().catch(() => {}); }, 300);
  } catch {
    // Sound is a nice-to-have; never block a scan on it.
  }
};

const BarcodeScanner = ({ open, onClose, onDetected }: BarcodeScannerProps) => {
  const [manualMode, setManualMode] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);
  // Keep the latest callbacks without restarting the camera on every parent render.
  const callbacks = useRef({ onDetected, onClose });
  useEffect(() => {
    callbacks.current = { onDetected, onClose };
  });
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    if (!open || manualMode) return;

    let scanner: Html5Qrcode | null = null;
    const startScanner = async () => {
      setStarting(true);
      try {
        scanner = new Html5Qrcode('barcode-reader', {
          formatsToSupport: SUPPORTED_FORMATS,
          // Use the phone's built-in barcode detector when the browser has it:
          // it is far faster and more accurate than the JavaScript decoder.
          useBarCodeDetectorIfSupported: true,
          verbose: false,
        });
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          {
            fps: 15,
            // Wide window for 1D barcodes, sized to the viewfinder.
            qrbox: (viewfinderWidth, viewfinderHeight) => ({
              width: Math.floor(viewfinderWidth * 0.8),
              height: Math.floor(viewfinderHeight * 0.45),
            }),
            disableFlip: true,
            videoConstraints: {
              facingMode: 'environment',
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          (decodedText) => {
            playBeep();
            navigator.vibrate?.(80);
            scanner?.stop().catch(() => {});
            callbacks.current.onDetected(decodedText);
            callbacks.current.onClose();
          },
          () => {} // ignore frames without a barcode
        );
        setError('');
      } catch (err) {
        const name = (err as { name?: string })?.name;
        setError(
          name === 'NotAllowedError'
            ? 'Camera permission was denied. Allow camera access in the browser, or enter the barcode manually below.'
            : 'Camera not available on this device. Enter the barcode manually below.'
        );
        setManualMode(true);
      } finally {
        setStarting(false);
      }
    };

    const timer = setTimeout(startScanner, 50);

    return () => {
      clearTimeout(timer);
      if (scanner?.isScanning) {
        scanner.stop().catch(() => {});
      }
      // The library leaves its DOM node populated; clear it for the next open.
      const node = document.getElementById('barcode-reader');
      if (node) node.innerHTML = '';
    };
  }, [open, manualMode]);

  const handleManualSubmit = () => {
    if (manualCode.trim()) {
      callbacks.current.onDetected(manualCode.trim());
      setManualCode('');
      callbacks.current.onClose();
    }
  };

  const handleClose = () => {
    if (scannerRef.current?.isScanning) {
      scannerRef.current.stop().catch(() => {});
    }
    setManualMode(false);
    setManualCode('');
    setError('');
    callbacks.current.onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) handleClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading flex items-center gap-2">
            <Camera className="h-5 w-5" /> Scan Barcode
          </DialogTitle>
        </DialogHeader>

        {!manualMode ? (
          <div className="space-y-3">
            <div id="barcode-reader" className="w-full rounded-lg overflow-hidden" />
            {starting && <p className="text-xs text-muted-foreground text-center">Starting camera…</p>}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button variant="outline" className="w-full" onClick={() => setManualMode(true)}>
              <Keyboard className="h-4 w-4 mr-2" /> Enter Manually
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Input
              placeholder="Enter barcode number..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleManualSubmit()}
              autoFocus
            />
            <div className="flex gap-2">
              <Button className="flex-1" onClick={handleManualSubmit} disabled={!manualCode.trim()}>
                Submit
              </Button>
              <Button variant="outline" onClick={() => { setManualMode(false); setError(''); }}>
                <Camera className="h-4 w-4 mr-2" /> Camera
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default BarcodeScanner;
