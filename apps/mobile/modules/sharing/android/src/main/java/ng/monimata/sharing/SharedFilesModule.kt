package ng.monimata.sharing

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/** The app leaves its upload pass here for [ShareActivity], and takes it back. */
class SharedFilesModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("SharedFiles")

    Function("keepPass") { address: String, pass: String, until: Double ->
      UploadPass(address, pass, until.toLong()).keep(context)
    }

    Function("forgetPass") {
      UploadPass.forget(context)
    }
  }
}
