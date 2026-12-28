import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Alert, Button, Card, Modal } from './ui';
import { medicineApi } from '../api';
import { errorMessage } from '../utils/format';

/** Shrink the photo (max 1600px, JPEG) so the upload is small and fast; returns base64 without the data: prefix. */
async function prepare(file) {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.85).split(',')[1];
}

/**
 * "Snap to add": photo of the box/strip -> backend vision model -> onResult({ name, activeIngredient, expiryDate, quantity, unit }).
 * Nothing is saved here: the parent form is only pre-filled and the person must review it.
 */
export default function ScanBox({ onResult }) {
  const [state, setState] = useState('idle'); // idle | working | done | error
  const [preview, setPreview] = useState('');
  const [found, setFound] = useState(null);
  const [error, setError] = useState('');
  const uploadRef = useRef(null);
  const phoneRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const [camOpen, setCamOpen] = useState(false);
  const [camError, setCamError] = useState('');
  const canWebcam = typeof navigator !== 'undefined' && !!navigator.mediaDevices?.getUserMedia;

  useEffect(() => () => preview && URL.revokeObjectURL(preview), [preview]);

  const process = async (file) => {
    setError(''); setFound(null); setState('working');
    setPreview(URL.createObjectURL(file));
    try {
      const imageBase64 = await prepare(file);
      const r = await medicineApi.scan({ imageBase64, mediaType: 'image/jpeg' });
      const parsed = Object.fromEntries(Object.entries(r).filter(([, v]) => v !== null && v !== ''));
      setFound(parsed);
      setState('done');
      if (Object.keys(parsed).length) onResult(parsed);
    } catch (e) {
      setError(errorMessage(e));
      setState('error');
    }
  };

  const handleFile = (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (file) process(file);
  };

  const stopCamera = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; };
  const closeCamera = () => { stopCamera(); setCamOpen(false); };

  // Laptop/desktop webcam (or phone camera over https/localhost). Phones on plain http fall back to the file input.
  const openCamera = async () => {
    if (!canWebcam) return phoneRef.current?.click();
    setCamError(''); setCamOpen(true);
  };
  useEffect(() => {
    if (!camOpen) return undefined;
    let cancelled = false;
    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1920 } }, audio: false })
      .then((stream) => {
        if (cancelled) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) { videoRef.current.srcObject = stream; videoRef.current.play(); }
      })
      .catch(() => setCamError('Could not open the camera. Allow camera access in the browser (lock icon next to the address), close other apps using the camera, or use "Upload photo".'));
    return () => { cancelled = true; stopCamera(); };
  }, [camOpen]);

  const snap = () => {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth; c.height = v.videoHeight;
    c.getContext('2d').drawImage(v, 0, 0);
    c.toBlob((blob) => { closeCamera(); if (blob) process(blob); }, 'image/jpeg', 0.92);
  };

  const nothing = state === 'done' && found && !Object.keys(found).length;
  return (
    <Card title="📷 Snap to add">
      <p className="muted small" style={{ marginTop: 0 }}>Take a photo of the box or strip. We read the name, active ingredient, expiry and amount for you to confirm. The photo is sent to Google Gemini only to read it, and this app does not keep it. Don't scan anything with a person's name on it, such as a pharmacy label.</p>
      <input ref={uploadRef} type="file" accept="image/*" onChange={handleFile} hidden />
      <input ref={phoneRef} type="file" accept="image/*" capture="environment" onChange={handleFile} hidden />
      <div className="row">
        <Button type="button" variant="secondary" disabled={state === 'working'} onClick={openCamera}>📷 Take photo</Button>
        <Button type="button" variant="secondary" loading={state === 'working'} onClick={() => uploadRef.current?.click()}>
          {state === 'working' ? 'Reading…' : '🖼 Upload photo'}
        </Button>
        {preview && <img src={preview} alt="Scanned medicine pack" style={{ height: 64, borderRadius: 8, border: '1px solid var(--border)' }} />}
      </div>
      {/* Rendered on <body> (a portal): inside the card, the frosted-glass card and the form below it would clip and cover the pop-up. */}
      {camOpen && createPortal(
        <Modal title="Point the camera at the box" onClose={closeCamera}>
          {camError ? <Alert type="error">{camError}</Alert> : (
            <>
              <video ref={videoRef} playsInline muted style={{ width: '100%', borderRadius: 10, background: '#000' }} />
              <p className="muted small">Hold the printed text (name and expiry date) flat, close and well lit, then press Capture.</p>
              <div className="row"><Button type="button" onClick={snap}>Capture</Button><Button type="button" variant="secondary" onClick={closeCamera}>Cancel</Button></div>
            </>
          )}
        </Modal>,
        document.body,
      )}
      {state === 'error' && <Alert type="error">{error}</Alert>}
      {nothing && <Alert type="info">We couldn't find a name or date. Try a closer, brighter photo with the printed text flat to the camera, or fill the form by hand.</Alert>}
      {state === 'done' && found && !nothing && (
        <div style={{ marginTop: 'var(--s2)' }}>
          <Alert type="success">Form pre-filled from the photo. Please check every field against the pack{found.expiryDate ? '' : ' (no expiry date was found)'}.</Alert>
        </div>
      )}
    </Card>
  );
}