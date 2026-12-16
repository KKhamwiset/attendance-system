# Face models

Served as-is from `/face-models/` and run in the browser by `src/lib/utils/face.ts` (onnxruntime-web).

| File | Model | License | Source | SHA-256 |
| --- | --- | --- | --- | --- |
| `face_detection_yunet_2023mar.onnx` | YuNet face detector (2023mar, 640x640) | MIT (OpenCV Zoo) | [opencv_zoo/models/face_detection_yunet](https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet) | `8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4` |
| `face_recognition_sface_2021dec.onnx` | SFace recognizer (MobileFaceNet, 128-d) | Apache-2.0 (OpenCV Zoo) | [opencv_zoo/models/face_recognition_sface](https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface) | `0ba9fbfa01b5270c96627c4ef784da859931e02f04419c829e83484087c34e79` |

The hashes match the Git LFS pointers in opencv_zoo, so these are byte-for-byte the upstream files.
OpenCV Zoo does not say which dataset SFace was trained on (opencv_zoo issues #313 and #327 ask; no answer yet).

Changing the recognizer makes every enrolled face unusable: bump `FACE_MODEL` in `src/lib/utils/face.ts` and
`CURRENT_FACE_MODEL` in `api/src/modules/face/model.ts` together, so the app asks for re-enrollment.
