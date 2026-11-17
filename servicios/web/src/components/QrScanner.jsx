import { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

const ELEMENT_ID = 'qr-reader';

/**
 * Lector de QR con la cámara. Llama a onScan(texto) cada vez que lee un código.
 * ⚠️ El navegador solo permite usar la cámara en https o en localhost.
 */
export default function QrScanner({ onScan }) {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;
  const [error, setError] = useState(null);

  useEffect(() => {
    const scanner = new Html5Qrcode(ELEMENT_ID);
    const started = scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => onScanRef.current(text),
        () => {}, // "no se encontró QR en este cuadro": se ignora
      )
      .then(
        () => true,
        () => {
          setError('No se pudo abrir la cámara. Revisa el permiso del navegador (requiere https o localhost) o escribe el código.');
          return false;
        },
      );

    return () => {
      started.then((ok) => ok && scanner.stop()).then(() => scanner.clear()).catch(() => {});
    };
  }, []);

  return (
    <div className="scanner">
      <div id={ELEMENT_ID} />
      {error && <p className="alert alert-error">{error}</p>}
    </div>
  );
}
