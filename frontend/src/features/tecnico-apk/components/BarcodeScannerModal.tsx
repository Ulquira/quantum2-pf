// Etiqueta: Escaner de seriales ONT y Mesh con permiso nativo de camara, deteccion en vivo y captura directa
import React, { useEffect, useRef, useState } from 'react';
import { X, ScanLine, Check, Camera, Loader2 } from 'lucide-react';
import { capturarFotoCamara } from '../utils/camaraGaleriaApk';

interface BarcodeDetectorNativo {
  detect: (
    source: HTMLVideoElement | HTMLImageElement | ImageBitmap
  ) => Promise<{ rawValue: string }[]>;
}

declare global {
  interface Window {
    BarcodeDetector?: new (options?: { formats: string[] }) => BarcodeDetectorNativo;
  }
}

interface Props {
  abierto: boolean;
  titulo: string;
  valorInicial: string;
  onScan: (codigo: string) => void;
  onClose: () => void;
}

const extraerSoloSn = (valores: string[]): string | null => {
  for (const raw of valores) {
    const limpio = raw.trim().toUpperCase();
    if (!limpio) continue;

    // Rechaza explicitamente MAC y PROD ID
    if (/^(MAC|PROD\s*ID)\b/.test(limpio)) continue;
    if (/^([0-9A-F]{2}[:-]){5}[0-9A-F]{2}$/.test(limpio)) continue;

    // Si trae etiqueta SN / S/N / SERIAL, extrae el valor asociado
    const matchPrefijo = /^(?:S\/?N|SERIAL)\s*[:=-]?\s*([A-Z0-9]{10,24})\b/.exec(limpio);
    if (matchPrefijo?.[1]) {
      return matchPrefijo[1];
    }

    // Sin prefijo explicito, solo acepta codigo alfanumerico limpio de 12 a 20 caracteres (ej. SN Huawei)
    if (/^[A-Z0-9]{12,20}$/.test(limpio)) {
      return limpio;
    }
  }
  return null;
};

