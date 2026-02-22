import React, { useEffect, useRef, useState } from 'react';
import Webcam from 'react-webcam';
import {
  HandLandmarker,
  FilesetResolver,
  DrawingUtils,
  NormalizedLandmark,
} from '@mediapipe/tasks-vision';

interface HandTrackerProps {
  onLandmarks: (landmarks: NormalizedLandmark[]) => void;
  onReady: () => void;
}

const HandTracker: React.FC<HandTrackerProps> = ({ onLandmarks, onReady }) => {
  const webcamRef = useRef<Webcam>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [handLandmarker, setHandLandmarker] = useState<HandLandmarker | null>(null);
  const drawingUtilsRef = useRef<DrawingUtils | null>(null);
  const requestRef = useRef<number>(0);
  const onLandmarksRef = useRef(onLandmarks);

  useEffect(() => {
    onLandmarksRef.current = onLandmarks;
  }, [onLandmarks]);

  useEffect(() => {
    const createHandLandmarker = async () => {
      const vision = await FilesetResolver.forVisionTasks(
        'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.0/wasm'
      );
      const handLandmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.7,
        minHandPresenceConfidence: 0.7,
        minTrackingConfidence: 0.7,
      });
      setHandLandmarker(handLandmarker);
      onReady();
    };

    createHandLandmarker();

    return () => {
      if (handLandmarker) {
        handLandmarker.close();
      }
    };
  }, []);

  const predictWebcam = () => {
    if (
      handLandmarker &&
      webcamRef.current &&
      webcamRef.current.video &&
      webcamRef.current.video.readyState === 4
    ) {
      const video = webcamRef.current.video;
      const startTimeMs = performance.now();
      const results = handLandmarker.detectForVideo(video, startTimeMs);

      if (canvasRef.current) {
        if (video.videoWidth !== canvasRef.current.width || video.videoHeight !== canvasRef.current.height) {
          canvasRef.current.width = video.videoWidth;
          canvasRef.current.height = video.videoHeight;
        }
        
        const canvasCtx = canvasRef.current.getContext('2d', { alpha: true });
        if (canvasCtx) {
          if (!drawingUtilsRef.current) {
            drawingUtilsRef.current = new DrawingUtils(canvasCtx);
          }
          
          canvasCtx.save();
          canvasCtx.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
          
          if (results.landmarks && results.landmarks.length > 0) {
            const landmarks = results.landmarks[0];
            
            // Draw connectors
            drawingUtilsRef.current.drawConnectors(landmarks, HandLandmarker.HAND_CONNECTIONS, {
              color: '#00FF00',
              lineWidth: 2,
            });
            
            // Draw landmarks
            drawingUtilsRef.current.drawLandmarks(landmarks, {
              color: '#FF0000',
              lineWidth: 1,
              radius: 2,
            });
            
            // Emit landmarks
            onLandmarksRef.current(landmarks);
          }
          canvasCtx.restore();
        }
      }
    }
    requestRef.current = requestAnimationFrame(predictWebcam);
  };

  useEffect(() => {
    if (handLandmarker) {
      requestRef.current = requestAnimationFrame(predictWebcam);
    }
    return () => cancelAnimationFrame(requestRef.current);
  }, [handLandmarker]);

  return (
    <div className="relative w-full h-full overflow-hidden rounded-xl border border-white/10 bg-black/50">
      <Webcam
        ref={webcamRef}
        className="absolute top-0 left-0 w-full h-full object-cover opacity-50"
        mirrored={true}
        screenshotFormat="image/jpeg"
      />
      <canvas
        ref={canvasRef}
        className="absolute top-0 left-0 w-full h-full object-cover"
        width={640} // Default webcam width
        height={480} // Default webcam height
      />
    </div>
  );
};

export default HandTracker;
