package expo.modules.seekfitcutout

import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class CutoutModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("SeekFitCutout")

    View(CutoutView::class) {
      Events("onChange", "onProblem")
      Prop("uri") { view: CutoutView, uri: String -> view.uri = uri }
      Prop("work") { view: CutoutView, work: String? -> view.work = work }
      Prop("brush") { view: CutoutView, on: Boolean -> view.brush = on }
      Prop("keep") { view: CutoutView, on: Boolean -> view.keep = on }
      Prop("brushSize") { view: CutoutView, size: Float -> view.brushSize = size }

      OnViewDidUpdateProps { view: CutoutView -> view.open() }

      AsyncFunction("undo") { view: CutoutView -> view.undo() }
      AsyncFunction("save") { view: CutoutView, ratio: Float, promise: Promise ->
        view.save(ratio) { result ->
          result.fold({ promise.resolve(it) }, { promise.reject(CodedException("ERR_CUTOUT", it.message ?: "The photo could not be saved.", it)) })
        }
      }
      OnViewDestroys { view: CutoutView -> view.close() }
    }
  }
}
