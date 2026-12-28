# Cut-out

The photo editor's native part: tap an item to keep it, fix the result with a hard or soft brush, zoom with two fingers, change the colours. Everything runs on the phone.

`android/src/main/assets/cutout` holds [MobileSAM](https://github.com/ChaoningZhang/MobileSAM) as ONNX files, taken unchanged from [comet3d/mobile-sam-onnx](https://huggingface.co/comet3d/mobile-sam-onnx). MobileSAM and the Segment Anything decoder it uses are under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0). They run with [ONNX Runtime](https://onnxruntime.ai) (MIT).

Expo Go does not contain this module. There the app hides the buttons.
