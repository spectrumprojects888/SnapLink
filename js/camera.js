let stream;
export async function startCamera(video) {
  stopCamera();
  stream = await navigator.mediaDevices.getUserMedia({ audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 4096 }, height: { ideal: 3072 } } });
  video.srcObject = stream;
  await video.play();
}
export function stopCamera() { stream?.getTracks().forEach(t => t.stop()); }
export const isLive = () => stream?.getVideoTracks()[0]?.readyState === 'live';

export async function capture(video) {
  if (window.ImageCapture) {   // full sensor photo where supported
    try {
      const blob = await Promise.race([new ImageCapture(stream.getVideoTracks()[0]).takePhoto(),
        new Promise((_, no) => setTimeout(no, 4000))]);
      if (blob.type === 'image/jpeg') return blob;
    } catch { /* use video frame */ }
  }
  if (!video.videoWidth) throw new Error('Camera is not ready yet.');
  const c = document.createElement('canvas');
  c.width = video.videoWidth; c.height = video.videoHeight;
  c.getContext('2d').drawImage(video, 0, 0);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.95));
}
export const cameraError = e => ({ NotAllowedError: 'Camera permission was denied. Allow camera access in your browser’s site settings, then tap Start camera.',
  NotFoundError: 'No camera was found on this device.', NotReadableError: 'Another app is using the camera. Close it, then tap Start camera.' }[e.name] || `Camera unavailable: ${e.message}`);