export const BarcodeScannerModal: React.FC<Props> = ({
  abierto,
  titulo,
  valorInicial,
  onScan,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [manual, setManual] = useState(valorInicial);
  const [streamActivo, setStreamActivo] = useState(false);
  const [leyendoFoto, setLeyendoFoto] = useState(false);
  const [avisoCamara, setAvisoCamara] = useState('');

  useEffect(() => {
    setManual(valorInicial);
    setAvisoCamara('');
    setStreamActivo(false);
    if (!abierto) return;

    let mediaStream: MediaStream | null = null;
    let intervalo: number | null = null;
    let cancelado = false;

    const iniciarCamaraVivo = async () => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setAvisoCamara('Use el botón de cámara para capturar el código o ingrese el S/N.');
        return;
      }

      try {
        mediaStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });

        if (cancelado) {
          mediaStream.getTracks().forEach((t) => t.stop());
          return;
        }

        if (videoRef.current) {
          videoRef.current.srcObject = mediaStream;
          await videoRef.current.play();
          setStreamActivo(true);
        }

        if (window.BarcodeDetector) {
          const detector = new window.BarcodeDetector({
            formats: ['code_128', 'code_39', 'qr_code', 'data_matrix'],
          });

          intervalo = window.setInterval(async () => {
            if (!videoRef.current || videoRef.current.readyState < 2 || cancelado) return;
            try {
              const codigos = await detector.detect(videoRef.current);
              const serialSn = extraerSoloSn(codigos.map((c) => c.rawValue || ''));
              if (serialSn) {
                setManual(serialSn);
                onScan(serialSn);
                onClose();
              }
            } catch {
              // Continua con el siguiente cuadro
            }
          }, 300);
        } else {
          setAvisoCamara('Lectura automática no soportada aquí; capture con cámara o digite S/N.');
        }
      } catch {
        setStreamActivo(false);
        setAvisoCamara('Cámara en vivo no disponible; use Capturar foto o digite el S/N.');
      }
    };

    iniciarCamaraVivo();

    return () => {
      cancelado = true;
      if (intervalo !== null) window.clearInterval(intervalo);
      if (mediaStream) mediaStream.getTracks().forEach((t) => t.stop());
    };
  }, [abierto, valorInicial, onScan, onClose]);

  if (!abierto) return null;

  const capturarYDetectarCodigo = async () => {
    setLeyendoFoto(true);
    setAvisoCamara('');
    try {
      const dataUrl = await capturarFotoCamara();
      if (!dataUrl) return;

      if (window.BarcodeDetector) {
        const img = new Image();
        img.src = dataUrl;
        await new Promise<void>((resolve, reject) => {
          img.onload = () => resolve();
          img.onerror = () => reject(new Error('No se pudo cargar imagen'));
        });

        const detector = new window.BarcodeDetector({
          formats: ['code_128', 'code_39', 'qr_code', 'data_matrix', 'ean_13', 'upc_a'],
        });
        const codigos = await detector.detect(img);
        if (codigos.length > 0 && codigos[0].rawValue) {
          const serial = codigos[0].rawValue.trim().toUpperCase();
          setManual(serial);
          onScan(serial);
          onClose();
          return;
        }
      }

      setAvisoCamara('No se detectó código automáticamente; ingrese o confirme el S/N abajo.');
    } catch (err) {
      setAvisoCamara((err as Error).message || 'No se pudo abrir la cámara');
    } finally {
      setLeyendoFoto(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 flex flex-col justify-between p-4 text-white">
      <div className="flex items-center justify-between">
        <span className="font-bold text-sm uppercase tracking-wider">{titulo}</span>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-white/15 hover:bg-white/25 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="my-auto space-y-3.5">
        <div className="relative w-full max-w-sm mx-auto h-28 rounded-2xl overflow-hidden border-2 border-pf-yellow bg-neutral-900 flex items-center justify-center">
          <video
            ref={videoRef}
            playsInline
            muted
            className={`w-full h-full object-cover ${streamActivo ? 'block' : 'hidden'}`}
          />

          {!streamActivo && (
            <button
              type="button"
              disabled={leyendoFoto}
              onClick={capturarYDetectarCodigo}
              className="pf-btn-primary px-4 py-2.5 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {leyendoFoto ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
              <span>{leyendoFoto ? 'Abriendo cámara...' : 'Abrir cámara para S/N'}</span>
            </button>
          )}

          {streamActivo && (
            <>
              <div className="absolute inset-x-4 top-1/2 -translate-y-1/2 h-0.5 bg-pf-red shadow-[0_0_12px_#D80319]" />
              <div className="absolute bottom-1.5 right-2.5 inline-flex items-center gap-1 text-[10px] font-bold bg-black/70 px-2 py-0.5 rounded">
                <ScanLine className="w-3 h-3 text-pf-yellow" /> Solo S/N
              </div>
            </>
          )}
        </div>

        {avisoCamara && (
          <div className="text-[11px] font-semibold text-pf-yellow bg-white/10 px-3 py-2 rounded-xl">
            {avisoCamara}
          </div>
        )}

        <div className="bg-white rounded-xl p-3.5 text-neutral-900 space-y-2">
          <label className="block text-xs font-bold text-pf-gray uppercase">
            Código Serial (S/N)
          </label>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={manual}
              onChange={(e) => setManual(e.target.value.toUpperCase())}
              placeholder="Ej: 48575443..."
              className="flex-1 border border-neutral-300 rounded-lg px-3 py-2 text-sm font-bold focus:outline-none focus:border-pf-red"
            />
            <button
              type="button"
              onClick={() => {
                if (manual.trim()) {
                  onScan(manual.trim().toUpperCase());
                  onClose();
                }
              }}
              className="bg-pf-red text-white px-4 py-2 rounded-lg text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Check className="w-4 h-4" /> Usar
            </button>
          </div>
        </div>
      </div>

      <div className="h-2" />
    </div>
  );
};