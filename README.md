# AURA Glove

[**Explore the 3D website**](https://auraglove.hatchable.site/) · [**Launch Hand Studio**](https://auraglove.hatchable.site/#hand-studio) · [**Try Motion Lab**](https://auraglove.hatchable.site/#motion)

AURA-M is a wearable robotics research concept from REVA University. This interactive demo lets you explore a virtual glove, control its joints with your hand and replay a movement. All interactions run in the browser. The demo does not connect to physical hardware.

<p align="center">
  <a href="https://auraglove.hatchable.site/#hand-studio"><img src="dist/images/aura.webp" width="510" alt="AURA concept glove with articulated finger plates and illuminated sensor paths"></a>
</p>

## Try it

1. Open [Hand Studio](https://auraglove.hatchable.site/#hand-studio) and choose **Enable camera**. Allow camera access and hold one open hand in view.
2. When the dots appear, make a fist, point or tilt your wrist. The glove follows your movements.
3. Select **Record motion** to capture up to five seconds of joint movements. Select **Replay** or drag the timeline to review the gesture.

Prefer to skip camera access? Select **Manual** to bend each finger with a slider or use a preset. Try **Spin**, **Explode** and **X-ray** to examine the 3D model.

### Camera privacy

The tracker processes video frames on your device. The application downloads model files from the site and does not upload your camera frames. Motion replay stores joint movements in memory. Closing Hand Studio turns off the camera and discards the clip.

## Run locally

The repository includes the complete website, the compiled tracker, the model weights and the WebAssembly runtime. From the repository root, start a local server with Python 3.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory dist
```

Open [the website](http://127.0.0.1:8000/) or [Hand Studio](http://127.0.0.1:8000/#hand-studio). Use a local server so the browser can load JavaScript modules, the worker and the model files. On a remote host, serve the contents of `dist/` over HTTPS and preserve the directory structure.

## How hand tracking works

A web worker runs the MediaPipe Hands detector and landmark models through TensorFlow.js. It estimates 21 landmarks for one hand. The application maps joint angles, palm position and wrist orientation to an articulated Three.js model. The worker can switch from WebAssembly to a CPU backend if startup stalls.

| Area | Source |
| --- | --- |
| Page and navigation | [index.html](dist/index.html), [main.js](dist/main.js), [style.css](dist/style.css) |
| 3D geometry and rendering | [model.js](dist/model.js), [viewer.js](dist/viewer.js), [software.js](dist/software.js) |
| Camera and model loading | [camera.js](dist/camera.js), [tracking-assets.js](dist/tracking-assets.js) |
| Hand detection and pose mapping | [tracker.js](src/tracker.js), [kinematics.js](dist/kinematics.js) |
| Manual controls and replay | [studio.js](dist/studio.js), [studio.css](dist/studio.css) |
| Runtime, weights and notices | [vision](dist/vision/) |

## Develop and test

Use Node.js 24 and npm for the development commands. To rebuild the worker after editing [src/tracker.js](src/tracker.js), run the following commands from the repository root.

```sh
npm ci
npm run bundle-tracker
npm test
```

The [tests](tests/) check gesture mapping, model sizes, asset paths and the camera lifecycle. They simulate a stalled video clock, a failed download and a switch to CPU tracking. They use a simulated camera, so also try **Enable camera** in a browser to test your device.

If you deploy your own copy, publish only the files in `dist/`. Changes in this repository do not automatically update the live demo.

## Third-party components

- [Three.js license](dist/lib/three-license.txt)
- [MediaPipe and TensorFlow.js notices](dist/vision/NOTICE.txt), [Apache License 2.0](dist/vision/LICENSE.txt) and [bundled dependency notices](dist/vision/worker.js.LEGAL.txt)
- [Manrope](dist/fonts/manrope-license.txt), [Space Grotesk](dist/fonts/space-grotesk-license.txt) and [DM Mono](dist/fonts/dm-mono-license.txt) font licenses
