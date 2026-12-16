package org.familyguard.app

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView

class RecoveryActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(32, 32, 32, 32)
        }

        root.addView(TextView(this).apply {
            text = "Restore FamilyGuard"
            textSize = 24f
            gravity = Gravity.CENTER
        })

        root.addView(TextView(this).apply {
            text = "This recovery page is available when the launcher icon is hidden. Restoring it does not change any monitoring permissions."
            textSize = 16f
            gravity = Gravity.CENTER
            setPadding(0, 20, 0, 20)
        })

        root.addView(Button(this).apply {
            text = "Restore FamilyGuard icon"
            setOnClickListener {
                getSharedPreferences("familyguard_safety", Context.MODE_PRIVATE)
                    .edit()
                    .putBoolean("icon_choice_saved", true)
                    .putBoolean("icon_hidden", false)
                    .apply()

                packageManager.setComponentEnabledSetting(
                    ComponentName(this@RecoveryActivity, MainActivity::class.java),
                    android.content.pm.PackageManager.COMPONENT_ENABLED_STATE_ENABLED,
                    android.content.pm.PackageManager.DONT_KILL_APP
                )

                startActivity(Intent(this@RecoveryActivity, MainActivity::class.java))
                finish()
            }
        })

        setContentView(root)
    }
}
