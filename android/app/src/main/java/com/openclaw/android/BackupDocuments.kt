package com.openclaw.android

import androidx.activity.result.contract.ActivityResultContracts
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** SAF grants come only from an explicit system selection; no broad or persisted storage permission. */
internal class BackupDocuments(
    private val activity: MainActivity,
) {
    private val exportPicker =
        activity.registerForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")) {
            BackupController.selected(activity.applicationContext, "export", it)
        }
    private val importPicker =
        activity.registerForActivityResult(ActivityResultContracts.OpenDocument()) {
            BackupController.selected(activity.applicationContext, "import", it)
        }

    fun choose(mode: String) {
        try {
            check(!activity.isFinishing && !activity.isDestroyed)
            if (mode == "export") {
                val stamp = SimpleDateFormat("yyyy-MM-dd-HHmm", Locale.ROOT).format(Date())
                exportPicker.launch("AndroClaw-$stamp.androclaw")
            } else {
                check(mode == "import")
                importPicker.launch(arrayOf("application/octet-stream", "application/gzip", "*/*"))
            }
        } catch (_: Exception) {
            BackupController.pickerFailed()
        }
    }
}
